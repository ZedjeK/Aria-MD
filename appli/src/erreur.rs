//! Les erreurs du métier d'Aria MD, en français : elles peuvent être montrées telles quelles à l'utilisateur.

use std::path::PathBuf;

#[derive(Debug, thiserror::Error)]
pub enum Erreur {
    /// Une lecture ou une écriture a échoué ; le chemin dit où.
    #[error("{action} {chemin} : {source}")]
    Fichier {
        action: &'static str,
        chemin: PathBuf,
        #[source]
        source: std::io::Error,
    },

    /// Une erreur du socle (copie de sauvegarde, écriture dans le dossier de données).
    #[error(transparent)]
    Socle(#[from] aria_coeur::Erreur),

    /// Un document plus gros que ce que l'éditeur ouvre.
    #[error("{chemin} fait {taille} octets : l'éditeur n'ouvre pas les fichiers de plus de {max} octets")]
    DocumentTropGros { chemin: PathBuf, taille: u64, max: u64 },

    /// Un document qui n'est pas du texte UTF-8 : rien n'est converti en silence.
    #[error("{0} n'est pas un texte UTF-8 : l'éditeur ne l'ouvre pas, pour ne rien abîmer")]
    DocumentPasUtf8(PathBuf),

    /// Un texte trop gros pour être gardé en brouillon : le brouillon précédent reste en place.
    #[error("le texte fait {taille} octets : au-delà de {max} octets, il n'est pas gardé en brouillon")]
    BrouillonTropGros { taille: u64, max: u64 },

    /// Trop de brouillons déjà gardés : un onglet de plus n'aurait pas le sien.
    #[error("{max} brouillons sont déjà gardés : ferme des onglets avant d'en ouvrir d'autres")]
    TropDeBrouillons { max: usize },

    /// Un chemin demandé qui n'est pas dans le dossier que l'utilisateur a ouvert.
    #[error("{0} n'est pas dans le dossier ouvert")]
    HorsDuDossier(PathBuf),

    /// Un lien (symbolique ou jonction) rencontré sur le chemin : l'arborescence ne les suit pas.
    #[error("{0} est un lien : l'arborescence ne suit pas les liens")]
    LienRefuse(PathBuf),

    /// L'adresse d'un lien de document qui n'est pas un chemin relatif acceptable.
    #[error("« {0} » n'est pas un lien vers un document voisin : seuls les chemins relatifs sont suivis")]
    LienIllisible(String),

    /// Un export qui ne s'écrirait pas dans un fichier HTML : jamais par-dessus un document.
    #[error("{0} n'est pas un fichier .html ou .htm : l'export ne s'écrit que dans une page HTML")]
    ExportPasHtml(PathBuf),

    /// Une page exportée plus grosse que ce que l'appli écrit.
    #[error("la page exportée fait {taille} octets : l'appli n'écrit pas plus de {max} octets")]
    ExportTropGros { taille: u64, max: u64 },

    /// Un lien de document qui ne mène pas à un fichier Markdown.
    #[error("{0} n'est pas un document Markdown (.md ou .markdown)")]
    PasMarkdown(PathBuf),
}

impl Erreur {
    /// Raccourci pour une erreur de fichier.
    pub fn fichier(action: &'static str, chemin: impl Into<PathBuf>, source: std::io::Error) -> Self {
        Self::Fichier {
            action,
            chemin: chemin.into(),
            source,
        }
    }
}
