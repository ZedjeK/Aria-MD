//! L'arborescence d'un dossier que l'utilisateur a ouvert : ses sous-dossiers et ses documents Markdown, un dossier à la
//! fois (l'interface déplie à la demande).
//!
//! Ce module ne fait que lire. Il ne montre ni les fichiers cachés (nom qui commence par un point, comme `.git`), ni
//! `node_modules`, ni les fichiers qui ne sont pas du Markdown, et il **ne suit jamais un lien** (symbolique ou
//! jonction) : un lien dans le dossier pourrait mener hors de ce que l'utilisateur a choisi. Une liste est bornée, pour
//! qu'un dossier énorme ne fige ni la fenêtre ni la mémoire.

use std::fs;
use std::path::{Component, Path, PathBuf};

use serde::Serialize;

use crate::erreur::Erreur;

/// Combien d'éléments au plus une liste renvoie : au-delà, elle est marquée tronquée.
pub const MAX_ENTREES: usize = 1000;

/// Combien d'éléments du disque on regarde au plus dans un dossier, pour qu'un dossier démesuré ne fige rien.
const MAX_LUES: usize = 20_000;

/// Les dossiers qu'on ne montre jamais, en minuscules (les dossiers cachés sont déjà écartés par leur point).
const IGNORES: &[&str] = &["node_modules"];

/// Ce qu'est un élément de la liste.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Genre {
    /// Un sous-dossier, qui se déplie.
    Dossier,
    /// Un document Markdown, qui s'ouvre.
    Fichier,
}

/// Un élément d'un dossier, tel que l'interface l'affiche.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entree {
    pub nom: String,
    /// Le chemin complet : l'interface le redonne pour déplier ou ouvrir, et Rust le vérifie à chaque fois.
    pub chemin: String,
    pub genre: Genre,
}

/// Ce qu'un dossier contient, dossiers d'abord puis documents, chacun dans l'ordre alphabétique.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Contenu {
    pub entrees: Vec<Entree>,
    /// Le dossier en contient plus que ce qui est montré.
    pub tronque: bool,
}

/// Ce nom est-il celui d'un document Markdown (`.md` ou `.markdown`, majuscules permises) ?
pub fn est_markdown(chemin: &Path) -> bool {
    chemin
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("md") || e.eq_ignore_ascii_case("markdown"))
}

/// Liste ce que contient ce dossier.
///
/// # Errors
/// Si le dossier n'existe pas, n'est pas un dossier, ou ne se lit pas.
pub fn lister(dossier: &Path) -> Result<Contenu, Erreur> {
    lister_avec(dossier, MAX_ENTREES)
}

/// [`lister`] avec la borne en paramètre, pour que les tests n'aient pas à créer mille fichiers.
fn lister_avec(dossier: &Path, max: usize) -> Result<Contenu, Erreur> {
    let lecture = fs::read_dir(dossier).map_err(|e| Erreur::fichier("lecture du dossier", dossier, e))?;
    let mut entrees = Vec::new();
    let mut tronque = false;
    for (lues, element) in lecture.enumerate() {
        if lues >= MAX_LUES {
            tronque = true;
            break;
        }
        // Un élément illisible (droits, disparu entre-temps) est sauté : le reste du dossier se montre quand même.
        let Ok(element) = element else { continue };
        let Ok(genre_disque) = element.file_type() else {
            continue;
        };
        if genre_disque.is_symlink() {
            continue;
        }
        // Un nom qui n'est pas de l'Unicode ne ferait pas l'aller-retour par l'interface : il n'est pas montré.
        let Some(nom) = element.file_name().to_str().map(str::to_owned) else {
            continue;
        };
        if nom.starts_with('.') || IGNORES.contains(&nom.to_lowercase().as_str()) {
            continue;
        }
        let genre = if genre_disque.is_dir() {
            Genre::Dossier
        } else if genre_disque.is_file() && est_markdown(Path::new(&nom)) {
            Genre::Fichier
        } else {
            continue;
        };
        entrees.push(Entree {
            chemin: element.path().display().to_string(),
            nom,
            genre,
        });
    }
    entrees.sort_by_cached_key(|e| (e.genre == Genre::Fichier, e.nom.to_lowercase(), e.nom.clone()));
    if entrees.len() > max {
        entrees.truncate(max);
        tronque = true;
    }
    Ok(Contenu { entrees, tronque })
}

/// Ce chemin est-il dans le dossier ouvert (ou est-il ce dossier), sans `..` et sans lien sur le trajet ?
///
/// La racine, elle, a été choisie par l'utilisateur : elle peut être un lien, on ne la contrôle pas. Tout ce qui est
/// en dessous l'est.
///
/// # Errors
/// [`Erreur::HorsDuDossier`] si le chemin sort du dossier ou contient `..` ; [`Erreur::LienRefuse`] si un élément du
/// trajet est un lien ; une erreur de lecture si un élément du trajet n'existe pas.
pub fn verifier(racine: &Path, chemin: &Path) -> Result<(), Erreur> {
    let Ok(reste) = chemin.strip_prefix(racine) else {
        return Err(Erreur::HorsDuDossier(chemin.to_path_buf()));
    };
    let mut courant = PathBuf::from(racine);
    for composant in reste.components() {
        let Component::Normal(nom) = composant else {
            return Err(Erreur::HorsDuDossier(chemin.to_path_buf()));
        };
        courant.push(nom);
        let meta = fs::symlink_metadata(&courant).map_err(|e| Erreur::fichier("lecture de", &courant, e))?;
        if meta.file_type().is_symlink() {
            return Err(Erreur::LienRefuse(courant));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn creer(dossier: &Path, relatif: &str) {
        let chemin = dossier.join(relatif);
        if let Some(parent) = chemin.parent() {
            fs::create_dir_all(parent).unwrap();
        }
        fs::write(chemin, "# titre\n").unwrap();
    }

    fn noms(contenu: &Contenu) -> Vec<&str> {
        contenu.entrees.iter().map(|e| e.nom.as_str()).collect()
    }

    #[test]
    fn un_dossier_vide_ne_montre_rien() {
        let temp = tempfile::tempdir().unwrap();
        let contenu = lister(temp.path()).unwrap();
        assert!(contenu.entrees.is_empty());
        assert!(!contenu.tronque);
    }

    #[test]
    fn les_dossiers_viennent_avant_les_documents_dans_l_ordre_alphabetique() {
        let temp = tempfile::tempdir().unwrap();
        creer(temp.path(), "zebre.md");
        creer(temp.path(), "Alpha.md");
        creer(temp.path(), "beta.md");
        creer(temp.path(), "notes/a.md");
        creer(temp.path(), "Archives/a.md");
        let contenu = lister(temp.path()).unwrap();
        assert_eq!(
            noms(&contenu),
            ["Archives", "notes", "Alpha.md", "beta.md", "zebre.md"]
        );
        assert_eq!(contenu.entrees[0].genre, Genre::Dossier);
        assert_eq!(contenu.entrees[2].genre, Genre::Fichier);
    }

    #[test]
    fn seuls_les_documents_markdown_sont_montres() {
        let temp = tempfile::tempdir().unwrap();
        creer(temp.path(), "a.md");
        creer(temp.path(), "b.MARKDOWN");
        creer(temp.path(), "c.Md");
        creer(temp.path(), "d.txt");
        creer(temp.path(), "image.png");
        creer(temp.path(), "sans-extension");
        let contenu = lister(temp.path()).unwrap();
        assert_eq!(noms(&contenu), ["a.md", "b.MARKDOWN", "c.Md"]);
    }

    #[test]
    fn les_elements_caches_et_node_modules_sont_ecartes() {
        let temp = tempfile::tempdir().unwrap();
        creer(temp.path(), ".git/config.md");
        creer(temp.path(), ".cache.md");
        creer(temp.path(), "node_modules/x.md");
        creer(temp.path(), "Node_Modules/y.md");
        creer(temp.path(), "docs/a.md");
        let contenu = lister(temp.path()).unwrap();
        assert_eq!(noms(&contenu), ["docs"]);
    }

    #[test]
    fn le_chemin_d_un_element_permet_de_le_retrouver() {
        let temp = tempfile::tempdir().unwrap();
        creer(temp.path(), "docs/guide.md");
        let contenu = lister(temp.path()).unwrap();
        let dossier = contenu.entrees.first().unwrap();
        assert_eq!(PathBuf::from(&dossier.chemin), temp.path().join("docs"));
        let dedans = lister(Path::new(&dossier.chemin)).unwrap();
        assert_eq!(noms(&dedans), ["guide.md"]);
        assert_eq!(
            PathBuf::from(&dedans.entrees[0].chemin),
            temp.path().join("docs").join("guide.md")
        );
    }

    #[test]
    fn des_noms_avec_accents_et_espaces_passent() {
        let temp = tempfile::tempdir().unwrap();
        creer(temp.path(), "Écrits d'été/mon récit.md");
        let contenu = lister(temp.path()).unwrap();
        assert_eq!(noms(&contenu), ["Écrits d'été"]);
        let dedans = lister(Path::new(&contenu.entrees[0].chemin)).unwrap();
        assert_eq!(noms(&dedans), ["mon récit.md"]);
    }

    #[test]
    fn une_liste_trop_longue_est_tronquee_et_le_dit() {
        let temp = tempfile::tempdir().unwrap();
        for i in 0..5 {
            creer(temp.path(), &format!("n{i}.md"));
        }
        let contenu = lister_avec(temp.path(), 3).unwrap();
        assert_eq!(noms(&contenu), ["n0.md", "n1.md", "n2.md"]);
        assert!(contenu.tronque);
        let complet = lister_avec(temp.path(), 5).unwrap();
        assert_eq!(complet.entrees.len(), 5);
        assert!(!complet.tronque);
    }

    #[test]
    fn un_dossier_qui_n_existe_pas_ou_un_fichier_est_une_erreur() {
        let temp = tempfile::tempdir().unwrap();
        creer(temp.path(), "a.md");
        assert!(lister(&temp.path().join("absent")).is_err());
        assert!(lister(&temp.path().join("a.md")).is_err());
    }

    #[test]
    fn un_lien_n_est_pas_montre() {
        let temp = tempfile::tempdir().unwrap();
        let cible = tempfile::tempdir().unwrap();
        creer(cible.path(), "secret.md");
        creer(temp.path(), "vrai.md");
        // Créer un lien demande un droit que Windows n'accorde pas toujours : sans lui, le test n'a rien à montrer.
        if !lier(cible.path(), &temp.path().join("lien")) {
            return;
        }
        let contenu = lister(temp.path()).unwrap();
        assert_eq!(noms(&contenu), ["vrai.md"]);
    }

    #[test]
    fn verifier_accepte_la_racine_et_ce_qu_elle_contient() {
        let temp = tempfile::tempdir().unwrap();
        creer(temp.path(), "docs/a.md");
        verifier(temp.path(), temp.path()).unwrap();
        verifier(temp.path(), &temp.path().join("docs")).unwrap();
        verifier(temp.path(), &temp.path().join("docs").join("a.md")).unwrap();
    }

    #[test]
    fn verifier_refuse_ce_qui_sort_du_dossier() {
        let temp = tempfile::tempdir().unwrap();
        let autre = tempfile::tempdir().unwrap();
        creer(temp.path(), "docs/a.md");
        assert!(matches!(
            verifier(temp.path(), autre.path()),
            Err(Erreur::HorsDuDossier(_))
        ));
        let monte = temp.path().join("docs").join("..").join("..");
        assert!(matches!(
            verifier(temp.path(), &monte),
            Err(Erreur::HorsDuDossier(_))
        ));
        let voisin = temp.path().join("..").join("voisin");
        assert!(matches!(
            verifier(temp.path(), &voisin),
            Err(Erreur::HorsDuDossier(_))
        ));
    }

    #[test]
    fn verifier_refuse_un_chemin_qui_n_existe_pas() {
        let temp = tempfile::tempdir().unwrap();
        assert!(matches!(
            verifier(temp.path(), &temp.path().join("absent.md")),
            Err(Erreur::Fichier { .. })
        ));
    }

    #[test]
    fn verifier_refuse_de_passer_par_un_lien() {
        let temp = tempfile::tempdir().unwrap();
        let cible = tempfile::tempdir().unwrap();
        creer(cible.path(), "secret.md");
        if !lier(cible.path(), &temp.path().join("lien")) {
            return;
        }
        let chemin = temp.path().join("lien").join("secret.md");
        assert!(matches!(
            verifier(temp.path(), &chemin),
            Err(Erreur::LienRefuse(_))
        ));
    }

    /// Sous Windows, `NUL`, `CON` ou `COM1` (même suivis d'une extension) sont des périphériques, pas des fichiers : lire
    /// `CON.md` pourrait bloquer sur la console. `verifier` ne laisse passer que dossiers et fichiers ordinaires.
    #[cfg(windows)]
    #[test]
    fn verifier_refuse_un_nom_de_peripherique_de_windows() {
        let temp = tempfile::tempdir().unwrap();
        for nom in ["NUL", "NUL.md", "CON.md", "COM1.md", "aux.md"] {
            assert!(
                verifier(temp.path(), &temp.path().join(nom)).is_err(),
                "{nom} a été accepté"
            );
        }
    }

    #[test]
    fn est_markdown_regarde_l_extension_sans_tenir_compte_de_la_casse() {
        assert!(est_markdown(Path::new("a.md")));
        assert!(est_markdown(Path::new("a.MD")));
        assert!(est_markdown(Path::new("a.markdown")));
        assert!(!est_markdown(Path::new("a.txt")));
        assert!(!est_markdown(Path::new("md")));
        assert!(!est_markdown(Path::new("a.md.bak")));
    }

    /// Crée un lien de dossier ; `false` si le système refuse. Sous Windows, un lien symbolique demande un droit que
    /// l'utilisateur n'a pas toujours : on se rabat sur une jonction, qui n'en demande aucun et que l'arborescence
    /// doit refuser tout autant.
    fn lier(cible: &Path, lien: &Path) -> bool {
        #[cfg(windows)]
        {
            if std::os::windows::fs::symlink_dir(cible, lien).is_ok() {
                return true;
            }
            std::process::Command::new("cmd")
                .arg("/C")
                .arg("mklink")
                .arg("/J")
                .arg(lien)
                .arg(cible)
                .output()
                .is_ok_and(|sortie| sortie.status.success())
        }
        #[cfg(not(windows))]
        {
            std::os::unix::fs::symlink(cible, lien).is_ok()
        }
    }
}
