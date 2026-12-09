//! L'export d'un document en page HTML : l'interface fabrique la page (elle seule connaît le rendu), Rust l'écrit à
//! l'endroit que l'utilisateur a choisi dans « Enregistrer sous ».
//!
//! Deux garde-fous, parce que le texte vient de l'interface : l'export ne s'écrit que dans un fichier `.html` ou `.htm`
//! (jamais par-dessus un document `.md` par erreur), et sa taille est bornée. Un fichier déjà là est d'abord copié dans
//! `sauvegardes\`, comme toute réécriture d'un fichier de l'utilisateur.

use std::path::{Path, PathBuf};

use aria_coeur::Dossier;

use crate::erreur::Erreur;

/// La taille de la plus grosse page exportée, en octets : un document de 10 Mo (le plus gros qu'on ouvre) tient largement.
pub const TAILLE_MAX: usize = 32 * 1024 * 1024;

/// Cet export peut-il s'écrire là, à cette taille ?
///
/// # Errors
/// [`Erreur::ExportPasHtml`] si le fichier n'est pas un `.html` ou `.htm` ; [`Erreur::ExportTropGros`] si la page dépasse
/// [`TAILLE_MAX`].
pub fn verifier(chemin: &Path, taille: usize) -> Result<(), Erreur> {
    let html = chemin
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("html") || e.eq_ignore_ascii_case("htm"));
    if !html {
        return Err(Erreur::ExportPasHtml(chemin.to_path_buf()));
    }
    if taille > TAILLE_MAX {
        return Err(Erreur::ExportTropGros {
            taille: taille as u64,
            max: TAILLE_MAX as u64,
        });
    }
    Ok(())
}

/// Écrit la page, après avoir copié l'ancien fichier s'il existe. Renvoie le chemin de la copie, `None` pour un fichier neuf.
///
/// # Errors
/// Celles de [`verifier`], puis celles de l'écriture (la copie échoue, ou l'écriture : le fichier d'origine reste intact).
pub fn ecrire(dossier: &Dossier, chemin: &Path, page: &str) -> Result<Option<PathBuf>, Erreur> {
    verifier(chemin, page.len())?;
    Ok(aria_coeur::fichiers::reecrire(dossier, chemin, page.as_bytes())?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn dossier(temp: &Path) -> Dossier {
        Dossier::a(temp.join("donnees"))
    }

    #[test]
    fn seuls_les_fichiers_html_sont_acceptes() {
        assert!(verifier(Path::new("a.html"), 10).is_ok());
        assert!(verifier(Path::new("a.HTM"), 10).is_ok());
        assert!(verifier(Path::new("dossier.md/a.Html"), 10).is_ok());
        for refuse in ["a.md", "a.markdown", "a.txt", "a", "a.html.md", "html", "a.exe"] {
            assert!(
                matches!(verifier(Path::new(refuse), 10), Err(Erreur::ExportPasHtml(_))),
                "{refuse} a été accepté"
            );
        }
    }

    #[test]
    fn une_page_trop_grosse_est_refusee() {
        assert!(verifier(Path::new("a.html"), TAILLE_MAX).is_ok());
        assert!(matches!(
            verifier(Path::new("a.html"), TAILLE_MAX + 1),
            Err(Erreur::ExportTropGros { .. })
        ));
    }

    #[test]
    fn la_page_est_ecrite_telle_quelle() {
        let temp = tempfile::tempdir().unwrap();
        let chemin = temp.path().join("export.html");
        let copie = ecrire(&dossier(temp.path()), &chemin, "<p>été</p>\n").unwrap();
        assert!(copie.is_none());
        assert_eq!(fs::read_to_string(&chemin).unwrap(), "<p>été</p>\n");
    }

    #[test]
    fn un_export_qui_remplace_un_fichier_en_garde_la_copie() {
        let temp = tempfile::tempdir().unwrap();
        let chemin = temp.path().join("export.html");
        fs::write(&chemin, "ancien").unwrap();
        let copie = ecrire(&dossier(temp.path()), &chemin, "nouveau").unwrap();
        assert_eq!(fs::read_to_string(&chemin).unwrap(), "nouveau");
        let copie = copie.expect("l'ancien contenu doit être copié");
        assert_eq!(fs::read_to_string(copie).unwrap(), "ancien");
    }

    #[test]
    fn un_refus_n_ecrit_rien_et_ne_touche_pas_au_document() {
        let temp = tempfile::tempdir().unwrap();
        let document = temp.path().join("notes.md");
        fs::write(&document, "# mon texte").unwrap();
        assert!(ecrire(&dossier(temp.path()), &document, "<p>x</p>").is_err());
        assert_eq!(fs::read_to_string(&document).unwrap(), "# mon texte");
        assert!(!temp.path().join("donnees").exists());
    }
}
