// La largeur du Plan, réglée à la main par une poignée entre le texte et lui : les bornes, et le calcul depuis la
// position du pointeur. Rien de visuel ici, pour que cela se teste sans fenêtre.

/** Plus étroit, les titres ne se lisent plus. */
export const LARGEUR_PLAN_MIN = 200;
/** Plus large, le Plan devient une page à lui seul. */
export const LARGEUR_PLAN_MAX = 640;
/** La place que le texte garde toujours, quelle que soit la largeur du Plan. */
const PLACE_MIN_TEXTE = 320;
/** L'espace entre le texte et le Plan dans la page (le même que celui de la grille de l'éditeur). */
const ECART = 12;

/**
 * Ramène une largeur de Plan dans ses bornes, pour une zone de cette largeur (le texte et le Plan côte à côte). Si la
 * zone est trop étroite pour les deux, le Plan garde son minimum.
 */
export function borner(largeur: number, largeurZone: number): number {
  const maximum = Math.max(LARGEUR_PLAN_MIN, Math.min(LARGEUR_PLAN_MAX, largeurZone - PLACE_MIN_TEXTE - ECART));
  return Math.round(Math.min(Math.max(largeur, LARGEUR_PLAN_MIN), maximum));
}

/** La largeur du Plan quand le pointeur est à `x` : la poignée suit le pointeur, le Plan va jusqu'au bord droit de la zone. */
export function largeurDepuisPointeur(droiteZone: number, x: number, largeurZone: number): number {
  return borner(droiteZone - x, largeurZone);
}
