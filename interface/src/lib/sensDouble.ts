// Le sens de la vue Double : le code et l'aperçu côte à côte, ou l'un sous l'autre. Sans choix de l'utilisateur, le sens suit
// la largeur de la zone ; un choix le fixe. Rien de visuel ici, pour que cela se teste sans fenêtre.

/** Les deux sens de la vue Double. */
export type SensDouble = 'cote' | 'dessous';

/** Largeur de la zone des vues, en pixels, à partir de laquelle le code et l'aperçu tiennent côte à côte d'office. */
export const LARGEUR_COTE_A_COTE = 900;

/** Le sens à montrer : celui que l'utilisateur a choisi, sinon celui que la largeur de la zone permet. */
export function sensMontre(choisi: SensDouble | null, largeurZone: number): SensDouble {
  if (choisi !== null) return choisi;
  return largeurZone >= LARGEUR_COTE_A_COTE ? 'cote' : 'dessous';
}

/** Le sens que le bouton donne : l'autre que celui qu'on voit. */
export function sensOppose(montre: SensDouble): SensDouble {
  return montre === 'cote' ? 'dessous' : 'cote';
}

/** Lit un sens gardé dans les réglages : `null` (le sens suit la largeur) pour tout ce qui n'est pas l'un des deux. */
export function sensGarde(valeur: unknown): SensDouble | null {
  return valeur === 'cote' || valeur === 'dessous' ? valeur : null;
}
