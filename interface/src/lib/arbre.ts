// L'arborescence d'un dossier : la liste à plat des lignes que le panneau montre, calculée sans toucher à Rust.
import type { ContenuDossier, Entree } from './api';

/** Une ligne de l'arborescence : un élément à montrer, ou la mention que le dossier en contient plus. */
export type Ligne =
  | {
      type: 'entree';
      entree: Entree;
      /** 0 pour le premier niveau. */
      profondeur: number;
      /** Un dossier déplié (jamais vrai pour un document). */
      ouvert: boolean;
    }
  | {
      type: 'suite';
      /** Le dossier dont la liste est tronquée : sert de clé. */
      chemin: string;
      profondeur: number;
    };

/**
 * Les lignes de ce dossier et, dessous, celles de ses sous-dossiers dépliés dont le contenu est connu.
 * Un dossier déplié dont le contenu n'est pas encore là (lecture en cours) ne montre rien en dessous.
 */
export function aplatir(
  chemin: string,
  enfants: ReadonlyMap<string, ContenuDossier>,
  ouverts: ReadonlySet<string>,
  profondeur = 0,
): Ligne[] {
  const contenu = enfants.get(chemin);
  if (contenu === undefined) return [];
  const lignes: Ligne[] = [];
  for (const entree of contenu.entrees) {
    const ouvert = entree.genre === 'dossier' && ouverts.has(entree.chemin);
    lignes.push({ type: 'entree', entree, profondeur, ouvert });
    if (ouvert) lignes.push(...aplatir(entree.chemin, enfants, ouverts, profondeur + 1));
  }
  if (contenu.tronque) lignes.push({ type: 'suite', chemin, profondeur });
  return lignes;
}

/** Deux chemins désignent-ils le même fichier ? Windows ignore la casse et accepte `/` comme `\`. */
export function memeChemin(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return false;
  const normaliser = (chemin: string) => chemin.replaceAll('/', '\\').toLowerCase();
  return normaliser(a) === normaliser(b);
}
