// Ce que l'éditeur montre autour du texte : le Plan et la barre des raccourcis de mise en forme. Les deux se replient
// depuis le menu latéral (l'option vit dans l'appli, la page ne fait que lire). L'état est ici, et non dans la page,
// pour que le menu et l'éditeur parlent de la même chose (le menu replie, la page règle la largeur du Plan). Le choix est gardé d'un lancement à l'autre sous la clé
// `appli.affichage` de reglages.json.

import { LARGEUR_PLAN_MAX, LARGEUR_PLAN_MIN } from './largeurPlan';
import { sensGarde, type SensDouble } from './sensDouble';

/** Les trois vues du texte. */
export type NomVue = 'code' | 'apercu' | 'double';

/** La vue gardée dans les réglages : `null` pour tout ce qui n'est pas l'une des trois. */
export function vueGardee(valeur: unknown): NomVue | null {
  return valeur === 'code' || valeur === 'apercu' || valeur === 'double' ? valeur : null;
}

/** Ce qui s'écrit dans les réglages. */
export interface ChoixAffichage {
  plan: boolean;
  raccourcis: boolean;
  /** La largeur du Plan réglée à la main, en pixels ; null tant qu'elle garde sa largeur d'origine. */
  largeurPlan: number | null;
  /** La vue dans laquelle s'ouvre un onglet : la dernière choisie. */
  vue: NomVue;
  /** Le sens de la vue Double choisi avec le bouton ; null tant que le sens suit la largeur de la fenêtre. */
  sensDouble: SensDouble | null;
}

export class Affichage {
  /** Le Plan, à droite du texte. */
  plan = $state(true);
  /** La barre d'outils (les raccourcis de mise en forme), au-dessus du texte. */
  raccourcis = $state(true);
  /** La largeur du Plan réglée à la main, en pixels ; null : sa largeur d'origine, qui suit celle de la fenêtre. */
  largeurPlan = $state<number | null>(null);
  /** La vue d'un onglet qui s'ouvre : la dernière que l'utilisateur a choisie (chaque onglet garde ensuite la sienne). */
  vue = $state<NomVue>('double');
  /** Le sens de la vue Double ; null : il suit la largeur de la zone. */
  sensDouble = $state<SensDouble | null>(null);

  basculerPlan(): void {
    this.plan = !this.plan;
  }

  basculerRaccourcis(): void {
    this.raccourcis = !this.raccourcis;
  }

  /** Ce qu'il faut garder dans les réglages. */
  instantane(): ChoixAffichage {
    return {
      plan: this.plan,
      raccourcis: this.raccourcis,
      largeurPlan: this.largeurPlan,
      vue: this.vue,
      sensDouble: this.sensDouble,
    };
  }

  /** Règle la largeur du Plan ; null lui rend sa largeur d'origine. */
  fixerLargeurPlan(largeur: number | null): void {
    this.largeurPlan = largeur === null ? null : Math.round(Math.min(Math.max(largeur, LARGEUR_PLAN_MIN), LARGEUR_PLAN_MAX));
  }

  /**
   * Reprend le choix gardé (`reglages.appli`). Une valeur absente ou qui n'est pas un oui/non est ignorée : le
   * fichier peut avoir été modifié à la main, l'affichage garde alors son départ.
   */
  charger(appli: Record<string, unknown>): void {
    const garde = appli['affichage'];
    if (typeof garde !== 'object' || garde === null) return;
    const plan = 'plan' in garde ? garde.plan : undefined;
    const raccourcis = 'raccourcis' in garde ? garde.raccourcis : undefined;
    if (typeof plan === 'boolean') this.plan = plan;
    if (typeof raccourcis === 'boolean') this.raccourcis = raccourcis;
    const largeur = 'largeurPlan' in garde ? garde.largeurPlan : undefined;
    if (typeof largeur === 'number' && Number.isFinite(largeur)) this.fixerLargeurPlan(largeur);
    this.vue = vueGardee('vue' in garde ? garde.vue : undefined) ?? this.vue;
    this.sensDouble = sensGarde('sensDouble' in garde ? garde.sensDouble : undefined);
  }
}
