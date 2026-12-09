//! Les fichiers récents : les derniers documents ouverts ou enregistrés, pour les rouvrir d'un clic.
//!
//! La liste vit ici, dans `recents.json` du dossier de données, et non dans les réglages de l'interface : Rust n'ouvre
//! un fichier que si l'utilisateur l'a désigné (`fichiers::accorde`), et ce droit ne survit pas à la fermeture de
//! l'appli. Un récent est un fichier que l'utilisateur a déjà désigné (fenêtre de Windows, dépôt, Explorateur,
//! « Enregistrer sous ») : seules les commandes de l'appli l'inscrivent, l'interface ne peut pas y ajouter un chemin.
//! Elle ne peut que demander d'en rouvrir un qui y figure.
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

use crate::erreur::Erreur;

/// Combien de fichiers la liste garde : assez pour retrouver ce qu'on vient de quitter, pas assez pour devenir un fouillis.
pub const MAX_RECENTS: usize = 10;

/// Un fichier plus gros n'a pas été écrit par l'appli : dix chemins de Windows (260 caractères, six fois plus une fois
/// échappés) tiennent largement dans 64 Kio.
const TAILLE_MAX: u64 = 64 * 1024;

/// Une lecture suivie d'une écriture ne se croise pas avec une autre : sinon l'une effacerait le travail de l'autre.
static VERROU: Mutex<()> = Mutex::new(());

/// Le contenu de `recents.json`, du plus récent au plus ancien.
#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct Liste {
    recents: Vec<String>,
}

/// `recents.json`, à la racine du dossier de données.
#[must_use]
pub fn fichier(dossier: &Dossier) -> PathBuf {
    dossier.racine().join("recents.json")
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

fn lire_liste(dossier: &Dossier) -> Result<Vec<String>, Erreur> {
    let chemin = fichier(dossier);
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
        .filter(|c| acceptable(c) && vus.insert(cle(c)))
        .take(MAX_RECENTS)
        .collect())
}

fn ecrire_liste(dossier: &Dossier, recents: Vec<String>) -> Result<(), Erreur> {
    let chemin = fichier(dossier);
    let octets = serde_json::to_vec(&Liste { recents })
        .map_err(|e| Erreur::fichier("écriture de", &chemin, std::io::Error::other(e)))?;
    Ok(ecrire_entier(&chemin, &octets)?)
}

/// Les fichiers récents, du plus récent au plus ancien.
///
/// # Errors
/// [`Erreur::Fichier`] si le fichier existe mais ne peut pas être lu.
pub fn lire(dossier: &Dossier) -> Result<Vec<PathBuf>, Erreur> {
    Ok(lire_liste(dossier)?.into_iter().map(PathBuf::from).collect())
}

/// Ce fichier figure-t-il dans les récents ? C'est ce qui permet de le rouvrir sans repasser par une fenêtre de Windows.
///
/// # Errors
/// [`Erreur::Fichier`] si la liste existe mais ne peut pas être lue.
pub fn contient(dossier: &Dossier, chemin: &Path) -> Result<bool, Erreur> {
    let Some(texte) = chemin.to_str() else {
        return Ok(false);
    };
    let cherche = cle(texte);
    Ok(lire_liste(dossier)?.iter().any(|c| cle(c) == cherche))
}

/// Met ce fichier en tête des récents ; s'il y était déjà, il remonte au lieu d'être doublé. Un chemin que l'appli ne
/// garde pas (relatif, avec `..`, pas en UTF-8) est ignoré sans erreur.
///
/// # Errors
/// [`Erreur::Fichier`] si la liste ne peut pas être lue ou écrite.
pub fn noter(dossier: &Dossier, chemin: &Path) -> Result<(), Erreur> {
    let Some(texte) = chemin.to_str().filter(|t| acceptable(t)) else {
        return Ok(());
    };
    let _verrou = VERROU.lock().unwrap_or_else(PoisonError::into_inner);
    let cherche = cle(texte);
    let mut liste = lire_liste(dossier)?;
    liste.retain(|c| cle(c) != cherche);
    liste.insert(0, texte.to_owned());
    liste.truncate(MAX_RECENTS);
    ecrire_liste(dossier, liste)
}

/// Retire ce fichier des récents ; absent, il n'y a rien à faire.
///
/// # Errors
/// [`Erreur::Fichier`] si la liste ne peut pas être lue ou écrite.
pub fn retirer(dossier: &Dossier, chemin: &Path) -> Result<(), Erreur> {
    let Some(texte) = chemin.to_str() else {
        return Ok(());
    };
    let _verrou = VERROU.lock().unwrap_or_else(PoisonError::into_inner);
    let cherche = cle(texte);
    let mut liste = lire_liste(dossier)?;
    let avant = liste.len();
    liste.retain(|c| cle(c) != cherche);
    if liste.len() == avant {
        return Ok(());
    }
    ecrire_liste(dossier, liste)
}

/// Vide la liste ; vide déjà, il n'y a rien à faire. Les fichiers eux-mêmes ne sont pas touchés.
///
/// # Errors
/// [`Erreur::Fichier`] si le fichier de la liste existe et ne peut pas être supprimé.
pub fn vider(dossier: &Dossier) -> Result<(), Erreur> {
    let _verrou = VERROU.lock().unwrap_or_else(PoisonError::into_inner);
    let chemin = fichier(dossier);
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

    /// Un chemin complet, qui n'a pas besoin d'exister : la liste ne touche pas aux fichiers.
    fn doc(temp: &Path, nom: &str) -> PathBuf {
        temp.join("docs").join(nom)
    }

    #[test]
    fn sans_fichier_la_liste_est_vide() {
        let temp = tempfile::tempdir().unwrap();
        assert!(lire(&donnees(temp.path())).unwrap().is_empty());
    }

    #[test]
    fn un_fichier_note_se_relit_en_tete() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, &doc(temp.path(), "a.md")).unwrap();
        noter(&dossier, &doc(temp.path(), "b.md")).unwrap();
        assert_eq!(
            lire(&dossier).unwrap(),
            vec![doc(temp.path(), "b.md"), doc(temp.path(), "a.md")]
        );
    }

    #[test]
    fn un_fichier_deja_present_remonte_sans_etre_double() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        for nom in ["a.md", "b.md", "c.md", "a.md"] {
            noter(&dossier, &doc(temp.path(), nom)).unwrap();
        }
        assert_eq!(
            lire(&dossier).unwrap(),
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
        noter(&dossier, &doc(temp.path(), "Notes.md")).unwrap();
        noter(&dossier, &doc(temp.path(), "NOTES.MD")).unwrap();
        let liste = lire(&dossier).unwrap();
        assert_eq!(liste, vec![doc(temp.path(), "NOTES.MD")]);
        assert!(contient(&dossier, &doc(temp.path(), "notes.md")).unwrap());
    }

    #[test]
    fn la_liste_ne_depasse_pas_son_maximum_et_perd_les_plus_anciens() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        for i in 0..MAX_RECENTS + 3 {
            noter(&dossier, &doc(temp.path(), &format!("{i}.md"))).unwrap();
        }
        let liste = lire(&dossier).unwrap();
        assert_eq!(liste.len(), MAX_RECENTS);
        assert_eq!(
            liste.first(),
            Some(&doc(temp.path(), &format!("{}.md", MAX_RECENTS + 2)))
        );
        assert!(!contient(&dossier, &doc(temp.path(), "0.md")).unwrap());
    }

    #[test]
    fn contient_ne_dit_oui_que_pour_un_fichier_note() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, &doc(temp.path(), "a.md")).unwrap();
        assert!(contient(&dossier, &doc(temp.path(), "a.md")).unwrap());
        assert!(!contient(&dossier, &doc(temp.path(), "autre.md")).unwrap());
    }

    #[test]
    fn retirer_ote_le_fichier_et_peut_se_repeter() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, &doc(temp.path(), "a.md")).unwrap();
        noter(&dossier, &doc(temp.path(), "b.md")).unwrap();
        retirer(&dossier, &doc(temp.path(), "a.md")).unwrap();
        retirer(&dossier, &doc(temp.path(), "a.md")).unwrap();
        assert_eq!(lire(&dossier).unwrap(), vec![doc(temp.path(), "b.md")]);
    }

    #[test]
    fn vider_efface_la_liste_et_peut_se_repeter() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, &doc(temp.path(), "a.md")).unwrap();
        vider(&dossier).unwrap();
        vider(&dossier).unwrap();
        assert!(lire(&dossier).unwrap().is_empty());
    }

    #[test]
    fn un_chemin_relatif_ou_avec_remontee_n_est_pas_garde() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, Path::new("notes.md")).unwrap();
        noter(&dossier, &doc(temp.path(), "..").join("secret.md")).unwrap();
        assert!(lire(&dossier).unwrap().is_empty());
        assert!(!fichier(&dossier).exists());
    }

    #[test]
    fn un_fichier_ecrit_a_la_main_n_ouvre_pas_n_importe_quoi() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        let bon = doc(temp.path(), "bon.md");
        let json = serde_json::json!({
            "recents": ["relatif.md", doc(temp.path(), "..").join("x.md"), bon, bon.clone()]
        });
        ecrire_entier(&fichier(&dossier), json.to_string().as_bytes()).unwrap();
        assert_eq!(lire(&dossier).unwrap(), vec![bon]);
    }

    #[test]
    fn un_fichier_corrompu_vaut_liste_vide_et_se_remplace() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        ecrire_entier(&fichier(&dossier), b"{ pas du json").unwrap();
        assert!(lire(&dossier).unwrap().is_empty());
        noter(&dossier, &doc(temp.path(), "a.md")).unwrap();
        assert_eq!(lire(&dossier).unwrap(), vec![doc(temp.path(), "a.md")]);
    }

    #[test]
    fn un_fichier_trop_gros_vaut_liste_vide() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        let enorme = vec![b' '; usize::try_from(TAILLE_MAX).unwrap() + 1];
        ecrire_entier(&fichier(&dossier), &enorme).unwrap();
        assert!(lire(&dossier).unwrap().is_empty());
    }

    #[test]
    fn l_ecriture_ne_laisse_rien_d_autre_que_la_liste() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        noter(&dossier, &doc(temp.path(), "a.md")).unwrap();
        noter(&dossier, &doc(temp.path(), "b.md")).unwrap();
        let fichiers: Vec<_> = fs::read_dir(dossier.racine())
            .unwrap()
            .map(|e| e.unwrap().file_name())
            .collect();
        assert_eq!(fichiers, vec![std::ffi::OsString::from("recents.json")]);
    }
}
