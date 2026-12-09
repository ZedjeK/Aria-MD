import { describe, expect, it } from 'vitest';
import type { ContenuDossier, Entree } from './api';
import { aplatir, memeChemin } from './arbre';

const dossier = (nom: string, parent: string): Entree => ({ nom, chemin: `${parent}\\${nom}`, genre: 'dossier' });
const fichier = (nom: string, parent: string): Entree => ({ nom, chemin: `${parent}\\${nom}`, genre: 'fichier' });
const contenu = (entrees: Entree[], tronque = false): ContenuDossier => ({ entrees, tronque });

const RACINE = 'C:\\docs';

describe('aplatir', () => {
  it('ne montre rien tant que le contenu de la racine n’est pas là', () => {
    expect(aplatir(RACINE, new Map(), new Set())).toEqual([]);
  });

  it('montre le premier niveau, dossiers repliés', () => {
    const notes = dossier('notes', RACINE);
    const lisez = fichier('lisez-moi.md', RACINE);
    const enfants = new Map([[RACINE, contenu([notes, lisez])]]);
    expect(aplatir(RACINE, enfants, new Set())).toEqual([
      { type: 'entree', entree: notes, profondeur: 0, ouvert: false },
      { type: 'entree', entree: lisez, profondeur: 0, ouvert: false },
    ]);
  });

  it('place le contenu d’un dossier déplié juste dessous, un niveau plus loin', () => {
    const notes = dossier('notes', RACINE);
    const lisez = fichier('lisez-moi.md', RACINE);
    const idees = fichier('idees.md', notes.chemin);
    const enfants = new Map([
      [RACINE, contenu([notes, lisez])],
      [notes.chemin, contenu([idees])],
    ]);
    expect(aplatir(RACINE, enfants, new Set([notes.chemin]))).toEqual([
      { type: 'entree', entree: notes, profondeur: 0, ouvert: true },
      { type: 'entree', entree: idees, profondeur: 1, ouvert: false },
      { type: 'entree', entree: lisez, profondeur: 0, ouvert: false },
    ]);
  });

  it('descend sur plusieurs niveaux', () => {
    const a = dossier('a', RACINE);
    const b = dossier('b', a.chemin);
    const c = fichier('c.md', b.chemin);
    const enfants = new Map([
      [RACINE, contenu([a])],
      [a.chemin, contenu([b])],
      [b.chemin, contenu([c])],
    ]);
    const lignes = aplatir(RACINE, enfants, new Set([a.chemin, b.chemin]));
    expect(lignes.map((l) => (l.type === 'entree' ? [l.entree.nom, l.profondeur] : null))).toEqual([
      ['a', 0],
      ['b', 1],
      ['c.md', 2],
    ]);
  });

  it('ne montre rien sous un dossier déplié dont la lecture n’est pas finie', () => {
    const notes = dossier('notes', RACINE);
    const enfants = new Map([[RACINE, contenu([notes])]]);
    expect(aplatir(RACINE, enfants, new Set([notes.chemin]))).toEqual([
      { type: 'entree', entree: notes, profondeur: 0, ouvert: true },
    ]);
  });

  it('un document n’est jamais « déplié », même si son chemin figure dans la liste', () => {
    const lisez = fichier('lisez-moi.md', RACINE);
    const enfants = new Map([[RACINE, contenu([lisez])]]);
    expect(aplatir(RACINE, enfants, new Set([lisez.chemin]))[0]).toMatchObject({ ouvert: false });
  });

  it('ajoute une mention à la fin d’une liste tronquée, au niveau de cette liste', () => {
    const notes = dossier('notes', RACINE);
    const idees = fichier('idees.md', notes.chemin);
    const enfants = new Map([
      [RACINE, contenu([notes])],
      [notes.chemin, contenu([idees], true)],
    ]);
    const lignes = aplatir(RACINE, enfants, new Set([notes.chemin]));
    expect(lignes.at(-1)).toEqual({ type: 'suite', chemin: notes.chemin, profondeur: 1 });
  });
});

describe('memeChemin', () => {
  it('ignore la casse et le sens des barres, comme Windows', () => {
    expect(memeChemin('C:\\Docs\\Notes.md', 'c:/docs/notes.md')).toBe(true);
  });

  it('distingue deux fichiers différents', () => {
    expect(memeChemin('C:\\docs\\a.md', 'C:\\docs\\b.md')).toBe(false);
  });

  it('refuse de comparer un document sans fichier', () => {
    expect(memeChemin(null, 'C:\\docs\\a.md')).toBe(false);
    expect(memeChemin('C:\\docs\\a.md', null)).toBe(false);
    expect(memeChemin(null, null)).toBe(false);
  });
});
