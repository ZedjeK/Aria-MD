// Prépare la compilation Tauri : icône et version dans l'exe, et une autorisation par commande. Une commande absente
// de ces listes n'est pas appelable depuis l'interface, même si le code Rust l'expose.
//
// Les commandes du socle viennent du socle lui-même (DEP_ARIA_COEUR_COMMANDES, publiée par son build.rs) : l'appli
// ne liste que les siennes.

/// Les commandes de l'appli (main.rs, `generate_handler!`).
const COMMANDES_APPLI: &[&str] = &[
    "ouvrir_document",
    "enregistrer_document",
    "enregistrer_document_sous",
    "fermer_onglet",
    "signaler_modification",
    "enregistrer_brouillon",
    "lire_brouillons",
    "effacer_brouillon",
    "lire_fichiers_recents",
    "ouvrir_recent",
    "vider_fichiers_recents",
    "ouvrir_dossier",
    "lister_dossier",
    "ouvrir_dans_dossier",
    "fermer_dossier",
    "resoudre_lien",
    "ouvrir_lien",
    "exporter_html",
    "lire_dossiers",
    "ouvrir_dossier_retenu",
    "detacher_apercu",
    "rattacher_apercu",
    "envoyer_apercu",
    "defiler_apercu",
    "aller_dans_apercu",
    "lire_apercu",
    "suivre_lien_apercu",
    "regler_taille_minimale",
];

fn main() {
    let socle = std::env::var("DEP_ARIA_COEUR_COMMANDES").unwrap_or_default();
    let mut commandes: Vec<&'static str> = socle
        .split(',')
        .filter(|c| !c.is_empty())
        .map(|c| &*c.to_owned().leak())
        .collect();
    if commandes.is_empty() {
        // Un script de build signale son échec en s'arrêtant : cargo affiche le message.
        panic!("le socle (aria-coeur) n'a pas publié ses commandes");
    }
    // Un nom déjà pris par le socle masquerait la commande de l'appli sans rien dire à la compilation : l'interface
    // recevrait la réponse du socle.
    let pris: Vec<&str> = COMMANDES_APPLI
        .iter()
        .copied()
        .filter(|c| commandes.contains(c))
        .collect();
    if !pris.is_empty() {
        panic!(
            "commandes de l'appli au nom déjà pris par le socle, à renommer : {}",
            pris.join(", ")
        );
    }
    commandes.extend_from_slice(COMMANDES_APPLI);
    let commandes = tauri_build::AppManifest::new().commands(commandes.leak());
    let attributs = tauri_build::Attributes::new().app_manifest(commandes);
    if let Err(erreur) = tauri_build::try_build(attributs) {
        panic!("préparation de Tauri impossible : {erreur:#}");
    }
}
