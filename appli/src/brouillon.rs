//! Les brouillons : une copie de sûreté de chaque document ouvert, écrite pendant qu'on tape, pour retrouver son texte si
//! l'appli s'arrête avant l'enregistrement (plantage, coupure de courant, fermeture forcée).
//!
//! Il y en a un par onglet, dans `sauvegardes\brouillon\<numéro>.json`, et il se remplace à chaque écriture. Le numéro est
//! celui de l'onglet : l'interface le choisit unique d'un lancement à l'autre, pour qu'un brouillon laissé par un arrêt ne
//! soit jamais écrasé par un onglet neuf. Avant les onglets, l'appli n'en gardait qu'un, dans `brouillon.json` : il est lu
//! comme le brouillon n° 0, puis proposé et effacé comme les autres.
//!
//! Un brouillon n'est jamais le document : l'enregistrement ne touche pas au fichier de l'utilisateur tant qu'il n'a pas
//! choisi « Enregistrer ». Il est effacé dès que le document est enregistré, abandonné ou fermé. Écrit à côté puis
//! remplacé comme le reste : un brouillon n'est jamais à moitié écrit.

use std::fs;
use std::io::ErrorKind;
use std::path::PathBuf;

use aria_coeur::Dossier;
use aria_coeur::donnees::ecrire_entier;
use serde::{Deserialize, Serialize};
use time::OffsetDateTime;
use time::macros::format_description;

use crate::documents::TAILLE_MAX;
use crate::erreur::Erreur;

/// Combien de brouillons au plus : bien plus que d'onglets ouverts, mais de quoi empêcher le dossier de grossir sans fin.
pub const MAX_BROUILLONS: usize = 50;

/// Le numéro du brouillon unique des versions d'avant les onglets (`brouillon.json`).
const NUMERO_ANCIEN: u64 = 0;
const NOM_ANCIEN: &str = "brouillon.json";

/// Un brouillon : le texte, et d'où il vient.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Brouillon {
    /// Le texte du document, avec des `\n` seulement.
    pub contenu: String,
    /// Le nom du fichier dont il vient ; rien pour un document qui n'en avait pas encore.
    pub nom: Option<String>,
    /// Quand il a été écrit, `AAAA-MM-JJ HH:MM:SS`, à l'heure de l'utilisateur.
    pub date: String,
}

/// `sauvegardes\brouillon\`.
fn dossier_des_brouillons(dossier: &Dossier) -> PathBuf {
    dossier.sauvegardes().join("brouillon")
}

/// Le fichier du brouillon d'un onglet : `<numéro>.json`, ou `brouillon.json` pour l'ancien brouillon unique.
#[must_use]
pub fn fichier(dossier: &Dossier, numero: u64) -> PathBuf {
    let nom = if numero == NUMERO_ANCIEN {
        NOM_ANCIEN.to_owned()
    } else {
        format!("{numero}.json")
    };
    dossier_des_brouillons(dossier).join(nom)
}

/// Le numéro qu'un nom de fichier désigne : `brouillon.json` → 0, `12.json` → 12 ; tout autre nom (dont `007.json`, que
/// l'appli n'écrit jamais) n'est pas un brouillon.
fn numero_de(nom: &str) -> Option<u64> {
    if nom == NOM_ANCIEN {
        return Some(NUMERO_ANCIEN);
    }
    let numero: u64 = nom.strip_suffix(".json")?.parse().ok()?;
    (numero != NUMERO_ANCIEN && format!("{numero}.json") == nom).then_some(numero)
}

/// Combien de fichiers de brouillon sont déjà là.
fn compter(dossier: &Dossier) -> usize {
    fs::read_dir(dossier_des_brouillons(dossier)).map_or(0, |entrees| {
        entrees
            .filter_map(Result::ok)
            .filter(|e| e.file_name().to_str().and_then(numero_de).is_some())
            .count()
    })
}

/// Écrit le brouillon de cet onglet, à la place du précédent.
///
/// # Errors
/// [`Erreur::BrouillonTropGros`] au-delà de [`TAILLE_MAX`] (le précédent reste), [`Erreur::TropDeBrouillons`] si un
/// nouvel onglet dépasserait [`MAX_BROUILLONS`], [`Erreur::Fichier`] si l'écriture échoue.
pub fn ecrire(dossier: &Dossier, numero: u64, contenu: &str, nom: Option<&str>) -> Result<(), Erreur> {
    let taille = u64::try_from(contenu.len()).unwrap_or(u64::MAX);
    if taille > TAILLE_MAX {
        return Err(Erreur::BrouillonTropGros {
            taille,
            max: TAILLE_MAX,
        });
    }
    let chemin = fichier(dossier, numero);
    if !chemin.exists() && compter(dossier) >= MAX_BROUILLONS {
        return Err(Erreur::TropDeBrouillons { max: MAX_BROUILLONS });
    }
    let brouillon = Brouillon {
        contenu: contenu.to_owned(),
        nom: nom.map(str::to_owned),
        date: maintenant(),
    };
    let octets = serde_json::to_vec(&brouillon)
        .map_err(|e| Erreur::fichier("écriture de", &chemin, std::io::Error::other(e)))?;
    Ok(ecrire_entier(&chemin, &octets)?)
}

/// La date et l'heure locales (UTC si Windows ne donne pas le décalage), `AAAA-MM-JJ HH:MM:SS`.
pub(crate) fn maintenant() -> String {
    let instant = OffsetDateTime::now_local().unwrap_or_else(|_| OffsetDateTime::now_utc());
    let forme = format_description!("[year]-[month]-[day] [hour]:[minute]:[second]");
    // La forme ne demande que des champs qu'une date a toujours.
    instant.format(forme).unwrap_or_default()
}

/// Lit un brouillon. Un fichier illisible (corrompu, ou trop gros pour avoir été écrit par l'appli) n'en est pas un.
fn lire_un(chemin: &std::path::Path) -> Option<Brouillon> {
    let taille = fs::metadata(chemin).ok()?.len();
    // Le JSON fait au plus six fois le texte (un caractère de contrôle s'écrit sur six caractères) : au-delà, ce n'est pas le nôtre.
    if taille > TAILLE_MAX.saturating_mul(6) {
        return None;
    }
    serde_json::from_slice(&fs::read(chemin).ok()?).ok()
}

/// Tous les brouillons laissés par un arrêt, du plus ancien au plus récent, avec leur numéro. Un fichier corrompu est
/// laissé de côté : il ne doit pas empêcher l'appli de démarrer.
///
/// # Errors
/// [`Erreur::Fichier`] si le dossier existe mais ne peut pas être lu.
pub fn lire_tous(dossier: &Dossier) -> Result<Vec<(u64, Brouillon)>, Erreur> {
    let racine = dossier_des_brouillons(dossier);
    let entrees = match fs::read_dir(&racine) {
        Ok(entrees) => entrees,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(Erreur::fichier("lecture de", racine, e)),
    };
    let mut trouves: Vec<(u64, Brouillon)> = entrees
        .filter_map(Result::ok)
        .filter_map(|e| {
            let numero = e.file_name().to_str().and_then(numero_de)?;
            Some((numero, lire_un(&e.path())?))
        })
        .collect();
    trouves.sort_by(|(na, a), (nb, b)| a.date.cmp(&b.date).then(na.cmp(nb)));
    trouves.truncate(MAX_BROUILLONS);
    Ok(trouves)
}

/// Efface le brouillon de cet onglet ; sans brouillon, ne fait rien.
///
/// # Errors
/// [`Erreur::Fichier`] si le fichier existe et ne peut pas être supprimé.
pub fn effacer(dossier: &Dossier, numero: u64) -> Result<(), Erreur> {
    let chemin = fichier(dossier, numero);
    match fs::remove_file(&chemin) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
        Err(e) => Err(Erreur::fichier("suppression de", chemin, e)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn donnees(temp: &std::path::Path) -> Dossier {
        Dossier::a(temp.join("donnees"))
    }

    fn contenus(dossier: &Dossier) -> Vec<(u64, String)> {
        lire_tous(dossier)
            .unwrap()
            .into_iter()
            .map(|(n, b)| (n, b.contenu))
            .collect()
    }

    #[test]
    fn sans_brouillon_il_n_y_a_rien_a_lire() {
        let temp = tempfile::tempdir().unwrap();
        assert!(lire_tous(&donnees(temp.path())).unwrap().is_empty());
    }

    #[test]
    fn un_brouillon_ecrit_se_relit_tel_quel() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        ecrire(
            &dossier,
            7,
            "# Titre\n\n« é » \"guillemets\" \\ \t fin\n",
            Some("notes.md"),
        )
        .unwrap();
        let lus = lire_tous(&dossier).unwrap();
        let (numero, lu) = lus.first().unwrap();
        assert_eq!(*numero, 7);
        assert_eq!(lu.contenu, "# Titre\n\n« é » \"guillemets\" \\ \t fin\n");
        assert_eq!(lu.nom.as_deref(), Some("notes.md"));
        assert_eq!(lu.date.len(), "2026-11-25 10:00:00".len());
    }

    #[test]
    fn un_document_sans_fichier_n_a_pas_de_nom() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        ecrire(&dossier, 1, "texte", None).unwrap();
        assert_eq!(lire_tous(&dossier).unwrap().first().unwrap().1.nom, None);
    }

    #[test]
    fn un_nouveau_brouillon_remplace_le_precedent_du_meme_onglet() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        ecrire(&dossier, 3, "un", Some("a.md")).unwrap();
        ecrire(&dossier, 3, "deux", Some("b.md")).unwrap();
        assert_eq!(contenus(&dossier), vec![(3, "deux".to_owned())]);
        // Rien d'autre que le brouillon dans son dossier : pas de provisoire oublié.
        let fichiers = fs::read_dir(fichier(&dossier, 3).parent().unwrap())
            .unwrap()
            .count();
        assert_eq!(fichiers, 1);
    }

    #[test]
    fn chaque_onglet_a_son_brouillon() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        ecrire(&dossier, 5, "cinq", None).unwrap();
        ecrire(&dossier, 9, "neuf", None).unwrap();
        let mut lus = contenus(&dossier);
        lus.sort();
        assert_eq!(lus, vec![(5, "cinq".to_owned()), (9, "neuf".to_owned())]);
    }

    #[test]
    fn effacer_ne_touche_qu_a_un_onglet_et_peut_se_repeter() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        effacer(&dossier, 5).unwrap();
        ecrire(&dossier, 5, "cinq", None).unwrap();
        ecrire(&dossier, 9, "neuf", None).unwrap();
        effacer(&dossier, 5).unwrap();
        effacer(&dossier, 5).unwrap();
        assert_eq!(contenus(&dossier), vec![(9, "neuf".to_owned())]);
    }

    #[test]
    fn les_brouillons_sortent_du_plus_ancien_au_plus_recent() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        let ancien = Brouillon {
            contenu: "ancien".to_owned(),
            nom: None,
            date: "2026-01-01 08:00:00".to_owned(),
        };
        let recent = Brouillon {
            contenu: "recent".to_owned(),
            nom: None,
            date: "2026-06-01 08:00:00".to_owned(),
        };
        // Le plus récent porte le plus petit numéro : c'est bien la date qui décide.
        ecrire_entier(&fichier(&dossier, 1), &serde_json::to_vec(&recent).unwrap()).unwrap();
        ecrire_entier(&fichier(&dossier, 2), &serde_json::to_vec(&ancien).unwrap()).unwrap();
        assert_eq!(
            contenus(&dossier),
            vec![(2, "ancien".to_owned()), (1, "recent".to_owned())]
        );
    }

    #[test]
    fn l_ancien_brouillon_unique_est_lu_comme_le_numero_zero() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        let ancien = Brouillon {
            contenu: "d'avant les onglets".to_owned(),
            nom: Some("vieux.md".to_owned()),
            date: "2026-12-01 09:00:00".to_owned(),
        };
        ecrire_entier(
            &dossier.sauvegardes().join("brouillon").join("brouillon.json"),
            &serde_json::to_vec(&ancien).unwrap(),
        )
        .unwrap();
        assert_eq!(contenus(&dossier), vec![(0, "d'avant les onglets".to_owned())]);
        effacer(&dossier, 0).unwrap();
        assert!(lire_tous(&dossier).unwrap().is_empty());
    }

    #[test]
    fn un_fichier_qui_n_est_pas_un_brouillon_est_ignore() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        ecrire(&dossier, 4, "vrai", None).unwrap();
        let racine = dossier.sauvegardes().join("brouillon");
        for nom in ["notes.txt", "007.json", "abc.json", ".4.json.tmp", "4.json.bak"] {
            fs::write(
                racine.join(nom),
                r#"{"contenu":"faux","nom":null,"date":"2026-01-01 00:00:00"}"#,
            )
            .unwrap();
        }
        assert_eq!(contenus(&dossier), vec![(4, "vrai".to_owned())]);
    }

    #[test]
    fn un_brouillon_corrompu_est_laisse_de_cote_et_se_remplace() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        ecrire(&dossier, 2, "texte", None).unwrap();
        ecrire(&dossier, 3, "autre", None).unwrap();
        fs::write(fichier(&dossier, 2), "{ pas du json").unwrap();
        assert_eq!(contenus(&dossier), vec![(3, "autre".to_owned())]);
        ecrire(&dossier, 2, "neuf", None).unwrap();
        assert!(contenus(&dossier).contains(&(2, "neuf".to_owned())));
    }

    #[test]
    fn un_texte_trop_gros_n_est_pas_garde_et_laisse_le_precedent() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        ecrire(&dossier, 1, "ancien", None).unwrap();
        let enorme = "a".repeat(usize::try_from(TAILLE_MAX).unwrap() + 1);
        assert!(matches!(
            ecrire(&dossier, 1, &enorme, None),
            Err(Erreur::BrouillonTropGros { .. })
        ));
        assert_eq!(contenus(&dossier), vec![(1, "ancien".to_owned())]);
    }

    #[test]
    fn un_texte_vide_est_un_brouillon_valide() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        ecrire(&dossier, 1, "", Some("vide.md")).unwrap();
        assert_eq!(contenus(&dossier), vec![(1, String::new())]);
    }

    #[test]
    fn le_nombre_de_brouillons_est_borne_mais_un_onglet_deja_la_peut_continuer() {
        let temp = tempfile::tempdir().unwrap();
        let dossier = donnees(temp.path());
        for numero in 1..=u64::try_from(MAX_BROUILLONS).unwrap() {
            ecrire(&dossier, numero, "texte", None).unwrap();
        }
        assert!(matches!(
            ecrire(&dossier, 10_000, "de trop", None),
            Err(Erreur::TropDeBrouillons { .. })
        ));
        ecrire(&dossier, 1, "toujours possible", None).unwrap();
        assert_eq!(lire_tous(&dossier).unwrap().len(), MAX_BROUILLONS);
    }
}
