//! Les commandes de l'éditeur, en plus de celles du socle. Chacune figure aussi dans build.rs et dans
//! capabilities\principale.json, sinon l'interface ne peut pas l'appeler.
//!
//! **Onglets** : l'interface ouvre plusieurs documents à la fois, chacun dans un onglet qu'elle désigne par un numéro
//! (`id`). Rust garde, par numéro, où est le fichier et comment il s'écrit, et quels onglets ont des modifications non
//! enregistrées.
//!
//! **Chemins** : l'interface ne fait toucher à l'appli que des fichiers que l'utilisateur a désignés. Le socle retient les
//! chemins choisis dans une fenêtre de Windows, déposés ou ouverts depuis l'Explorateur, et chaque commande qui en reçoit
//! un le vérifie (`fichiers::accorde`). Le chemin du document d'un onglet reste ensuite ici : « Enregistrer » n'en reçoit
//! pas.
//!
//! Les erreurs remontent en texte français : l'interface les montre telles quelles.

use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

use aria_coeur::fenetre::{Etat, FENETRE, fichiers};
use aria_coeur::{Dossier, journal};
use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State, Window, WindowEvent};

use crate::arbre::{self, Contenu};
use crate::brouillon;
use crate::documents::{self, FinsDeLigne};
use crate::export;
use crate::liens;
use crate::recents;

/// Le refus d'un chemin que l'utilisateur n'a pas désigné.
const NON_DESIGNE: &str =
    "ce fichier n'a pas été choisi par toi : passe par « Ouvrir » ou « Enregistrer sous »";

/// Le refus d'un « récent » qui n'est pas dans la liste.
const NON_RECENT: &str = "ce fichier n'est pas dans les récents : passe par « Ouvrir »";

/// Combien d'onglets Rust accepte de suivre : l'interface en ouvre bien moins, mais l'état ne doit pas grossir sans fin.
const MAX_ONGLETS: usize = 64;

/// Le refus d'un onglet de trop.
const TROP_D_ONGLETS: &str = "trop de documents ouverts : ferme des onglets avant d'en ouvrir d'autres";

/// Le refus d'une demande sur un dossier alors qu'aucun n'est ouvert.
const AUCUN_DOSSIER: &str = "aucun dossier n'est ouvert : passe par « Ouvrir un dossier »";

/// Le refus d'un dossier qui n'est pas dans la liste des dossiers déjà ouverts.
const NON_RETENU: &str = "ce dossier n'a pas été ouvert avant : passe par « Parcourir »";

/// Le refus d'ouvrir autre chose qu'un document Markdown depuis l'arborescence.
const PAS_MARKDOWN: &str = "l'arborescence n'ouvre que des documents Markdown (.md ou .markdown)";

/// Le document d'un onglet : où il est, et comment il s'écrit.
#[derive(Clone)]
struct Ouvert {
    chemin: PathBuf,
    fins_de_ligne: FinsDeLigne,
    bom: bool,
}

/// Ce que les commandes de l'éditeur partagent : un état par onglet.
#[derive(Default)]
pub struct Courant {
    documents: Mutex<HashMap<u64, Ouvert>>,
    /// Les onglets qui ont des modifications non enregistrées : la fermeture de la fenêtre et la mise à jour attendent.
    modifies: Mutex<HashSet<u64>>,
    /// Le dossier que l'utilisateur a ouvert dans « Dossier » : l'arborescence ne sort jamais de lui.
    racine: Mutex<Option<PathBuf>>,
}

impl Courant {
    fn racine(&self) -> Option<PathBuf> {
        self.racine.lock().unwrap_or_else(PoisonError::into_inner).clone()
    }

    fn fixer_racine(&self, racine: Option<PathBuf>) {
        *self.racine.lock().unwrap_or_else(PoisonError::into_inner) = racine;
    }

    fn documents(&self) -> MutexGuard<'_, HashMap<u64, Ouvert>> {
        self.documents.lock().unwrap_or_else(PoisonError::into_inner)
    }

    fn modifies(&self) -> MutexGuard<'_, HashSet<u64>> {
        self.modifies.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Le document de cet onglet, s'il a un fichier.
    fn ouvert(&self, id: u64) -> Option<Ouvert> {
        self.documents().get(&id).cloned()
    }

    /// Fait de ce fichier le document de l'onglet, au lieu de l'ancien.
    fn fixer(&self, id: u64, ouvert: Ouvert) -> Result<(), String> {
        let mut documents = self.documents();
        if !documents.contains_key(&id) && documents.len() >= MAX_ONGLETS {
            return Err(TROP_D_ONGLETS.to_owned());
        }
        documents.insert(id, ouvert);
        Ok(())
    }

    /// L'onglet a (ou n'a plus) des modifications non enregistrées.
    fn signaler(&self, id: u64, modifie: bool) -> Result<(), String> {
        let mut modifies = self.modifies();
        if !modifie {
            modifies.remove(&id);
        } else if modifies.len() < MAX_ONGLETS || modifies.contains(&id) {
            modifies.insert(id);
        } else {
            return Err(TROP_D_ONGLETS.to_owned());
        }
        Ok(())
    }

    /// L'onglet est fermé : plus rien à son sujet.
    fn oublier(&self, id: u64) {
        self.documents().remove(&id);
        self.modifies().remove(&id);
    }

    /// Un onglet a-t-il des modifications non enregistrées ?
    fn un_modifie(&self) -> bool {
        !self.modifies().is_empty()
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
    /// Le numéro de l'onglet dont il vient ; 0 pour le brouillon unique des versions d'avant les onglets.
    id: u64,
    contenu: String,
    /// Le nom du fichier dont il vient ; rien pour un document qui n'en avait pas.
    nom: Option<String>,
    date: String,
}

/// Un fichier récent, tel que l'interface l'affiche.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentAffiche {
    /// Le chemin complet, qui sert à le rouvrir : Rust vérifie qu'il figure dans la liste.
    chemin: String,
    nom: String,
    /// Le dossier qui le contient, pour distinguer deux fichiers de même nom.
    dossier: String,
    /// La dernière ouverture ou le dernier enregistrement, `AAAA-MM-JJ HH:MM:SS` ; vide pour un fichier noté avant.
    date: String,
}

/// Un dossier déjà ouvert dans l'arborescence, tel que l'interface le propose.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DossierRetenu {
    /// Le chemin complet, qui sert à le rouvrir : Rust vérifie qu'il figure dans la liste.
    chemin: String,
    nom: String,
}

/// Un dossier ouvert, tel que l'interface l'affiche : son nom, et ce qu'il contient au premier niveau.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DossierOuvert {
    chemin: String,
    nom: String,
    contenu: Contenu,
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

/// Inscrit le fichier en tête des récents. Un échec (disque plein…) n'empêche ni l'ouverture ni l'enregistrement : il est
/// seulement consigné au journal.
async fn noter_recent(dossier: &Dossier, chemin: &Path) {
    let dossier = dossier.clone();
    let chemin = chemin.to_path_buf();
    let _ = tauri::async_runtime::spawn_blocking(move || {
        if let Err(e) = recents::noter(&dossier, recents::FICHIERS, &chemin) {
            journal::consigner(&dossier, "document", &format!("récents non mis à jour : {e}"));
        }
    })
    .await;
}

/// Lit le fichier et en fait le document de l'onglet. L'appelant a déjà vérifié que le chemin est permis.
async fn ouvrir_chemin(
    dossier: &Dossier,
    courant: &Courant,
    id: u64,
    chemin: PathBuf,
) -> Result<DocumentOuvert, String> {
    let a_lire = chemin.clone();
    let lecture =
        tauri::async_runtime::spawn_blocking(move || documents::lire(&a_lire).map_err(|e| e.to_string()))
            .await
            .map_err(|e| format!("lecture interrompue : {e}"))??;
    let nom = nom_de(&chemin);
    courant.fixer(
        id,
        Ouvert {
            chemin: chemin.clone(),
            fins_de_ligne: lecture.fins_de_ligne,
            bom: lecture.bom,
        },
    )?;
    // Le texte qui vient d'être lu est celui du fichier : rien n'est modifié.
    courant.signaler(id, false)?;
    journal::consigner(
        dossier,
        "document",
        &format!("ouvert : {nom} ({} octets)", lecture.octets),
    );
    noter_recent(dossier, &chemin).await;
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

/// Ouvre dans l'onglet `id` un document que l'utilisateur a désigné (fenêtre « Ouvrir », dépôt, Explorateur).
#[tauri::command]
pub async fn ouvrir_document(
    app: AppHandle,
    etat: State<'_, Etat>,
    courant: State<'_, Courant>,
    id: u64,
    chemin: PathBuf,
) -> Result<DocumentOuvert, String> {
    if !fichiers::accorde(&app, &chemin) {
        return Err(NON_DESIGNE.to_owned());
    }
    ouvrir_chemin(&etat.dossier, &courant, id, chemin).await
}

/// Fait de ce dossier celui de l'arborescence : le liste, le retient pour la prochaine fois, et le consigne au journal.
/// Le chemin doit déjà être permis (choisi à l'instant, ou présent dans la liste des dossiers retenus).
fn montrer_dossier(dossier: &Dossier, courant: &Courant, racine: PathBuf) -> Result<DossierOuvert, String> {
    let contenu = arbre::lister(&racine).map_err(|e| e.to_string())?;
    let nom = nom_de(&racine);
    journal::consigner(dossier, "document", &format!("dossier ouvert : {nom}"));
    // Un échec de la liste n'empêche pas d'ouvrir le dossier : il est seulement consigné.
    if let Err(e) = recents::noter(dossier, recents::DOSSIERS, &racine) {
        journal::consigner(dossier, "document", &format!("dossiers non retenus : {e}"));
    }
    let chemin = racine.display().to_string();
    courant.fixer_racine(Some(racine));
    Ok(DossierOuvert { chemin, nom, contenu })
}

/// La fenêtre « Choisir un dossier » de Windows : le dossier choisi devient celui de l'arborescence. `None` si
/// l'utilisateur annule (l'arborescence d'avant reste alors en place).
#[tauri::command(async)]
pub fn ouvrir_dossier(
    app: AppHandle,
    etat: State<'_, Etat>,
    courant: State<'_, Courant>,
) -> Result<Option<DossierOuvert>, String> {
    let Some(choisi) = fichiers::choisir_dossier(app, Some("Ouvrir un dossier".to_owned()))? else {
        return Ok(None);
    };
    montrer_dossier(&etat.dossier, &courant, PathBuf::from(choisi)).map(Some)
}

/// Les derniers dossiers ouverts dans l'arborescence, du plus récent au plus ancien.
#[tauri::command(async)]
pub fn lire_dossiers(etat: State<'_, Etat>) -> Result<Vec<DossierRetenu>, String> {
    let liste = recents::lire(&etat.dossier, recents::DOSSIERS).map_err(|e| e.to_string())?;
    Ok(liste
        .into_iter()
        .map(|retenu| DossierRetenu {
            nom: nom_de(Path::new(&retenu.chemin)),
            chemin: retenu.chemin,
        })
        .collect())
}

/// Rouvre un dossier de la liste, sans repasser par la fenêtre de Windows : l'utilisateur l'a déjà désigné, mais
/// seulement s'il y figure. Un dossier qui n'existe plus est retiré de la liste.
#[tauri::command(async)]
pub fn ouvrir_dossier_retenu(
    etat: State<'_, Etat>,
    courant: State<'_, Courant>,
    chemin: PathBuf,
) -> Result<DossierOuvert, String> {
    let connu = recents::contient(&etat.dossier, recents::DOSSIERS, &chemin).map_err(|e| e.to_string())?;
    if !connu {
        return Err(NON_RETENU.to_owned());
    }
    if !chemin.is_dir() {
        // Si le retrait échoue, le dossier restera dans la liste : il sera retenté à la prochaine tentative.
        let _ = recents::retirer(&etat.dossier, recents::DOSSIERS, &chemin);
        return Err(format!(
            "{} n'existe plus : il est retiré de la liste",
            nom_de(&chemin)
        ));
    }
    montrer_dossier(&etat.dossier, &courant, chemin)
}

/// Ce que contient un dossier de l'arborescence : sous-dossiers et documents Markdown. Rust refuse tout ce qui n'est
/// pas dans le dossier ouvert.
#[tauri::command]
pub async fn lister_dossier(courant: State<'_, Courant>, chemin: PathBuf) -> Result<Contenu, String> {
    let Some(racine) = courant.racine() else {
        return Err(AUCUN_DOSSIER.to_owned());
    };
    tauri::async_runtime::spawn_blocking(move || {
        arbre::verifier(&racine, &chemin).map_err(|e| e.to_string())?;
        arbre::lister(&chemin).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("lecture du dossier interrompue : {e}"))?
}

/// Ouvre dans l'onglet `id` un document de l'arborescence : Rust vérifie qu'il est bien dans le dossier ouvert, sans
/// lien sur le chemin, et que c'est du Markdown.
#[tauri::command]
pub async fn ouvrir_dans_dossier(
    etat: State<'_, Etat>,
    courant: State<'_, Courant>,
    id: u64,
    chemin: PathBuf,
) -> Result<DocumentOuvert, String> {
    let Some(racine) = courant.racine() else {
        return Err(AUCUN_DOSSIER.to_owned());
    };
    if !arbre::est_markdown(&chemin) {
        return Err(PAS_MARKDOWN.to_owned());
    }
    let a_verifier = chemin.clone();
    tauri::async_runtime::spawn_blocking(move || {
        arbre::verifier(&racine, &a_verifier).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("lecture du dossier interrompue : {e}"))??;
    ouvrir_chemin(&etat.dossier, &courant, id, chemin).await
}

/// Le fichier que ce lien, écrit dans le document de l'onglet `id`, désigne : Rust le résout et le vérifie (voir
/// `liens.rs`), sur un fil à part.
async fn cible_du_lien(courant: &Courant, id: u64, lien: String) -> Result<PathBuf, String> {
    let source = courant.ouvert(id);
    let racine = courant.racine();
    tauri::async_runtime::spawn_blocking(move || {
        let Some(source) = source else {
            return Err(
                "enregistre d'abord ce document : ses liens partent du dossier où il se trouve".to_owned(),
            );
        };
        liens::resoudre(&source.chemin, racine.as_deref(), &lien).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("lecture du lien interrompue : {e}"))?
}

/// Où mène ce lien, écrit dans le document de l'onglet `id` ? Le chemin complet du document voisin, ou une erreur si
/// l'appli refuse de le suivre. L'interface s'en sert pour savoir si ce document est déjà ouvert dans un autre onglet.
#[tauri::command]
pub async fn resoudre_lien(courant: State<'_, Courant>, id: u64, lien: String) -> Result<String, String> {
    cible_du_lien(&courant, id, lien)
        .await
        .map(|chemin| chemin.display().to_string())
}

/// Ouvre dans l'onglet `id_cible` le document que ce lien, écrit dans le document de l'onglet `id`, désigne.
#[tauri::command]
pub async fn ouvrir_lien(
    etat: State<'_, Etat>,
    courant: State<'_, Courant>,
    id: u64,
    id_cible: u64,
    lien: String,
) -> Result<DocumentOuvert, String> {
    let chemin = cible_du_lien(&courant, id, lien).await?;
    ouvrir_chemin(&etat.dossier, &courant, id_cible, chemin).await
}

/// Écrit la page HTML que l'interface a fabriquée à l'endroit choisi dans « Enregistrer sous » : seulement dans un fichier
/// `.html` ou `.htm` que l'utilisateur a désigné, après copie de l'ancien contenu s'il existe.
#[tauri::command]
pub async fn exporter_html(
    app: AppHandle,
    etat: State<'_, Etat>,
    chemin: PathBuf,
    page: String,
) -> Result<Enregistre, String> {
    if !fichiers::accorde(&app, &chemin) {
        return Err(NON_DESIGNE.to_owned());
    }
    let dossier = etat.dossier.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let copie = export::ecrire(&dossier, &chemin, &page).map_err(|e| e.to_string())?;
        let nom = nom_de(&chemin);
        journal::consigner(
            &dossier,
            "document",
            &format!("exporté en HTML : {nom} ({} octets)", page.len()),
        );
        Ok::<_, String>(Enregistre {
            chemin: chemin.display().to_string(),
            nom,
            octets: page.len() as u64,
            copie: copie.is_some(),
        })
    })
    .await
    .map_err(|e| format!("export interrompu : {e}"))?
}

/// Ferme l'arborescence : Rust n'ouvre plus rien dans ce dossier. Les documents déjà ouverts restent dans leurs onglets.
#[tauri::command]
pub fn fermer_dossier(courant: State<'_, Courant>) {
    courant.fixer_racine(None);
}

/// Les fichiers récents, du plus récent au plus ancien.
#[tauri::command]
pub async fn lire_fichiers_recents(etat: State<'_, Etat>) -> Result<Vec<RecentAffiche>, String> {
    let dossier = etat.dossier.clone();
    let liste = tauri::async_runtime::spawn_blocking(move || {
        recents::lire(&dossier, recents::FICHIERS).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("lecture des récents interrompue : {e}"))??;
    Ok(liste
        .into_iter()
        .map(|recent| {
            let chemin = Path::new(&recent.chemin);
            RecentAffiche {
                nom: nom_de(chemin),
                dossier: chemin
                    .parent()
                    .map_or_else(String::new, |p| p.display().to_string()),
                chemin: recent.chemin,
                date: recent.date,
            }
        })
        .collect())
}

/// Rouvre dans l'onglet `id` un fichier de la liste des récents : l'utilisateur l'a déjà désigné, mais seulement s'il y
/// figure. Un fichier qui n'existe plus est retiré de la liste.
#[tauri::command]
pub async fn ouvrir_recent(
    etat: State<'_, Etat>,
    courant: State<'_, Courant>,
    id: u64,
    chemin: PathBuf,
) -> Result<DocumentOuvert, String> {
    let dossier = etat.dossier.clone();
    let a_verifier = chemin.clone();
    let connu = tauri::async_runtime::spawn_blocking(move || {
        recents::contient(&dossier, recents::FICHIERS, &a_verifier).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("lecture des récents interrompue : {e}"))??;
    if !connu {
        return Err(NON_RECENT.to_owned());
    }
    match ouvrir_chemin(&etat.dossier, &courant, id, chemin.clone()).await {
        Ok(ouvert) => Ok(ouvert),
        Err(erreur) => {
            let nom = nom_de(&chemin);
            let dossier = etat.dossier.clone();
            let disparu = tauri::async_runtime::spawn_blocking(move || {
                if chemin.exists() {
                    return false;
                }
                // Si le retrait échoue, le fichier restera dans la liste : il sera retenté à la prochaine tentative.
                let _ = recents::retirer(&dossier, recents::FICHIERS, &chemin);
                true
            })
            .await
            .unwrap_or(false);
            if disparu {
                Err(format!("{nom} n'existe plus : il est retiré des récents"))
            } else {
                Err(erreur)
            }
        }
    }
}

/// Vide la liste des récents. Les fichiers ne sont pas touchés.
#[tauri::command]
pub async fn vider_fichiers_recents(etat: State<'_, Etat>) -> Result<(), String> {
    let dossier = etat.dossier.clone();
    tauri::async_runtime::spawn_blocking(move || {
        recents::vider(&dossier, recents::FICHIERS).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("effacement des récents interrompu : {e}"))?
}

/// Enregistre le texte dans le document de l'onglet `id`, après en avoir copié l'ancien contenu dans `sauvegardes\`.
#[tauri::command]
pub async fn enregistrer_document(
    etat: State<'_, Etat>,
    courant: State<'_, Courant>,
    id: u64,
    contenu: String,
) -> Result<Enregistre, String> {
    let Some(ouvert) = courant.ouvert(id) else {
        return Err("aucun document ouvert : utilise « Enregistrer sous »".to_owned());
    };
    let chemin = ouvert.chemin.clone();
    let enregistre = ecrire(
        &etat.dossier,
        ouvert.chemin,
        contenu,
        ouvert.fins_de_ligne,
        ouvert.bom,
    )
    .await?;
    noter_recent(&etat.dossier, &chemin).await;
    Ok(enregistre)
}

/// Enregistre le texte à l'endroit choisi dans « Enregistrer sous » et en fait le document de l'onglet `id`.
#[tauri::command]
pub async fn enregistrer_document_sous(
    app: AppHandle,
    etat: State<'_, Etat>,
    courant: State<'_, Courant>,
    id: u64,
    chemin: PathBuf,
    contenu: String,
) -> Result<Enregistre, String> {
    if !fichiers::accorde(&app, &chemin) {
        return Err(NON_DESIGNE.to_owned());
    }
    let (fins_de_ligne, bom) = courant
        .ouvert(id)
        .map_or((FinsDeLigne::Lf, false), |o| (o.fins_de_ligne, o.bom));
    let enregistre = ecrire(&etat.dossier, chemin.clone(), contenu, fins_de_ligne, bom).await?;
    noter_recent(&etat.dossier, &chemin).await;
    courant.fixer(
        id,
        Ouvert {
            chemin,
            fins_de_ligne,
            bom,
        },
    )?;
    Ok(enregistre)
}

/// L'onglet `id` est fermé : Rust oublie son document et ses modifications. Son brouillon s'efface à part.
#[tauri::command]
pub fn fermer_onglet(courant: State<'_, Courant>, id: u64) {
    courant.oublier(id);
}

/// L'interface dit si l'onglet `id` a des modifications non enregistrées.
#[tauri::command]
pub fn signaler_modification(courant: State<'_, Courant>, id: u64, modifie: bool) -> Result<(), String> {
    courant.signaler(id, modifie)
}

/// Garde le texte de l'onglet `id` en brouillon, à la place du précédent. Le nom du fichier vient de ce que Rust sait du
/// document de l'onglet.
#[tauri::command]
pub async fn enregistrer_brouillon(
    etat: State<'_, Etat>,
    courant: State<'_, Courant>,
    id: u64,
    contenu: String,
) -> Result<(), String> {
    let nom = courant.ouvert(id).map(|o| nom_de(&o.chemin));
    let dossier = etat.dossier.clone();
    tauri::async_runtime::spawn_blocking(move || {
        brouillon::ecrire(&dossier, id, &contenu, nom.as_deref()).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("écriture du brouillon interrompue : {e}"))?
}

/// Les brouillons laissés par un arrêt avant l'enregistrement, du plus ancien au plus récent.
#[tauri::command]
pub async fn lire_brouillons(etat: State<'_, Etat>) -> Result<Vec<BrouillonRetrouve>, String> {
    let dossier = etat.dossier.clone();
    let trouves = tauri::async_runtime::spawn_blocking(move || {
        brouillon::lire_tous(&dossier).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| format!("lecture des brouillons interrompue : {e}"))??;
    Ok(trouves
        .into_iter()
        .map(|(id, b)| {
            journal::consigner(
                &etat.dossier,
                "document",
                &format!("brouillon retrouvé ({})", b.date),
            );
            BrouillonRetrouve {
                id,
                contenu: b.contenu,
                nom: b.nom,
                date: b.date,
            }
        })
        .collect())
}

/// Efface le brouillon de l'onglet `id` : le document est enregistré, abandonné, fermé ou repris dans un autre onglet.
#[tauri::command]
pub async fn effacer_brouillon(etat: State<'_, Etat>, id: u64) -> Result<(), String> {
    let dossier = etat.dossier.clone();
    tauri::async_runtime::spawn_blocking(move || brouillon::effacer(&dossier, id).map_err(|e| e.to_string()))
        .await
        .map_err(|e| format!("suppression du brouillon interrompue : {e}"))?
}

/// Un onglet a-t-il des modifications non enregistrées ?
fn modifie(app: &AppHandle) -> bool {
    app.try_state::<Courant>()
        .is_some_and(|courant| courant.un_modifie())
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
        .then(|| "un document a des modifications non enregistrées : enregistre-le d'abord".to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fichier(nom: &str) -> Ouvert {
        Ouvert {
            chemin: PathBuf::from(nom),
            fins_de_ligne: FinsDeLigne::Lf,
            bom: false,
        }
    }

    #[test]
    fn un_onglet_sans_fichier_n_a_pas_de_document() {
        let courant = Courant::default();
        assert!(courant.ouvert(1).is_none());
    }

    #[test]
    fn chaque_onglet_garde_son_fichier() {
        let courant = Courant::default();
        courant.fixer(1, fichier("a.md")).unwrap();
        courant.fixer(2, fichier("b.md")).unwrap();
        assert_eq!(courant.ouvert(1).unwrap().chemin, PathBuf::from("a.md"));
        assert_eq!(courant.ouvert(2).unwrap().chemin, PathBuf::from("b.md"));
    }

    #[test]
    fn enregistrer_sous_change_le_fichier_de_l_onglet_sans_toucher_aux_autres() {
        let courant = Courant::default();
        courant.fixer(1, fichier("a.md")).unwrap();
        courant.fixer(2, fichier("b.md")).unwrap();
        courant.fixer(1, fichier("c.md")).unwrap();
        assert_eq!(courant.ouvert(1).unwrap().chemin, PathBuf::from("c.md"));
        assert_eq!(courant.ouvert(2).unwrap().chemin, PathBuf::from("b.md"));
    }

    #[test]
    fn la_fermeture_attend_tant_qu_un_onglet_est_modifie() {
        let courant = Courant::default();
        assert!(!courant.un_modifie());
        courant.signaler(1, true).unwrap();
        courant.signaler(2, true).unwrap();
        courant.signaler(1, false).unwrap();
        assert!(courant.un_modifie());
        courant.signaler(2, false).unwrap();
        assert!(!courant.un_modifie());
    }

    #[test]
    fn fermer_un_onglet_modifie_ne_retient_plus_la_fermeture() {
        let courant = Courant::default();
        courant.fixer(1, fichier("a.md")).unwrap();
        courant.signaler(1, true).unwrap();
        courant.oublier(1);
        assert!(!courant.un_modifie());
        assert!(courant.ouvert(1).is_none());
        // Fermer deux fois, ou fermer un onglet inconnu, ne fait rien.
        courant.oublier(1);
        courant.oublier(99);
    }

    #[test]
    fn le_nombre_d_onglets_suivis_est_borne() {
        let courant = Courant::default();
        for id in 0..MAX_ONGLETS as u64 {
            courant.fixer(id, fichier("a.md")).unwrap();
            courant.signaler(id, true).unwrap();
        }
        assert!(courant.fixer(1_000, fichier("x.md")).is_err());
        assert!(courant.signaler(1_000, true).is_err());
        // Un onglet déjà suivi peut continuer, et en fermer un libère une place.
        courant.fixer(3, fichier("autre.md")).unwrap();
        courant.signaler(3, true).unwrap();
        courant.oublier(3);
        courant.fixer(1_000, fichier("x.md")).unwrap();
        courant.signaler(1_000, true).unwrap();
    }
}
