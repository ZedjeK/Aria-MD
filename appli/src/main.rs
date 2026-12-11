//! Aria MD : l'exe Windows. Le socle (crate aria-coeur) prépare le dossier de données, propose l'installation, ouvre la
//! fenêtre Tauri et tient le contrat des applis Aria ; l'appli lui donne son identité et son métier, l'éditeur.

// Pas de console derrière la fenêtre, sauf en débogage.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod apercu;
mod arbre;
mod brouillon;
mod commandes;
mod documents;
mod erreur;
mod export;
mod liens;
mod recents;
mod taille;

use aria_coeur::fenetre::{self, Appli};
use aria_coeur::fichiers::TypeFichier;
use aria_coeur::identite::Identite;

/// La promesse de l'appli, en une phrase.
#[rustfmt::skip]
const PROMESSE: &str = "Éditeur et lecteur Markdown simple : code et aperçu, plan cliquable, raccourcis de mise en forme, 100 % local";

/// Ce que l'appli dit d'elle-même.
const IDENTITE: Identite = Identite {
    nom: "MD",
    promesse: PROMESSE,
    // La version de `[workspace.package]` dans Cargo.toml : celle de l'appli, pas celle du socle.
    version: env!("CARGO_PKG_VERSION"),
    en_fond: false,
};

/// Les types que les Paramètres proposent d'associer à l'appli, case décochée d'office.
const TYPES: &[TypeFichier] = &[TypeFichier {
    extension: "md",
    description: "Document Markdown",
}];

fn main() {
    fenetre::lancer(
        IDENTITE,
        Appli::new(
            tauri::generate_context!(),
            tauri::generate_handler![
                commandes::ouvrir_document,
                commandes::enregistrer_document,
                commandes::enregistrer_document_sous,
                commandes::fermer_onglet,
                commandes::signaler_modification,
                commandes::enregistrer_brouillon,
                commandes::lire_brouillons,
                commandes::effacer_brouillon,
                commandes::lire_fichiers_recents,
                commandes::ouvrir_recent,
                commandes::vider_fichiers_recents,
                commandes::ouvrir_dossier,
                commandes::lister_dossier,
                commandes::ouvrir_dans_dossier,
                commandes::fermer_dossier,
                commandes::resoudre_lien,
                commandes::ouvrir_lien,
                commandes::exporter_html,
                commandes::lire_dossiers,
                commandes::ouvrir_dossier_retenu,
                apercu::detacher_apercu,
                apercu::rattacher_apercu,
                apercu::envoyer_apercu,
                apercu::defiler_apercu,
                apercu::aller_dans_apercu,
                apercu::lire_apercu,
                apercu::suivre_lien_apercu,
                taille::regler_taille_minimale,
            ],
        )
        .types_de_fichiers(TYPES)
        .preparer(|constructeur| {
            constructeur
                .manage(commandes::Courant::default())
                .manage(apercu::Detache::default())
                .on_window_event(commandes::a_la_fermeture)
                .on_window_event(apercu::a_l_evenement)
        })
        .empecher_mise_a_jour(commandes::empecher_la_mise_a_jour),
    );
}
