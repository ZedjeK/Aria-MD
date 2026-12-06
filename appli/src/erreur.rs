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
