//! Les listes de « récents » : les derniers documents ouverts ou enregistrés (`recents.json`), et les derniers dossiers
//! ouverts dans l'arborescence (`dossiers.json`), pour les rouvrir d'un clic.
//!
//! Elles vivent ici, dans le dossier de données, et non dans les réglages de l'interface : Rust n'ouvre un fichier que
//! si l'utilisateur l'a désigné (`fichiers::accorde`), et ce droit ne survit pas à la fermeture de l'appli. Un élément
//! d'une liste a déjà été désigné (fenêtre de Windows, dépôt, Explorateur, « Enregistrer sous ») : seules les commandes
//! de l'appli l'inscrivent, l'interface ne peut pas y ajouter un chemin. Elle ne peut que demander d'en rouvrir un qui y
//! figure.
//!
//! Écrit à côté puis remplacé comme le reste : la liste n'est jamais à moitié écrite. Un fichier illisible ou trop gros
//! vaut « liste vide » ; il est remplacé à la prochaine inscription et ne doit pas empêcher l'appli de démarrer.

use std::collections::HashSet;
use std::fs;
use std::io::ErrorKind;
use std::path::{Component, Path, PathBuf};
use std::sync::{Mutex, PoisonError};

use aria_coeur::Dossier;
use aria_coeur::donnees::ecrire_entier;
use serde::{Deserialize, Serialize};

use crate::brouillon::maintenant;
use crate::erreur::Erreur;

/// Une sorte de liste : son fichier, et combien d'éléments elle garde.
#[derive(Debug, Clone, Copy)]
pub struct Sorte {
    fichier: &'static str,
    max: usize,
}

/// Les documents : assez pour retrouver ce sur quoi on a travaillé, pas assez pour devenir un fouillis.
pub const FICHIERS: Sorte = Sorte {
    fichier: "recents.json",
    max: 20,
};

/// Les dossiers de l'arborescence : on en change bien moins souvent que de document.
pub const DOSSIERS: Sorte = Sorte {
    fichier: "dossiers.json",
    max: 8,
};

/// Un fichier plus gros n'a pas été écrit par l'appli : vingt chemins de Windows (260 caractères, six fois plus une fois
/// échappés) tiennent largement dans 64 Kio.
const TAILLE_MAX: u64 = 64 * 1024;

/// Une lecture suivie d'une écriture ne se croise pas avec une autre : sinon l'une effacerait le travail de l'autre.
static VERROU: Mutex<()> = Mutex::new(());

/// Un élément d'une liste : son chemin, et la date de la dernière ouverture ou du dernier enregistrement.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Recent {
    pub chemin: String,
    /// `AAAA-MM-JJ HH:MM:SS`, heure locale ; vide pour un élément noté avant que les dates existent.
    #[serde(default)]
    pub date: String,
}

/// Ce que le fichier peut contenir : un élément daté, ou le seul chemin des versions d'avant les dates.
#[derive(Deserialize)]
#[serde(untagged)]
enum Lu {
    Date(Recent),
    SansDate(String),
}

impl From<Lu> for Recent {
    fn from(lu: Lu) -> Self {
        match lu {
            Lu::Date(recent) => recent,
            Lu::SansDate(chemin) => Recent {
                chemin,
                date: String::new(),
            },
        }
    }
}

/// Le contenu du fichier, du plus récent au plus ancien.
#[derive(Default, Deserialize)]
#[serde(default)]
struct Liste {
    recents: Vec<Lu>,
}

/// La même, à écrire.
#[derive(Serialize)]
struct ListeEcrite<'a> {
    recents: &'a [Recent],
}

/// Le fichier de cette liste, à la racine du dossier de données.
#[must_use]
pub fn fichier(dossier: &Dossier, sorte: Sorte) -> PathBuf {
    dossier.racine().join(sorte.fichier)
}

/// Windows ne distingue pas les majuscules des minuscules dans un chemin : `C:\Notes.md` et `c:\notes.md` sont le même fichier.
fn cle(chemin: &str) -> String {
    chemin.to_lowercase()
}

/// Un chemin que l'appli accepte de garder : complet, et sans `..`.
fn acceptable(chemin: &str) -> bool {
    let chemin = Path::new(chemin);
    chemin.is_absolute() && !chemin.components().any(|c| matches!(c, Component::ParentDir))
}

fn lire_liste(dossier: &Dossier, sorte: Sorte) -> Result<Vec<Recent>, Erreur> {
    let chemin = fichier(dossier, sorte);
    let taille = match fs::metadata(&chemin) {
        Ok(infos) => infos.len(),
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(Erreur::fichier("lecture de", chemin, e)),
    };
    if taille > TAILLE_MAX {
        return Ok(Vec::new());
    }
    let octets = fs::read(&chemin).map_err(|e| Erreur::fichier("lecture de", &chemin, e))?;
    let liste: Liste = serde_json::from_slice(&octets).unwrap_or_default();
    // Ce qui est lu n'est pas cru sur parole : un chemin relatif, avec `..` ou en double ne passe pas.
    let mut vus = HashSet::new();
    Ok(liste
        .recents
        .into_iter()
        .map(Recent::from)
        .filter(|r| acceptable(&r.chemin) && vus.insert(cle(&r.chemin)))
        .take(sorte.max)
        .collect())
}

fn ecrire_liste(dossier: &Dossier, sorte: Sorte, recents: &[Recent]) -> Result<(), Erreur> {
    let chemin = fichier(dossier, sorte);
    let octets = serde_json::to_vec(&ListeEcrite { recents })
        .map_err(|e| Erreur::fichier("écriture de", &chemin, std::io::Error::other(e)))?;
    Ok(ecrire_entier(&chemin, &octets)?)
}

/// La liste, du plus récent au plus ancien.
///
/// # Errors
/// [`Erreur::Fichier`] si le fichier existe mais ne peut pas être lu.
pub fn lire(dossier: &Dossier, sorte: Sorte) -> Result<Vec<Recent>, Erreur> {
    lire_liste(dossier, sorte)
}

/// Ce chemin figure-t-il dans la liste ? C'est ce qui permet de le rouvrir sans repasser par une fenêtre de Windows.
///
/// # Errors
/// [`Erreur::Fichier`] si la liste existe mais ne peut pas être lue.
pub fn contient(dossier: &Dossier, sorte: Sorte, chemin: &Path) -> Result<bool, Erreur> {
    let Some(texte) = chemin.to_str() else {
        return Ok(false);
    };
    let cherche = cle(texte);
    Ok(lire_liste(dossier, sorte)?
        .iter()
        .any(|r| cle(&r.chemin) == cherche))
}

/// Met ce chemin en tête de la liste, avec la date d'aujourd'hui ; s'il y était déjà, il remonte au lieu d'être doublé.
/// Un chemin que l'appli ne garde pas (relatif, avec `..`, pas en UTF-8) est ignoré sans erreur.
///
/// # Errors
/// [`Erreur::Fichier`] si la liste ne peut pas être lue ou écrite.
pub fn noter(dossier: &Dossier, sorte: Sorte, chemin: &Path) -> Result<(), Erreur> {
    let Some(texte) = chemin.to_str().filter(|t| acceptable(t)) else {
        return Ok(());
    };
    let _verrou = VERROU.lock().unwrap_or_else(PoisonError::into_inner);
    let cherche = cle(texte);
    let mut liste = lire_liste(dossier, sorte)?;
    liste.retain(|r| cle(&r.chemin) != cherche);
    liste.insert(
        0,
        Recent {
            chemin: texte.to_owned(),
            date: maintenant(),
        },
    );
    liste.truncate(sorte.max);
    ecrire_liste(dossier, sorte, &liste)
}

/// Retire ce chemin de la liste ; absent, il n'y a rien à faire.
///
/// # Errors
/// [`Erreur::Fichier`] si la liste ne peut pas être lue ou écrite.
pub fn retirer(dossier: &Dossier, sorte: Sorte, chemin: &Path) -> Result<(), Erreur> {
    let Some(texte) = chemin.to_str() else {
        return Ok(());
    };
    let _verrou = VERROU.lock().unwrap_or_else(PoisonError::into_inner);
    let cherche = cle(texte);
    let mut liste = lire_liste(dossier, sorte)?;
    let avant = liste.len();
    liste.retain(|r| cle(&r.chemin) != cherche);
    if liste.len() == avant {
        return Ok(());
    }
    ecrire_liste(dossier, sorte, &liste)
}

/// Vide la liste ; vide déjà, il n'y a rien à faire. Les fichiers et dossiers eux-mêmes ne sont pas touchés.
///
/// # Errors
/// [`Erreur::Fichier`] si le fichier de la liste existe et ne peut pas être supprimé.
pub fn vider(dossier: &Dossier, sorte: Sorte) -> Result<(), Erreur> {
    let _verrou = VERROU.lock().unwrap_or_else(PoisonError::into_inner);
    let chemin = fichier(dossier, sorte);
    match fs::remove_file(&chemin) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
        Err(e) => Err(Erreur::fichier("suppression de", chemin, e)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn donnees(temp: &Path) -> Dossier {
        Dossier::a(temp.join("donnees"))
    }

    /// Les chemins de la liste des documents, sans leurs dates.
    fn chemins(dossier: &Dossier) -> Vec<PathBuf> {
        lire(dossier, FICHIERS)
            .unwrap()
            .into_iter()
            .map(|r| PathBuf::from(r.chemin))
            .collect()
    }

    /// Un chemin complet, qui n'a pas besoin d'exister : la liste ne touche pas aux fichiers.
    fn doc(temp: &Path, nom: &str) -> PathBuf {
        temp.join("docs").join(nom)
    }

    #[test]
    fn sans_fichier_la_liste_est_vide() {
        let temp = tempfile::tempdir().unwrap();
        assert!(chemins(&donnees(temp.path())).is_empty());
    }

    #[test]
    fn un_fichier_note_se_relit_en_tete() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, FICHIERS, &doc(temp.path(), "a.md")).unwrap();
        noter(&dossier, FICHIERS, &doc(temp.path(), "b.md")).unwrap();
        assert_eq!(
            chemins(&dossier),
            vec![doc(temp.path(), "b.md"), doc(temp.path(), "a.md")]
        );
    }

    #[test]
    fn un_fichier_deja_present_remonte_sans_etre_double() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        for nom in ["a.md", "b.md", "c.md", "a.md"] {
            noter(&dossier, FICHIERS, &doc(temp.path(), nom)).unwrap();
        }
        assert_eq!(
            chemins(&dossier),
            vec![
                doc(temp.path(), "a.md"),
                doc(temp.path(), "c.md"),
                doc(temp.path(), "b.md")
            ]
        );
    }

    #[test]
    fn les_majuscules_ne_font_pas_un_autre_fichier() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, FICHIERS, &doc(temp.path(), "Notes.md")).unwrap();
        noter(&dossier, FICHIERS, &doc(temp.path(), "NOTES.MD")).unwrap();
        let liste = chemins(&dossier);
        assert_eq!(liste, vec![doc(temp.path(), "NOTES.MD")]);
        assert!(contient(&dossier, FICHIERS, &doc(temp.path(), "notes.md")).unwrap());
    }

    #[test]
    fn la_liste_ne_depasse_pas_son_maximum_et_perd_les_plus_anciens() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        for i in 0..FICHIERS.max + 3 {
            noter(&dossier, FICHIERS, &doc(temp.path(), &format!("{i}.md"))).unwrap();
        }
        let liste = chemins(&dossier);
        assert_eq!(liste.len(), FICHIERS.max);
        assert_eq!(
            liste.first(),
            Some(&doc(temp.path(), &format!("{}.md", FICHIERS.max + 2)))
        );
        assert!(!contient(&dossier, FICHIERS, &doc(temp.path(), "0.md")).unwrap());
    }

    #[test]
    fn contient_ne_dit_oui_que_pour_un_fichier_note() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, FICHIERS, &doc(temp.path(), "a.md")).unwrap();
        assert!(contient(&dossier, FICHIERS, &doc(temp.path(), "a.md")).unwrap());
        assert!(!contient(&dossier, FICHIERS, &doc(temp.path(), "autre.md")).unwrap());
    }

    #[test]
    fn retirer_ote_le_fichier_et_peut_se_repeter() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, FICHIERS, &doc(temp.path(), "a.md")).unwrap();
        noter(&dossier, FICHIERS, &doc(temp.path(), "b.md")).unwrap();
        retirer(&dossier, FICHIERS, &doc(temp.path(), "a.md")).unwrap();
        retirer(&dossier, FICHIERS, &doc(temp.path(), "a.md")).unwrap();
        assert_eq!(chemins(&dossier), vec![doc(temp.path(), "b.md")]);
    }

    #[test]
    fn vider_efface_la_liste_et_peut_se_repeter() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, FICHIERS, &doc(temp.path(), "a.md")).unwrap();
        vider(&dossier, FICHIERS).unwrap();
        vider(&dossier, FICHIERS).unwrap();
        assert!(chemins(&dossier).is_empty());
    }

    #[test]
    fn un_chemin_relatif_ou_avec_remontee_n_est_pas_garde() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, FICHIERS, Path::new("notes.md")).unwrap();
        noter(&dossier, FICHIERS, &doc(temp.path(), "..").join("secret.md")).unwrap();
        assert!(chemins(&dossier).is_empty());
        assert!(!fichier(&dossier, FICHIERS).exists());
    }

    #[test]
    fn un_fichier_ecrit_a_la_main_n_ouvre_pas_n_importe_quoi() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        let bon = doc(temp.path(), "bon.md");
        let json = serde_json::json!({
            "recents": ["relatif.md", doc(temp.path(), "..").join("x.md"), bon, bon.clone()]
        });
        ecrire_entier(&fichier(&dossier, FICHIERS), json.to_string().as_bytes()).unwrap();
        assert_eq!(chemins(&dossier), vec![bon]);
    }

    #[test]
    fn un_fichier_corrompu_vaut_liste_vide_et_se_remplace() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        ecrire_entier(&fichier(&dossier, FICHIERS), b"{ pas du json").unwrap();
        assert!(chemins(&dossier).is_empty());
        noter(&dossier, FICHIERS, &doc(temp.path(), "a.md")).unwrap();
        assert_eq!(chemins(&dossier), vec![doc(temp.path(), "a.md")]);
    }

    #[test]
    fn un_fichier_trop_gros_vaut_liste_vide() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        let enorme = vec![b' '; usize::try_from(TAILLE_MAX).unwrap() + 1];
        ecrire_entier(&fichier(&dossier, FICHIERS), &enorme).unwrap();
        assert!(chemins(&dossier).is_empty());
    }

    #[test]
    fn l_ecriture_ne_laisse_rien_d_autre_que_la_liste() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, FICHIERS, &doc(temp.path(), "a.md")).unwrap();
        noter(&dossier, FICHIERS, &doc(temp.path(), "b.md")).unwrap();
        let fichiers: Vec<_> = fs::read_dir(dossier.racine())
            .unwrap()
            .map(|e| e.unwrap().file_name())
            .collect();
        assert_eq!(fichiers, vec![std::ffi::OsString::from("recents.json")]);
    }

    #[test]
    fn chaque_fichier_note_porte_la_date_du_moment() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, FICHIERS, &doc(temp.path(), "a.md")).unwrap();
        let liste = lire(&dossier, FICHIERS).unwrap();
        assert_eq!(liste[0].date.len(), "2026-12-09 22:00:00".len());
    }

    #[test]
    fn une_liste_d_avant_les_dates_se_relit_et_garde_ses_fichiers() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        let json = serde_json::json!({ "recents": [doc(temp.path(), "a.md"), doc(temp.path(), "b.md")] });
        ecrire_entier(&fichier(&dossier, FICHIERS), json.to_string().as_bytes()).unwrap();
        let liste = lire(&dossier, FICHIERS).unwrap();
        assert_eq!(
            chemins(&dossier),
            vec![doc(temp.path(), "a.md"), doc(temp.path(), "b.md")]
        );
        assert!(liste.iter().all(|r| r.date.is_empty()));
        // La prochaine écriture passe au nouveau format sans rien perdre.
        noter(&dossier, FICHIERS, &doc(temp.path(), "c.md")).unwrap();
        assert_eq!(chemins(&dossier).len(), 3);
    }

    #[test]
    fn les_dossiers_ont_leur_propre_liste_plus_courte() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, FICHIERS, &doc(temp.path(), "a.md")).unwrap();
        for i in 0..DOSSIERS.max + 2 {
            noter(&dossier, DOSSIERS, &doc(temp.path(), &format!("d{i}"))).unwrap();
        }
        assert_eq!(lire(&dossier, DOSSIERS).unwrap().len(), DOSSIERS.max);
        assert_eq!(chemins(&dossier), vec![doc(temp.path(), "a.md")]);
        vider(&dossier, DOSSIERS).unwrap();
        assert_eq!(chemins(&dossier).len(), 1);
    }
}
