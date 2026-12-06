//! Les commandes de l'éditeur, en plus de celles du socle. Chacune figure aussi dans build.rs et dans
//! capabilities\principale.json, sinon l'interface ne peut pas l'appeler.
//!
//! **Chemins** : l'interface ne fait toucher à l'appli que des fichiers que l'utilisateur a désignés. Le socle retient les
//! chemins choisis dans une fenêtre de Windows, déposés ou ouverts depuis l'Explorateur, et chaque commande qui en reçoit
//! un le vérifie (`fichiers::accorde`). Le chemin du document ouvert reste ensuite ici : « Enregistrer » n'en reçoit pas.
//!
//! Les erreurs remontent en texte français : l'interface les montre telles quelles.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};

use aria_coeur::fenetre::{Etat, FENETRE, fichiers};
use aria_coeur::{Dossier, journal};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State, Window, WindowEvent};

use crate::brouillon;
use crate::documents::{self, FinsDeLigne};

/// Le refus d'un chemin que l'utilisateur n'a pas désigné.
const NON_DESIGNE: &str =
    "ce fichier n'a pas été choisi par toi : passe par « Ouvrir » ou « Enregistrer sous »";

/// Le document ouvert : où il est, et comment il s'écrit.
struct Ouvert {
    chemin: PathBuf,
    fins_de_ligne: FinsDeLigne,
    bom: bool,
}

/// Ce que les commandes de l'éditeur partagent.
#[derive(Default)]
pub struct Courant {
    ouvert: Mutex<Option<Ouvert>>,
    /// L'interface a des modifications non enregistrées : la fermeture de la fenêtre et la mise à jour attendent.
    modifie: AtomicBool,
}

impl Courant {
    fn ouvert(&self) -> MutexGuard<'_, Option<Ouvert>> {
        self.ouvert.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Un document ouvert, tel que l'interface l'affiche.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentOuvert {
    chemin: String,
    nom: String,
    contenu: String,
    fins_de_ligne: FinsDeLigne,
    bom: bool,
    melange: bool,
    octets: u64,
}

/// Ce qu'un enregistrement a fait, tel que l'interface l'affiche.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Enregistre {
    chemin: String,
    nom: String,
    octets: u64,
    /// L'ancien contenu a été copié dans `sauvegardes\` avant d'être remplacé.
    copie: bool,
}

/// Un brouillon retrouvé, tel que l'interface l'affiche.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrouillonRetrouve {
    contenu: String,
    /// Le nom du fichier dont il vient ; rien pour un document qui n'en avait pas.
    nom: Option<String>,
    date: String,
}

/// Le nom d'un fichier, sans son dossier : c'est tout ce que le journal garde d'un document.
fn nom_de(chemin: &Path) -> String {
    chemin.file_name().map_or_else(
        || chemin.display().to_string(),
        |n| n.to_string_lossy().into_owned(),
    )
}

/// Écrit le document sur un fil à part, copie de l'ancien contenu comprise, et le consigne au journal.
async fn ecrire(
    dossier: &Dossier,
    chemin: PathBuf,
    contenu: String,
    fins_de_ligne: FinsDeLigne,
    bom: bool,
) -> Result<Enregistre, String> {
    let dossier = dossier.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let bilan = documents::enregistrer(&dossier, &chemin, &contenu, fins_de_ligne, bom)
            .map_err(|e| e.to_string())?;
        let nom = nom_de(&chemin);
        let copie = bilan.copie.is_some();
        let precision = if copie { ", copie gardée" } else { "" };
        journal::consigner(
            &dossier,
            "document",
            &format!("enregistré : {nom} ({} octets{precision})", bilan.octets),
        );
        Ok::<_, String>(Enregistre {
            chemin: chemin.display().to_string(),
            nom,
            octets: bilan.octets,
            copie,
        })
    })
    .await
    .map_err(|e| format!("enregistrement interrompu : {e}"))?
}

/// Ouvre un document que l'utilisateur a désigné (fenêtre « Ouvrir », dépôt, Explorateur). L'interface a déjà demandé
/// quoi faire des modifications en cours.
#[tauri::command]
pub async fn ouvrir_document(
    app: AppHandle,
    etat: State<'_, Etat>,
    courant: State<'_, Courant>,
    chemin: PathBuf,
) -> Result<DocumentOuvert, String> {
    if !fichiers::accorde(&app, &chemin) {
        return Err(NON_DESIGNE.to_owned());
    }
    let a_lire = chemin.clone();
    let lecture =
        tauri::async_runtime::spawn_blocking(move || documents::lire(&a_lire).map_err(|e| e.to_string()))
            .await
            .map_err(|e| format!("lecture interrompue : {e}"))??;
    let nom = nom_de(&chemin);
    journal::consigner(
        &etat.dossier,
        "document",
        &format!("ouvert : {nom} ({} octets)", lecture.octets),
    );
    *courant.ouvert() = Some(Ouvert {
        chemin: chemin.clone(),
        fins_de_ligne: lecture.fins_de_ligne,
        bom: lecture.bom,
    });
    courant.modifie.store(false, Ordering::SeqCst);
    Ok(DocumentOuvert {
        chemin: chemin.display().to_string(),
        nom,
        contenu: lecture.contenu,
        fins_de_ligne: lecture.fins_de_ligne,
        bom: lecture.bom,
        melange: lecture.melange,
        octets: lecture.octets,
    })
}

/// Enregistre le texte dans le document ouvert, après en avoir copié l'ancien contenu dans `sauvegardes\`.
#[tauri::command]
pub async fn enregistrer_document(
    etat: State<'_, Etat>,
    courant: State<'_, Courant>,
    contenu: String,
) -> Result<Enregistre, String> {
    let (chemin, fins_de_ligne, bom) = match courant.ouvert().as_ref() {
        Some(ouvert) => (ouvert.chemin.clone(), ouvert.fins_de_ligne, ouvert.bom),
        None => return Err("aucun document ouvert : utilise « Enregistrer sous »".to_owned()),
    };
    ecrire(&etat.dossier, chemin, contenu, fins_de_ligne, bom).await
}

/// Enregistre le texte à l'endroit choisi dans « Enregistrer sous » et en fait le document ouvert.
#[tauri::command]
pub async fn enregistrer_document_sous(
    app: AppHandle,
    etat: State<'_, Etat>,
    courant: State<'_, Courant>,
    chemin: PathBuf,
    contenu: String,
) -> Result<Enregistre, String> {
    if !fichiers::accorde(&app, &chemin) {
        return Err(NON_DESIGNE.to_owned());
    }
    let (fins_de_ligne, bom) = courant
        .ouvert()
        .as_ref()
        .map_or((FinsDeLigne::Lf, false), |o| (o.fins_de_ligne, o.bom));
    let enregistre = ecrire(&etat.dossier, chemin.clone(), contenu, fins_de_ligne, bom).await?;
    *courant.ouvert() = Some(Ouvert {
        chemin,
        fins_de_ligne,
        bom,
    });
    Ok(enregistre)
}

/// Repart d'un document vide, sans fichier. L'interface a déjà demandé quoi faire des modifications en cours.
#[tauri::command]
pub fn nouveau_document(courant: State<'_, Courant>) {
    *courant.ouvert() = None;
    courant.modifie.store(false, Ordering::SeqCst);
}

/// L'interface dit si le document a des modifications non enregistrées.
#[tauri::command]
pub fn signaler_modification(courant: State<'_, Courant>, modifie: bool) {
    courant.modifie.store(modifie, Ordering::SeqCst);
}

/// Garde le texte en brouillon, à la place du précédent. Le nom du fichier vient de ce que Rust sait du document ouvert.
#[tauri::command]
pub async fn enregistrer_brouillon(
    etat: State<'_, Etat>,
    courant: State<'_, Courant>,
    contenu: String,
) -> Result<(), String> {
    let nom = courant.ouvert().as_ref().map(|o| nom_de(&o.chemin));
    let dossier = etat.dossier.clone();
    tauri::async_runtime::spawn_blocking(move || {
        brouillon::ecrire(&dossier, &contenu, nom.as_deref()).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("écriture du brouillon interrompue : {e}"))?
}

/// Le brouillon laissé par un arrêt avant l'enregistrement, s'il y en a un.
#[tauri::command]
pub async fn lire_brouillon(etat: State<'_, Etat>) -> Result<Option<BrouillonRetrouve>, String> {
    let dossier = etat.dossier.clone();
    let trouve =
        tauri::async_runtime::spawn_blocking(move || brouillon::lire(&dossier).map_err(|e| e.to_string()))
            .await
            .map_err(|e| format!("lecture du brouillon interrompue : {e}"))??;
    Ok(trouve.map(|b| {
        journal::consigner(
            &etat.dossier,
            "document",
            &format!("brouillon retrouvé ({})", b.date),
        );
        BrouillonRetrouve {
            contenu: b.contenu,
            nom: b.nom,
            date: b.date,
        }
    }))
}

/// Efface le brouillon : le document est enregistré, abandonné ou remplacé.
#[tauri::command]
pub async fn effacer_brouillon(etat: State<'_, Etat>) -> Result<(), String> {
    let dossier = etat.dossier.clone();
    tauri::async_runtime::spawn_blocking(move || brouillon::effacer(&dossier).map_err(|e| e.to_string()))
        .await
        .map_err(|e| format!("suppression du brouillon interrompue : {e}"))?
}

/// Le document a-t-il des modifications non enregistrées ?
fn modifie(app: &AppHandle) -> bool {
    app.try_state::<Courant>()
        .is_some_and(|courant| courant.modifie.load(Ordering::SeqCst))
}

/// La fenêtre veut se fermer avec des modifications : la fermeture est retenue, et l'interface demande quoi en faire
/// (événement « fermeture-demandee »), puis quitte elle-même.
pub fn a_la_fermeture(fenetre: &Window, evenement: &WindowEvent) {
    if fenetre.label() != FENETRE {
        return;
    }
    if let WindowEvent::CloseRequested { api, .. } = evenement {
        let app = fenetre.app_handle();
        // Si l'événement ne peut pas partir, personne ne répondrait : mieux vaut fermer que rester coincé.
        if modifie(app) && app.emit_to(FENETRE, "fermeture-demandee", ()).is_ok() {
            api.prevent_close();
        }
    }
}

/// La mise à jour attend tant que des modifications ne sont pas enregistrées : elle relance l'appli.
pub fn empecher_la_mise_a_jour(app: &AppHandle) -> Option<String> {
    modifie(app)
        .then(|| "le document a des modifications non enregistrées : enregistre-le d'abord".to_owned())
}
