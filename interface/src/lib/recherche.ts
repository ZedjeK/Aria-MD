// Chercher et remplacer dans le texte du document : des fonctions pures, sans DOM, qui se testent sans écran.
//
// La recherche est littérale : ce que tu tapes se cherche tel quel (un point, une étoile ou une parenthèse ne sont pas des
// motifs). Seules deux options existent : respecter la casse, et ne trouver que des mots entiers. Un remplacement ne
// réécrit pas le texte : il dit quelle partie remplacer et par quoi (une « édition », comme formatage.ts), et la page
// l'applique par le navigateur, ce qui garde Ctrl+Z.
import type { Edition } from './formatage';

/** Les deux options de la recherche. */
export interface OptionsRecherche {
  casse: boolean;
  motEntier: boolean;
}

/** Une partie du texte qui correspond : de `debut` (inclus) à `fin` (exclue). */
export interface Plage {
  debut: number;
  fin: number;
}

/** Ce que la recherche a trouvé. */
export interface Resultats {
  plages: Plage[];
  /** Il y en a plus que ce qui est gardé : le compte est une borne basse. */
  tronque: boolean;
}

/** Ce que la barre de recherche d'un onglet retient quand on change d'onglet. */
export interface EtatRecherche extends OptionsRecherche {
  ouverte: boolean;
  /** Le champ « Remplacer par » est montré. */
  remplacer: boolean;
  requete: string;
  remplacement: string;
}

/** Au plus ce nombre de résultats gardés : au-delà, la liste reste courte et le compte dit « plus de… ». */
export const MAX_RESULTATS = 5000;

/** « Tout remplacer » refuse au-delà de ce nombre de résultats : une requête d'une lettre dans un gros fichier en ferait des millions. */
export const MAX_REMPLACEMENTS = 100_000;

/** Une barre fermée et vide, avec les options d'usage (casse ignorée, pas de mot entier). */
export function rechercheVide(): EtatRecherche {
  return { ouverte: false, remplacer: false, requete: '', remplacement: '', casse: false, motEntier: false };
}

/** Les caractères qui font un mot : lettres, chiffres et soulignement, de toutes les langues. */
const CARACTERE_DE_MOT = '[\\p{L}\\p{N}_]';

/** Le texte tel quel, sans que ses caractères spéciaux soient pris pour un motif. */
function litteral(texte: string): string {
  return texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Tout ce qui correspond à la requête, dans l'ordre du texte, sans chevauchement. Une requête vide ne trouve rien.
 * `max` borne le nombre gardé (les remplacements en masse passent `Infinity` : il leur faut tout).
 */
export function trouverTout(
  texte: string,
  requete: string,
  options: OptionsRecherche,
  max: number = MAX_RESULTATS,
): Resultats {
  if (requete === '') return { plages: [], tronque: false };
  const motif = litteral(requete);
  const source = options.motEntier ? `(?<!${CARACTERE_DE_MOT})${motif}(?!${CARACTERE_DE_MOT})` : motif;
  const regex = new RegExp(source, options.casse ? 'gu' : 'giu');
  const plages: Plage[] = [];
  for (const trouve of texte.matchAll(regex)) {
    if (plages.length >= max) return { plages, tronque: true };
    plages.push({ debut: trouve.index, fin: trouve.index + trouve[0].length });
  }
  return { plages, tronque: false };
}

/** Un morceau du texte : ce qui correspond à la recherche (`index` du résultat), ou ce qui l'entoure (`index` -1). */
export interface Segment {
  texte: string;
  index: number;
}

/**
 * Le texte coupé en morceaux : les résultats et ce qu'il y a entre eux, dans l'ordre, sans rien perdre (les morceaux
 * mis bout à bout redonnent le texte). Sert à surligner les résultats derrière la zone de texte.
 */
export function decouper(texte: string, plages: readonly Plage[]): Segment[] {
  const segments: Segment[] = [];
  let curseur = 0;
  plages.forEach((plage, index) => {
    if (plage.debut > curseur) segments.push({ texte: texte.slice(curseur, plage.debut), index: -1 });
    segments.push({ texte: texte.slice(plage.debut, plage.fin), index });
    curseur = plage.fin;
  });
  if (curseur < texte.length) segments.push({ texte: texte.slice(curseur), index: -1 });
  return segments;
}

/** L'indice du premier résultat qui commence à `position` ou après ; le premier de tous si on a passé le dernier ; -1 s'il n'y en a pas. */
export function indexSuivant(plages: readonly Plage[], position: number): number {
  if (plages.length === 0) return -1;
  const i = plages.findIndex((p) => p.debut >= position);
  return i === -1 ? 0 : i;
}

/** L'indice du dernier résultat qui finit à `position` ou avant ; le dernier de tous si on est avant le premier ; -1 s'il n'y en a pas. */
export function indexPrecedent(plages: readonly Plage[], position: number): number {
  if (plages.length === 0) return -1;
  for (let i = plages.length - 1; i >= 0; i--) {
    if ((plages[i]?.fin ?? Infinity) <= position) return i;
  }
  return plages.length - 1;
}

/** L'indice du résultat que cette sélection recouvre exactement, ou -1. */
export function indexSelectionne(plages: readonly Plage[], debut: number, fin: number): number {
  return plages.findIndex((p) => p.debut === debut && p.fin === fin);
}

/** Remplace un résultat ; le curseur se pose juste après. */
export function editionRemplacer(plage: Plage, par: string): Edition {
  const apres = plage.debut + par.length;
  return { de: plage.debut, a: plage.fin, par, debut: apres, fin: apres };
}

/**
 * Remplace tous les résultats d'un coup, en une seule édition (un seul Ctrl+Z les défait) ; `null` s'il n'y en a aucun.
 * `plages` doit être l'ensemble complet, dans l'ordre du texte.
 */
export function editionRemplacerTout(texte: string, plages: readonly Plage[], par: string): Edition | null {
  const premiere = plages[0];
  const derniere = plages.at(-1);
  if (premiere === undefined || derniere === undefined) return null;
  let nouveau = '';
  let curseur = premiere.debut;
  for (const plage of plages) {
    nouveau += texte.slice(curseur, plage.debut) + par;
    curseur = plage.fin;
  }
  const apres = premiere.debut + nouveau.length;
  return { de: premiere.debut, a: derniere.fin, par: nouveau, debut: apres, fin: apres };
}

/** Le compte, comme la barre le dit : « Aucun résultat », « 3 sur 12 », « 12 résultats », « Plus de 5 000 résultats ». */
export function libelleResultats(total: number, tronque: boolean, courant: number): string {
  if (total === 0) return 'Aucun résultat';
  const nombre = new Intl.NumberFormat('fr-FR').format(total);
  if (tronque) return `Plus de ${nombre} résultats`;
  if (courant >= 0) return `${courant + 1} sur ${nombre}`;
  return total === 1 ? '1 résultat' : `${nombre} résultats`;
}

/** Ce qu'il faut proposer comme requête à l'ouverture : la sélection, si c'est une ligne courte ; sinon rien. */
export function requeteDepuisSelection(selection: string): string {
  return selection !== '' && selection.length <= 200 && !/[\r\n]/.test(selection) ? selection : '';
}
