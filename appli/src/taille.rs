//! La taille minimale de la fenêtre principale, selon les panneaux affichés. En dessous, l'éditeur ne se lit plus :
//! plutôt que de l'écraser, la fenêtre ne descend pas plus bas. Elle ne demande jamais plus que l'écran : là, la page
//! défile. Ne règle rien pour la fenêtre d'aperçu, qui a ses propres limites (apercu.rs).
//!
//! Les tailles sont en pixels logiques, relevées sur l'exe avec un document ouvert en vue Double.

use tauri::{LogicalSize, PhysicalPosition, PhysicalSize, WebviewWindow};

/// Barre d'outils affichée : elle commande à elle seule la taille. Replier le Plan ne la rend pas plus exigeante.
const AVEC_OUTILS: (f64, f64) = (1100.0, 750.0);
/// Barre d'outils repliée, Plan affiché.
const PLAN_SEUL: (f64, f64) = (900.0, 630.0);
/// Les deux repliés. Pas plus bas : c'est la plus petite fenêtre du contrat, où le Journal et les Paramètres tiennent
/// encore ; l'éditeur, lui, tiendrait plus petit.
const TOUT_REPLIE: (f64, f64) = (900.0, 600.0);

/// La plus petite taille où tout tient sans défiler, en largeur puis en hauteur.
const fn minimum(plan: bool, outils: bool) -> (f64, f64) {
    match (outils, plan) {
        (true, _) => AVEC_OUTILS,
        (false, true) => PLAN_SEUL,
        (false, false) => TOUT_REPLIE,
    }
}

/// Une taille qui ne dépasse pas la place libre de l'écran.
fn borner((largeur, hauteur): (f64, f64), (libre_l, libre_h): (f64, f64)) -> (f64, f64) {
    (largeur.min(libre_l), hauteur.min(libre_h))
}

/// La bordure invisible que Windows ajoute autour de ce que la fenêtre montre, en largeur puis en hauteur : elle compte
/// dans la place prise à l'écran.
fn bordure(dehors: PhysicalSize<u32>, dedans: PhysicalSize<u32>) -> PhysicalSize<u32> {
    PhysicalSize::new(
        dehors.width.saturating_sub(dedans.width),
        dehors.height.saturating_sub(dedans.height),
    )
}

/// Le début d'un côté de la fenêtre, ramené pour qu'elle tienne entre `debut` et `fin` ; trop grande, elle part du
/// début.
fn ramener(position: f64, longueur: f64, debut: f64, fin: f64) -> f64 {
    position.min(fin - longueur).max(debut)
}

/// Règle la taille minimale de la fenêtre principale ; une fenêtre plus petite s'agrandit, sans sortir de l'écran.
///
/// # Errors
/// Texte à montrer tel quel : Windows refuse de lire ou de régler la fenêtre.
#[tauri::command]
pub fn regler_taille_minimale(fenetre: WebviewWindow, plan: bool, outils: bool) -> Result<(), String> {
    regler(&fenetre, plan, outils)
        .map_err(|e| format!("La taille de la fenêtre n'a pas pu être réglée : {e}"))
}

fn regler(fenetre: &WebviewWindow, plan: bool, outils: bool) -> tauri::Result<()> {
    let echelle = fenetre.scale_factor()?;
    let zone = fenetre.current_monitor()?.map(|ecran| *ecran.work_area());
    // Agrandie ou réduite dans la barre des tâches : sa taille n'est pas à toucher, et sa bordure ne dit rien.
    let figee = fenetre.is_maximized()? || fenetre.is_minimized()?;
    // Relevée avant d'agrandir : la nouvelle taille ne se relit pas tout de suite.
    let cadre = if figee {
        PhysicalSize::new(0, 0)
    } else {
        bordure(fenetre.outer_size()?, fenetre.inner_size()?)
    };
    let mut voulu = minimum(plan, outils);
    if let Some(zone) = zone {
        let libre = PhysicalSize::new(
            zone.size.width.saturating_sub(cadre.width),
            zone.size.height.saturating_sub(cadre.height),
        )
        .to_logical::<f64>(echelle);
        voulu = borner(voulu, (libre.width, libre.height));
    }
    fenetre.set_min_size(Some(LogicalSize::new(voulu.0, voulu.1)))?;

    if figee {
        return Ok(());
    }
    let taille = fenetre.inner_size()?.to_logical::<f64>(echelle);
    // Un demi-pixel de marge : les conversions d'échelle arrondissent.
    if taille.width + 0.5 >= voulu.0 && taille.height + 0.5 >= voulu.1 {
        return Ok(());
    }
    let nouvelle = LogicalSize::new(taille.width.max(voulu.0), taille.height.max(voulu.1));
    fenetre.set_size(nouvelle)?;

    // Agrandie vers la droite et le bas, elle pourrait sortir de l'écran : on la ramène.
    if let Some(zone) = zone {
        let position = fenetre.outer_position()?;
        let dehors = nouvelle.to_physical::<f64>(echelle);
        let x = ramener(
            f64::from(position.x),
            dehors.width + f64::from(cadre.width),
            f64::from(zone.position.x),
            f64::from(zone.position.x) + f64::from(zone.size.width),
        );
        let y = ramener(
            f64::from(position.y),
            dehors.height + f64::from(cadre.height),
            f64::from(zone.position.y),
            f64::from(zone.position.y) + f64::from(zone.size.height),
        );
        fenetre.set_position(PhysicalPosition::new(x, y))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chaque_etat_a_sa_taille() {
        assert_eq!(minimum(true, true), (1100.0, 750.0));
        assert_eq!(minimum(false, true), (1100.0, 750.0));
        assert_eq!(minimum(true, false), (900.0, 630.0));
        assert_eq!(minimum(false, false), (900.0, 600.0));
    }

    #[test]
    fn replier_un_panneau_ne_demande_jamais_une_fenetre_plus_grande() {
        for (plan, outils) in [(true, true), (true, false), (false, true)] {
            let avant = minimum(plan, outils);
            for apres in [minimum(false, outils), minimum(plan, false)] {
                assert!(apres.0 <= avant.0 && apres.1 <= avant.1, "{apres:?} > {avant:?}");
            }
        }
    }

    #[test]
    fn la_taille_minimale_ne_depasse_pas_l_ecran() {
        assert_eq!(borner((1100.0, 750.0), (1280.0, 672.0)), (1100.0, 672.0));
        assert_eq!(borner((800.0, 560.0), (1920.0, 1032.0)), (800.0, 560.0));
    }

    #[test]
    fn la_bordure_invisible_compte_dans_ce_qui_depasse() {
        // Relevé à 125 % sur un écran de 3440 de large : 1375 montrés, 1393 pris à l'écran.
        let cadre = bordure(PhysicalSize::new(1143, 760), PhysicalSize::new(1125, 750));
        assert_eq!(cadre, PhysicalSize::new(18, 10));
        let pris = 1375.0 + f64::from(cadre.width);
        assert_eq!(ramener(2315.0, pris, 0.0, 3440.0), 3440.0 - pris);
    }

    #[test]
    fn une_fenetre_agrandie_au_bord_est_ramenee_dans_l_ecran() {
        assert_eq!(ramener(1500.0, 800.0, 0.0, 1920.0), 1120.0);
        assert_eq!(ramener(100.0, 800.0, 0.0, 1920.0), 100.0);
        // Un écran à gauche du principal a des positions négatives.
        assert_eq!(ramener(-2000.0, 800.0, -1920.0, 0.0), -1920.0);
        // Plus grande que l'écran : le coin reste visible.
        assert_eq!(ramener(300.0, 2000.0, 0.0, 1920.0), 0.0);
    }
}
