import { describe, expect, it } from 'vitest';
import { raccourciVersAction, type Action } from './formatage';
import { nomDuLangage } from './langages';
import { ACTIONS_AVEC_ICONE, GROUPES, LANGAGES_DE_BLOC, infobulle } from './outils';

const TOUTES_LES_ACTIONS: Action[] = [
  'titre0',
  'titre1',
  'titre2',
  'titre3',
  'titre4',
  'titre5',
  'titre6',
  'gras',
  'italique',
  'barre',
  'surligne',
  'souligne',
  'code',
  'citation',
  'puces',
  'numerotee',
  'taches',
  'blocCode',
  'separateur',
  'tableau',
  'lien',
  'image',
];

const outils = GROUPES.flatMap((groupe) => groupe.outils);

/** La frappe que décrit un raccourci écrit « Ctrl+Maj+X » ou « Ctrl+3 ». */
function frappeDe(raccourci: string): { key: string; code: string; ctrlKey: boolean; shiftKey: boolean; altKey: boolean } {
  const touches = raccourci.split('+');
  const derniere = touches[touches.length - 1] ?? '';
  const maj = touches.includes('Maj');
  const chiffre = /^\d$/.test(derniere);
  return {
    key: chiffre ? derniere : maj ? derniere : derniere.toLowerCase(),
    code: chiffre ? `Digit${derniere}` : `Key${derniere}`,
    ctrlKey: touches.includes('Ctrl'),
    shiftKey: maj,
    altKey: false,
  };
}

describe('barre d’outils', () => {
  it('proposent chaque action une fois, ni plus ni moins', () => {
    expect(outils.map((o) => o.action).sort()).toEqual([...TOUTES_LES_ACTIONS].sort());
  });

  it('ont des libellés et des raccourcis qui ne se répètent pas', () => {
    const libelles = outils.map((o) => o.libelle);
    expect(new Set(libelles).size).toBe(libelles.length);
    const raccourcis = outils.map((o) => o.raccourci).filter((r) => r !== '');
    expect(new Set(raccourcis).size).toBe(raccourcis.length);
  });

  it('annoncent des raccourcis que le clavier reconnaît, et pour la même action', () => {
    for (const outil of outils.filter((o) => o.raccourci !== '')) {
      expect(raccourciVersAction(frappeDe(outil.raccourci)), outil.raccourci).toBe(outil.action);
    }
  });

  it('proposent des langages de bloc connus de l’aperçu, sans doublon, « sans langage » en premier', () => {
    expect(LANGAGES_DE_BLOC[0]).toEqual({ libelle: 'Sans langage', langage: '' });
    const libelles = LANGAGES_DE_BLOC.map((l) => l.libelle);
    const noms = LANGAGES_DE_BLOC.map((l) => l.langage);
    expect(new Set(libelles).size).toBe(libelles.length);
    expect(new Set(noms).size).toBe(noms.length);
    for (const { langage } of LANGAGES_DE_BLOC.slice(1)) {
      // Écrit tel quel, l'aperçu ne doit pas retomber sur le nom brut : il connaît chacun de ces noms.
      expect(nomDuLangage(langage), langage).not.toBe(langage);
    }
  });

  it('écrivent l’infobulle avec le raccourci quand il y en a un', () => {
    expect(infobulle({ action: 'gras', libelle: 'Gras', symbole: 'G', description: 'Gras', raccourci: 'Ctrl+B' })).toBe(
      'Gras (Ctrl+B)',
    );
    expect(infobulle({ action: 'image', libelle: 'Image', symbole: '', description: 'Image', raccourci: '' })).toBe(
      'Image',
    );
  });

  it('se montrent chacun par un symbole écrit ou par un dessin, jamais les deux ni aucun', () => {
    for (const outil of outils) {
      const dessine = ACTIONS_AVEC_ICONE.has(outil.action);
      expect(outil.symbole === '', outil.action).toBe(dessine);
    }
    // Aucun dessin ne reste sans outil.
    for (const action of ACTIONS_AVEC_ICONE) {
      expect(
        outils.some((o) => o.action === action),
        action,
      ).toBe(true);
    }
  });

  it('rangent les outils en groupes aux titres distincts, la liste des langages dans celui des blocs', () => {
    const titres = GROUPES.map((g) => g.titre);
    expect(new Set(titres).size).toBe(titres.length);
    expect(GROUPES.filter((g) => g.avecLangages).map((g) => g.titre)).toEqual(['Blocs']);
    expect(GROUPES.find((g) => g.titre === 'Blocs')?.outils.map((o) => o.action)).toContain('blocCode');
  });
});
