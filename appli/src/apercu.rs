//! L'aperçu détaché : une seconde fenêtre, en lecture seule, qui montre le rendu du document de l'onglet actif, pour la
//! poser sur un autre écran. La fenêtre principale lui envoie le texte ; elle ne lit ni n'écrit aucun document, et ne
//! sait que montrer ce qu'on lui donne et signaler un clic sur un lien, que la fenêtre principale traite elle-même.
//!
//! Sa place (position, taille, agrandie ou non) est gardée dans `fenetre-apercu.json`, dans le dossier de données. Elle
//! ne se rouvre pas d'elle-même au lancement.

use std::fs;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard, PoisonError};

use aria_coeur::donnees::ecrire_entier;
use aria_coeur::fenetre::{self, Etat, FENETRE};
use aria_coeur::{Dossier, journal};
use serde::{Deserialize, Serialize};
use tauri::window::Color;
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, State, Theme, WebviewUrl,
    WebviewWindowBuilder, Window, WindowEvent,
};

use crate::documents::TAILLE_MAX;

/// Le nom de la fenêtre : l'interface y monte la vue de l'aperçu, et sa capacité ne vaut que pour lui.
pub const FENETRE_APERCU: &str = "apercu";

/// La taille d'origine et la plus petite, en pixels logiques.
const LARGEUR_INITIALE: f64 = 640.0;
const HAUTEUR_INITIALE: f64 = 800.0;
const LARGEUR_MIN: f64 = 360.0;
const HAUTEUR_MIN: f64 = 300.0;

/// Le fichier de la place, à la racine du dossier de données.
const FICHIER_PLACE: &str = "fenetre-apercu.json";
/// Un fichier plus gros n'a pas été écrit par l'appli.
const TAILLE_PLACE_MAX: u64 = 1024;
/// Hors de ces côtés (en pixels de l'écran), une taille gardée n'est pas crue.
const COTE_MIN: u32 = 200;
const COTE_MAX: u32 = 16_384;
/// Ce que la barre de titre doit montrer d'elle sur un écran pour qu'on puisse la saisir, en pixels.
const PRISE_LARGEUR: i64 = 100;
const PRISE_HAUTEUR: i64 = 40;

/// Un chemin de lien et un nom de document plus longs ne viennent pas de l'appli.
const LIEN_MAX: usize = 2048;
const NOM_MAX: usize = 1024;

/// La place de la fenêtre : coin haut gauche et taille intérieure, en pixels de l'écran.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Place {
    x: i32,
    y: i32,
    largeur: u32,
    hauteur: u32,
    #[serde(default)]
    agrandie: bool,
}

/// Un écran branché : son coin haut gauche et sa taille, en pixels.
#[derive(Debug, Clone, Copy)]
struct Ecran {
    x: i32,
    y: i32,
    largeur: u32,
    hauteur: u32,
}

/// La barre de titre reste-t-elle saisissable sur l'un des écrans ? Un second écran débranché depuis la dernière fois
/// ne doit pas laisser la fenêtre hors de vue.
fn saisissable(place: Place, ecrans: &[Ecran]) -> bool {
    let (gauche, haut) = (i64::from(place.x), i64::from(place.y));
    let droite = gauche + i64::from(place.largeur);
    ecrans.iter().any(|e| {
        let (x, y) = (i64::from(e.x), i64::from(e.y));
        let en_largeur = droite.min(x + i64::from(e.largeur)) - gauche.max(x);
        // Une fenêtre calée en haut d'un écran dépasse de quelques pixels (sa bordure invisible).
        en_largeur >= PRISE_LARGEUR
            && haut >= y - PRISE_HAUTEUR / 2
            && haut <= y + i64::from(e.hauteur) - PRISE_HAUTEUR
    })
}

fn fichier_place(dossier: &Dossier) -> PathBuf {
    dossier.racine().join(FICHIER_PLACE)
}

/// La place gardée ; rien si le fichier manque, est illisible ou dit n'importe quoi.
fn lire_place(dossier: &Dossier) -> Option<Place> {
    let chemin = fichier_place(dossier);
    if fs::metadata(&chemin).ok()?.len() > TAILLE_PLACE_MAX {
        return None;
    }
    let place: Place = serde_json::from_slice(&fs::read(&chemin).ok()?).ok()?;
    let croyable = |cote: u32| (COTE_MIN..=COTE_MAX).contains(&cote);
    (croyable(place.largeur) && croyable(place.hauteur)).then_some(place)
}

fn garder_place(dossier: &Dossier, place: Place) -> Result<(), String> {
    let octets = serde_json::to_vec(&place).map_err(|e| e.to_string())?;
    ecrire_entier(&fichier_place(dossier), &octets).map_err(|e| e.to_string())
}

/// Ce que la fenêtre d'aperçu montre.
#[derive(Debug, Clone, Serialize)]
pub struct Montre {
    onglet: u64,
    nom: String,
    contenu: String,
    /// Où en est le défilement, de 0 à 1.
    part: f64,
}

/// Le dernier envoi de la fenêtre principale : la fenêtre d'aperçu le lit à son ouverture.
#[derive(Default)]
pub struct Detache {
    montre: Mutex<Option<Montre>>,
}

impl Detache {
    fn montre(&self) -> MutexGuard<'_, Option<Montre>> {
        self.montre.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Retient ce document ; le défilement reste celui d'avant pour le même onglet.
    fn recevoir(&self, onglet: u64, nom: String, contenu: String) -> Montre {
        let mut montre = self.montre();
        let part = montre
            .as_ref()
            .filter(|m| m.onglet == onglet)
            .map_or(0.0, |m| m.part);
        let nouveau = Montre {
            onglet,
            nom,
            contenu,
            part,
        };
        *montre = Some(nouveau.clone());
        nouveau
    }

    /// Retient le défilement, ramené entre 0 et 1 ; rien pour un nombre qui n'en est pas un.
    fn defiler(&self, part: f64) -> Option<f64> {
        if !part.is_finite() {
            return None;
        }
        let part = part.clamp(0.0, 1.0);
        if let Some(montre) = self.montre().as_mut() {
            montre.part = part;
        }
        Some(part)
    }
}

/// Un lien cliqué dans la fenêtre d'aperçu.
#[derive(Debug, Clone, Serialize)]
struct LienSuivi {
    onglet: u64,
    lien: String,
}

fn ecrans(app: &AppHandle) -> Vec<Ecran> {
    app.available_monitors()
        .unwrap_or_default()
        .iter()
        .map(|m| Ecran {
            x: m.position().x,
            y: m.position().y,
            largeur: m.size().width,
            hauteur: m.size().height,
        })
        .collect()
}

/// Le titre de la fenêtre d'aperçu porte le nom du document qu'elle montre.
fn nommer(app: &AppHandle, nom: &str) {
    if let Some(fenetre) = app.get_webview_window(FENETRE_APERCU) {
        // Un titre qui ne change pas ne gêne que lui-même.
        let _ = fenetre.set_title(&format!("{nom} · Aperçu · Aria MD"));
    }
}

fn creer(app: &AppHandle, etat: &Etat) -> tauri::Result<()> {
    // Le cadre est celui de Windows : réduire, agrandir, ancrer et redimensionner viennent avec lui.
    let fenetre = WebviewWindowBuilder::new(app, FENETRE_APERCU, WebviewUrl::default())
        .title("Aperçu · Aria MD")
        .inner_size(LARGEUR_INITIALE, HAUTEUR_INITIALE)
        .min_inner_size(LARGEUR_MIN, HAUTEUR_MIN)
        .center()
        .visible(false)
        .theme(Some(Theme::Dark))
        .background_color(Color(3, 8, 18, 255))
        .data_directory(etat.cache_webview.clone())
        .build()?;
    if let Some(place) = lire_place(&etat.dossier).filter(|p| saisissable(*p, &ecrans(app))) {
        // La position d'abord : la taille se compte alors avec l'échelle du bon écran.
        fenetre.set_position(PhysicalPosition::new(place.x, place.y))?;
        fenetre.set_size(PhysicalSize::new(place.largeur, place.hauteur))?;
        if place.agrandie {
            fenetre.maximize()?;
        }
    }
    fenetre.show()
}

/// Note où est la fenêtre d'aperçu, si elle est là et à l'écran.
fn retenir_place(app: &AppHandle) {
    let (Some(fenetre), Some(etat)) = (app.get_webview_window(FENETRE_APERCU), app.try_state::<Etat>())
    else {
        return;
    };
    if fenetre.is_minimized().unwrap_or(true) {
        return;
    }
    let (Ok(position), Ok(taille)) = (fenetre.outer_position(), fenetre.inner_size()) else {
        return;
    };
    let actuelle = Place {
        x: position.x,
        y: position.y,
        largeur: taille.width,
        hauteur: taille.height,
        agrandie: fenetre.is_maximized().unwrap_or(false),
    };
    // Agrandie, on garde la taille d'avant, pour la retrouver en la restaurant.
    let place = match lire_place(&etat.dossier) {
        Some(avant) if actuelle.agrandie => Place {
            agrandie: true,
            ..avant
        },
        _ => actuelle,
    };
    if let Err(e) = garder_place(&etat.dossier, place) {
        journal::consigner(
            &etat.dossier,
            "apercu",
            &format!("la place de la fenêtre n'a pas été gardée : {e}"),
        );
    }
}

/// Ce qui arrive aux deux fenêtres : la place de l'aperçu se note, la fenêtre principale apprend qu'il est fermé, et il
/// se ferme avec elle (sans quoi l'appli resterait ouverte sans sa fenêtre).
pub fn a_l_evenement(fenetre: &Window, evenement: &WindowEvent) {
    let app = fenetre.app_handle();
    match (fenetre.label(), evenement) {
        (FENETRE_APERCU, WindowEvent::CloseRequested { .. } | WindowEvent::Focused(false))
        | (FENETRE, WindowEvent::CloseRequested { .. }) => retenir_place(app),
        (FENETRE_APERCU, WindowEvent::Destroyed) => {
            // La fenêtre principale n'est peut-être déjà plus là : rien à lui dire alors.
            let _ = app.emit_to(FENETRE, "apercu-ferme", ());
        }
        (FENETRE, WindowEvent::Destroyed) => {
            if let Some(apercu) = app.get_webview_window(FENETRE_APERCU) {
                let _ = apercu.destroy();
            }
        }
        _ => {}
    }
}

/// Ouvre la fenêtre d'aperçu, ou la ramène au premier plan.
///
/// # Errors
/// La fenêtre n'a pas pu être créée.
#[tauri::command]
pub async fn detacher_apercu(app: AppHandle, etat: State<'_, Etat>) -> Result<(), String> {
    // Asynchrone exprès : créer une fenêtre depuis une commande synchrone bloque WebView2.
    if let Some(fenetre) = app.get_webview_window(FENETRE_APERCU) {
        let _ = fenetre.unminimize();
        let _ = fenetre.set_focus();
        return Ok(());
    }
    creer(&app, &etat).map_err(|e| format!("La fenêtre d'aperçu n'a pas pu s'ouvrir : {e}"))
}

/// Ferme la fenêtre d'aperçu.
///
/// # Errors
/// La fenêtre n'a pas pu être fermée.
#[tauri::command]
pub async fn rattacher_apercu(app: AppHandle) -> Result<(), String> {
    match app.get_webview_window(FENETRE_APERCU) {
        Some(fenetre) => fenetre
            .close()
            .map_err(|e| format!("La fenêtre d'aperçu n'a pas pu se fermer : {e}")),
        None => Ok(()),
    }
}

/// Donne à la fenêtre d'aperçu le document à montrer.
///
/// # Errors
/// Un texte plus gros que ce que l'appli ouvre, ou un envoi impossible.
#[tauri::command]
pub async fn envoyer_apercu(
    app: AppHandle,
    detache: State<'_, Detache>,
    onglet: u64,
    nom: String,
    contenu: String,
) -> Result<(), String> {
    if u64::try_from(contenu.len()).map_or(true, |taille| taille > TAILLE_MAX) {
        return Err("Ce document est trop gros pour l'aperçu détaché : rattache l'aperçu.".to_owned());
    }
    if nom.len() > NOM_MAX {
        return Err("Le nom du document est trop long pour l'aperçu détaché.".to_owned());
    }
    let montre = detache.recevoir(onglet, nom, contenu);
    if app.get_webview_window(FENETRE_APERCU).is_some() {
        nommer(&app, &montre.nom);
        app.emit_to(FENETRE_APERCU, "apercu-contenu", &montre)
            .map_err(|e| format!("L'aperçu détaché n'a pas pu être mis à jour : {e}"))?;
    }
    Ok(())
}

/// Fait défiler la fenêtre d'aperçu à cette part du parcours.
///
/// # Errors
/// Un nombre qui n'en est pas un, ou un envoi impossible.
#[tauri::command]
pub async fn defiler_apercu(app: AppHandle, detache: State<'_, Detache>, part: f64) -> Result<(), String> {
    let part = detache
        .defiler(part)
        .ok_or_else(|| "Défilement illisible.".to_owned())?;
    app.emit_to(FENETRE_APERCU, "apercu-defile", part)
        .map_err(|e| e.to_string())
}

/// Montre dans la fenêtre d'aperçu le titre écrit à cette ligne.
///
/// # Errors
/// Un envoi impossible.
#[tauri::command]
pub async fn aller_dans_apercu(app: AppHandle, ligne: u32) -> Result<(), String> {
    app.emit_to(FENETRE_APERCU, "apercu-aller", ligne)
        .map_err(|e| format!("L'aperçu détaché n'a pas pu suivre le Plan : {e}"))
}

/// Ce que la fenêtre d'aperçu doit montrer à son ouverture.
#[tauri::command]
pub async fn lire_apercu(app: AppHandle, detache: State<'_, Detache>) -> Result<Option<Montre>, String> {
    let montre = detache.montre().clone();
    // Le premier envoi a pu arriver avant que la fenêtre existe : elle prend son titre ici.
    if let Some(montre) = &montre {
        nommer(&app, &montre.nom);
    }
    Ok(montre)
}

/// Un lien relatif cliqué dans l'aperçu : la fenêtre principale revient devant et le traite comme les siens (Rust
/// vérifie alors où il mène, voir `resoudre_lien`).
///
/// # Errors
/// Un lien trop long, ou un envoi impossible.
#[tauri::command]
pub async fn suivre_lien_apercu(app: AppHandle, onglet: u64, lien: String) -> Result<(), String> {
    if lien.len() > LIEN_MAX {
        return Err("Ce lien est trop long pour être suivi.".to_owned());
    }
    app.emit_to(FENETRE, "apercu-lien", LienSuivi { onglet, lien })
        .map_err(|e| format!("Le lien n'a pas pu être suivi : {e}"))?;
    fenetre::ramener(&app);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    const PRINCIPAL: Ecran = Ecran {
        x: 0,
        y: 0,
        largeur: 1920,
        hauteur: 1080,
    };
    const A_DROITE: Ecran = Ecran {
        x: 1920,
        y: 0,
        largeur: 2560,
        hauteur: 1440,
    };

    fn place(x: i32, y: i32) -> Place {
        Place {
            x,
            y,
            largeur: 800,
            hauteur: 600,
            agrandie: false,
        }
    }

    #[test]
    fn une_place_sur_le_second_ecran_est_reprise() {
        assert!(saisissable(place(2400, 100), &[PRINCIPAL, A_DROITE]));
    }

    #[test]
    fn un_ecran_debranche_ne_garde_pas_la_fenetre_hors_de_vue() {
        assert!(!saisissable(place(2400, 100), &[PRINCIPAL]));
    }

    #[test]
    fn une_barre_de_titre_hors_de_l_ecran_est_refusee() {
        assert!(!saisissable(place(100, -300), &[PRINCIPAL]));
        assert!(!saisissable(place(100, 1075), &[PRINCIPAL]));
        assert!(!saisissable(place(-750, 100), &[PRINCIPAL]));
    }

    #[test]
    fn une_fenetre_calee_en_haut_reste_acceptee() {
        assert!(saisissable(place(0, -8), &[PRINCIPAL]));
    }

    #[test]
    fn des_nombres_extremes_ne_font_pas_planter() {
        let extreme = Place {
            x: i32::MAX,
            y: i32::MIN,
            largeur: u32::MAX,
            hauteur: u32::MAX,
            agrandie: false,
        };
        assert!(!saisissable(extreme, &[PRINCIPAL]));
    }

    #[test]
    fn la_place_gardee_se_relit() {
        let temporaire = tempfile::tempdir().unwrap();
        let dossier = Dossier::a(temporaire.path().join("donnees"));
        fs::create_dir_all(dossier.racine()).unwrap();
        assert_eq!(lire_place(&dossier), None);
        garder_place(&dossier, place(2400, 100)).unwrap();
        assert_eq!(lire_place(&dossier), Some(place(2400, 100)));
    }

    #[test]
    fn une_place_illisible_ou_absurde_est_ignoree() {
        let temporaire = tempfile::tempdir().unwrap();
        let dossier = Dossier::a(temporaire.path().join("donnees"));
        fs::create_dir_all(dossier.racine()).unwrap();
        for contenu in [
            "pas du json".to_owned(),
            r#"{"x":0,"y":0,"largeur":1,"hauteur":600}"#.to_owned(),
            r#"{"x":0,"y":0,"largeur":800,"hauteur":4000000}"#.to_owned(),
            " ".repeat(2000),
        ] {
            fs::write(fichier_place(&dossier), contenu).unwrap();
            assert_eq!(lire_place(&dossier), None);
        }
    }

    #[test]
    fn le_defilement_suit_l_onglet_et_repart_de_zero_pour_un_autre() {
        let detache = Detache::default();
        detache.recevoir(1, "a.md".to_owned(), "x".to_owned());
        assert_eq!(detache.defiler(0.5), Some(0.5));
        assert_eq!(detache.recevoir(1, "a.md".to_owned(), "xy".to_owned()).part, 0.5);
        assert_eq!(detache.recevoir(2, "b.md".to_owned(), "z".to_owned()).part, 0.0);
    }

    #[test]
    fn un_defilement_hors_bornes_est_ramene_et_un_non_nombre_refuse() {
        let detache = Detache::default();
        assert_eq!(detache.defiler(7.0), Some(1.0));
        assert_eq!(detache.defiler(-1.0), Some(0.0));
        assert_eq!(detache.defiler(f64::NAN), None);
        assert_eq!(detache.defiler(f64::INFINITY), None);
    }
}
