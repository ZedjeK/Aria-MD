//! Les liens relatifs d'un document Markdown vers un autre document (`[voir](autre.md)`) : où ils mènent, et si l'appli
//! veut bien les suivre.
//!
//! Un document peut venir de n'importe où : ses liens ne sont pas de confiance. Un lien ne s'ouvre donc que s'il reste
//! dans ce que l'utilisateur a déjà désigné :
//! - si le document est dans le dossier ouvert (arborescence), tout ce qui est dans ce dossier ;
//! - sinon, le dossier du document lui-même et ses sous-dossiers, sans remonter.
//!
//! Sont refusés : les adresses absolues (`C:\…`, `\\serveur\…`, `/…`), celles qui ont un protocole (`https:`, `file:`) ou
//! un `:` (flux de données alternatif de Windows), les `..` qui sortent de la zone permise, les liens (symboliques ou
//! jonctions) sur le trajet, et tout ce qui n'est pas un fichier Markdown qui existe.

use std::fs;
use std::path::{Component, Path, PathBuf};

use crate::arbre;
use crate::erreur::Erreur;

/// La longueur d'un lien qu'on accepte de résoudre, en caractères.
const LONGUEUR_MAX: usize = 1024;

/// Où mène ce lien, écrit dans le document `source` ?
///
/// `racine` est le dossier ouvert dans l'arborescence, s'il y en a un.
///
/// # Errors
/// [`Erreur::LienIllisible`] si l'adresse n'est pas un chemin relatif acceptable ; [`Erreur::HorsDuDossier`] si elle
/// sort de la zone permise ; [`Erreur::LienRefuse`] si le trajet passe par un lien ; [`Erreur::PasMarkdown`] si la cible
/// n'est pas un fichier Markdown ; une erreur de lecture si elle n'existe pas.
pub fn resoudre(source: &Path, racine: Option<&Path>, lien: &str) -> Result<PathBuf, Erreur> {
    let Some(dossier_du_document) = source.parent() else {
        return Err(Erreur::LienIllisible(lien.to_owned()));
    };
    let relatif = nettoyer(lien)?;
    // La zone permise : le dossier ouvert si le document y est, sinon le dossier du document.
    let zone = match racine {
        Some(racine) if source.starts_with(racine) => racine,
        _ => dossier_du_document,
    };
    let mut cible = dossier_du_document.to_path_buf();
    for morceau in relatif.split('/') {
        match morceau {
            "" | "." => {}
            ".." => {
                // Remonter plus haut que la racine du disque n'a pas de sens.
                if !cible.pop() {
                    return Err(Erreur::HorsDuDossier(PathBuf::from(lien)));
                }
            }
            nom => cible.push(nom),
        }
    }
    // Lexicalement dans la zone, puis sans lien sur le trajet et existant : `arbre::verifier` fait les deux.
    if !cible.starts_with(zone) {
        return Err(Erreur::HorsDuDossier(PathBuf::from(lien)));
    }
    arbre::verifier(zone, &cible)?;
    if !arbre::est_markdown(&cible) {
        return Err(Erreur::PasMarkdown(cible));
    }
    let meta = fs::symlink_metadata(&cible).map_err(|e| Erreur::fichier("lecture de", &cible, e))?;
    if !meta.is_file() {
        return Err(Erreur::PasMarkdown(cible));
    }
    Ok(cible)
}

/// L'adresse, avec des `/` partout, si c'est bien un chemin relatif sans rien de suspect.
fn nettoyer(lien: &str) -> Result<String, Erreur> {
    let illisible = || Erreur::LienIllisible(lien.chars().take(80).collect());
    if lien.is_empty() || lien.chars().count() > LONGUEUR_MAX {
        return Err(illisible());
    }
    // `:` : un protocole (`https:`), une lettre de disque (`C:`) ou un flux de données alternatif (`a.md:flux`).
    // Les caractères de contrôle et ceux que Windows interdit dans un nom n'ont rien à faire dans un lien vers un fichier.
    if lien
        .chars()
        .any(|c| c.is_control() || matches!(c, ':' | '<' | '>' | '"' | '|' | '?' | '*'))
    {
        return Err(illisible());
    }
    let propre = lien.replace('\\', "/");
    // Absolu (`/x`, `\x`) ou réseau (`//serveur/x`, `\\serveur\x`) : un lien relatif ne commence pas par une barre.
    if propre.starts_with('/') {
        return Err(illisible());
    }
    // Une dernière précaution : rien qui ressemble à un préfixe de disque ou à une racine, quelle que soit la plateforme.
    if Path::new(&propre)
        .components()
        .any(|c| matches!(c, Component::Prefix(_) | Component::RootDir))
    {
        return Err(illisible());
    }
    Ok(propre)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn creer(dossier: &Path, relatif: &str) -> PathBuf {
        let chemin = dossier.join(relatif);
        if let Some(parent) = chemin.parent() {
            fs::create_dir_all(parent).unwrap();
        }
        fs::write(&chemin, "# titre\n").unwrap();
        chemin
    }

    /// Crée un lien de dossier ; `false` si le système refuse. Une jonction ne demande aucun droit sous Windows.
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

    #[test]
    fn un_voisin_du_meme_dossier_se_resout() {
        let temp = tempfile::tempdir().unwrap();
        let source = creer(temp.path(), "a.md");
        let voisin = creer(temp.path(), "b.md");
        assert_eq!(resoudre(&source, None, "b.md").unwrap(), voisin);
        assert_eq!(resoudre(&source, None, "./b.md").unwrap(), voisin);
    }

    #[test]
    fn un_sous_dossier_se_resout_avec_des_barres_de_windows_ou_non() {
        let temp = tempfile::tempdir().unwrap();
        let source = creer(temp.path(), "a.md");
        let cible = creer(temp.path(), "docs/guide.md");
        assert_eq!(resoudre(&source, None, "docs/guide.md").unwrap(), cible);
        assert_eq!(resoudre(&source, None, "docs\\guide.md").unwrap(), cible);
        assert_eq!(resoudre(&source, None, "docs/../docs/./guide.md").unwrap(), cible);
    }

    #[test]
    fn la_casse_du_nom_d_extension_ne_compte_pas() {
        let temp = tempfile::tempdir().unwrap();
        let source = creer(temp.path(), "a.md");
        creer(temp.path(), "b.MARKDOWN");
        assert!(resoudre(&source, None, "b.MARKDOWN").is_ok());
    }

    #[test]
    fn remonter_hors_du_dossier_du_document_est_refuse_sans_dossier_ouvert() {
        let temp = tempfile::tempdir().unwrap();
        let source = creer(temp.path(), "docs/a.md");
        creer(temp.path(), "autre.md");
        assert!(matches!(
            resoudre(&source, None, "../autre.md"),
            Err(Erreur::HorsDuDossier(_))
        ));
    }

    #[test]
    fn avec_un_dossier_ouvert_on_peut_remonter_jusqu_a_sa_racine() {
        let temp = tempfile::tempdir().unwrap();
        let source = creer(temp.path(), "docs/a.md");
        let autre = creer(temp.path(), "autre.md");
        assert_eq!(
            resoudre(&source, Some(temp.path()), "../autre.md").unwrap(),
            autre
        );
    }

    #[test]
    fn avec_un_dossier_ouvert_on_ne_remonte_pas_plus_haut_que_sa_racine() {
        let temp = tempfile::tempdir().unwrap();
        let source = creer(temp.path(), "racine/docs/a.md");
        creer(temp.path(), "hors.md");
        let racine = temp.path().join("racine");
        assert!(matches!(
            resoudre(&source, Some(&racine), "../../hors.md"),
            Err(Erreur::HorsDuDossier(_))
        ));
    }

    #[test]
    fn un_dossier_ouvert_qui_ne_contient_pas_le_document_ne_change_rien() {
        let temp = tempfile::tempdir().unwrap();
        let source = creer(temp.path(), "docs/a.md");
        creer(temp.path(), "autre.md");
        let ailleurs = tempfile::tempdir().unwrap();
        assert!(matches!(
            resoudre(&source, Some(ailleurs.path()), "../autre.md"),
            Err(Erreur::HorsDuDossier(_))
        ));
    }

    #[test]
    fn trop_de_remontees_est_refuse_sans_planter() {
        let temp = tempfile::tempdir().unwrap();
        let source = creer(temp.path(), "a.md");
        let lien = "../".repeat(100) + "x.md";
        assert!(resoudre(&source, None, &lien).is_err());
        assert!(resoudre(&source, Some(temp.path()), &lien).is_err());
    }

    #[test]
    fn une_adresse_absolue_ou_reseau_ou_avec_protocole_est_refusee() {
        let temp = tempfile::tempdir().unwrap();
        let source = creer(temp.path(), "a.md");
        let secret = creer(temp.path(), "b.md");
        for lien in [
            secret.display().to_string().as_str(),
            "C:\\Windows\\win.md",
            "C:/x.md",
            "/etc/x.md",
            "\\x.md",
            "//serveur/partage/x.md",
            "\\\\serveur\\partage\\x.md",
            "https://exemple.fr/x.md",
            "file:///C:/x.md",
            "mailto:x@y.fr",
            "b.md:flux",
        ] {
            assert!(
                matches!(resoudre(&source, None, lien), Err(Erreur::LienIllisible(_))),
                "{lien} a été accepté"
            );
        }
    }

    #[test]
    fn les_adresses_vides_longues_ou_avec_des_caracteres_de_controle_sont_refusees() {
        let temp = tempfile::tempdir().unwrap();
        let source = creer(temp.path(), "a.md");
        creer(temp.path(), "b.md");
        for lien in [
            "",
            "b\0.md",
            "b\n.md",
            "b?.md",
            "b*.md",
            "b|.md",
            &"x".repeat(LONGUEUR_MAX + 1),
        ] {
            assert!(resoudre(&source, None, lien).is_err(), "{lien:?} a été accepté");
        }
    }

    #[test]
    fn seuls_les_documents_markdown_qui_existent_sont_ouverts() {
        let temp = tempfile::tempdir().unwrap();
        let source = creer(temp.path(), "a.md");
        creer(temp.path(), "notes.txt");
        fs::create_dir(temp.path().join("dossier.md")).unwrap();
        assert!(matches!(
            resoudre(&source, None, "notes.txt"),
            Err(Erreur::PasMarkdown(_))
        ));
        assert!(matches!(
            resoudre(&source, None, "dossier.md"),
            Err(Erreur::PasMarkdown(_))
        ));
        assert!(matches!(
            resoudre(&source, None, "absent.md"),
            Err(Erreur::Fichier { .. })
        ));
        assert!(matches!(
            resoudre(&source, None, "docs/"),
            Err(Erreur::Fichier { .. } | Erreur::PasMarkdown(_))
        ));
    }

    #[test]
    fn un_lien_sur_le_trajet_est_refuse() {
        let temp = tempfile::tempdir().unwrap();
        let cible = tempfile::tempdir().unwrap();
        creer(cible.path(), "secret.md");
        let source = creer(temp.path(), "a.md");
        if !lier(cible.path(), &temp.path().join("lien")) {
            return;
        }
        assert!(matches!(
            resoudre(&source, None, "lien/secret.md"),
            Err(Erreur::LienRefuse(_))
        ));
    }

    #[cfg(windows)]
    #[test]
    fn un_nom_de_peripherique_de_windows_est_refuse() {
        let temp = tempfile::tempdir().unwrap();
        let source = creer(temp.path(), "a.md");
        for lien in ["NUL.md", "CON.md", "COM1.md", "aux.md"] {
            assert!(resoudre(&source, None, lien).is_err(), "{lien} a été accepté");
        }
    }

    #[test]
    fn un_document_sans_dossier_n_a_pas_de_liens() {
        assert!(matches!(
            resoudre(Path::new(""), None, "b.md"),
            Err(Erreur::LienIllisible(_))
        ));
    }
}
