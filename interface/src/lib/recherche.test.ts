import { describe, expect, it } from 'vitest';
import { appliquerEdition } from './formatage';
import {
  MAX_REMPLACEMENTS,
  MAX_RESULTATS,
  decouper,
  editionRemplacer,
  editionRemplacerTout,
  indexPrecedent,
  indexSelectionne,
  indexSuivant,
  libelleResultats,
  requeteDepuisSelection,
  rechercheVide,
  trouverTout,
  type OptionsRecherche,
} from './recherche';

const SANS: OptionsRecherche = { casse: false, motEntier: false };
const CASSE: OptionsRecherche = { casse: true, motEntier: false };
const MOT: OptionsRecherche = { casse: false, motEntier: true };

describe('trouverTout', () => {
  it('ne trouve rien pour une requête vide', () => {
    expect(trouverTout('un deux', '', SANS)).toEqual({ plages: [], tronque: false });
  });

  it('trouve chaque occurrence, dans l’ordre du texte', () => {
    expect(trouverTout('un deux trois deux', 'deux', SANS).plages).toEqual([
      { debut: 3, fin: 7 },
      { debut: 14, fin: 18 },
    ]);
  });

  it('ignore la casse par défaut et la respecte sur demande', () => {
    expect(trouverTout('Deux deux DEUX', 'deux', SANS).plages).toHaveLength(3);
    expect(trouverTout('Deux deux DEUX', 'deux', CASSE).plages).toEqual([{ debut: 5, fin: 9 }]);
  });

  it('prend la requête au pied de la lettre : un point ou une parenthèse ne sont pas des motifs', () => {
    expect(trouverTout('a.b axb (c) cc', 'a.b', SANS).plages).toEqual([{ debut: 0, fin: 3 }]);
    expect(trouverTout('a.b axb (c) cc', '(c)', SANS).plages).toEqual([{ debut: 8, fin: 11 }]);
    expect(trouverTout('un [lien](x) ici', '[lien](x)', SANS).plages).toHaveLength(1);
    expect(trouverTout('prix : 5$ ou 6$', '$', SANS).plages).toHaveLength(2);
  });

  it('ne se laisse pas piéger par un motif qui ferait exploser une expression régulière', () => {
    const texte = `${'a'.repeat(50_000)}!`;
    const debut = performance.now();
    expect(trouverTout(texte, '(a+)+$', SANS).plages).toEqual([]);
    expect(performance.now() - debut).toBeLessThan(1000);
  });

  it('ne chevauche pas : « aa » dans « aaaa » donne deux résultats', () => {
    expect(trouverTout('aaaa', 'aa', SANS).plages).toEqual([
      { debut: 0, fin: 2 },
      { debut: 2, fin: 4 },
    ]);
  });

  it('en mot entier, ne trouve pas un mot dans un autre', () => {
    const texte = 'le chat, un chaton, chat-noir, chat_noir, achat';
    // « chat » seul, et dans « chat-noir » (le tiret coupe les mots) ; pas dans chaton, chat_noir ni achat.
    expect(trouverTout(texte, 'chat', MOT).plages).toEqual([
      { debut: 3, fin: 7 },
      { debut: 20, fin: 24 },
    ]);
  });

  it('en mot entier, traite les lettres accentuées et les chiffres comme des lettres', () => {
    expect(trouverTout('été étés étété 12 123', 'été', MOT).plages).toEqual([{ debut: 0, fin: 3 }]);
    expect(trouverTout('12 123', '12', MOT).plages).toEqual([{ debut: 0, fin: 2 }]);
  });

  it('en mot entier, une requête qui commence par un signe se trouve aussi', () => {
    expect(trouverTout('un #titre et ##autre', '#titre', MOT).plages).toEqual([{ debut: 3, fin: 9 }]);
  });

  it('garde les positions justes avec des caractères hors du plan de base', () => {
    const texte = '😀 deux 😀 deux';
    const plages = trouverTout(texte, 'deux', SANS).plages;
    expect(plages.map((p) => texte.slice(p.debut, p.fin))).toEqual(['deux', 'deux']);
  });

  it('cherche aussi sur plusieurs lignes, ligne par ligne', () => {
    expect(trouverTout('a\nb\na', 'a', SANS).plages).toEqual([
      { debut: 0, fin: 1 },
      { debut: 4, fin: 5 },
    ]);
  });

  it('borne le nombre de résultats gardés et le dit', () => {
    const resultats = trouverTout('a'.repeat(MAX_RESULTATS + 10), 'a', SANS);
    expect(resultats.plages).toHaveLength(MAX_RESULTATS);
    expect(resultats.tronque).toBe(true);
  });

  it('la borne de « Tout remplacer » reste raisonnable et dit quand elle est dépassée', () => {
    expect(MAX_REMPLACEMENTS).toBeLessThanOrEqual(100_000);
    const resultats = trouverTout('a'.repeat(MAX_REMPLACEMENTS + 1), 'a', SANS, MAX_REMPLACEMENTS);
    expect(resultats.plages).toHaveLength(MAX_REMPLACEMENTS);
    expect(resultats.tronque).toBe(true);
  });

  it('sans borne, trouve tout', () => {
    const resultats = trouverTout('a'.repeat(MAX_RESULTATS + 10), 'a', SANS, Infinity);
    expect(resultats.plages).toHaveLength(MAX_RESULTATS + 10);
    expect(resultats.tronque).toBe(false);
  });
});

describe('decouper', () => {
  it('rend le texte entier quand il n’y a aucun résultat', () => {
    expect(decouper('un deux', [])).toEqual([{ texte: 'un deux', index: -1 }]);
  });

  it('ne rend rien pour un texte vide', () => {
    expect(decouper('', [])).toEqual([]);
  });

  it('alterne ce qui entoure et ce qui correspond, en numérotant les résultats', () => {
    const texte = 'un deux trois deux fin';
    const plages = trouverTout(texte, 'deux', SANS).plages;
    expect(decouper(texte, plages)).toEqual([
      { texte: 'un ', index: -1 },
      { texte: 'deux', index: 0 },
      { texte: ' trois ', index: -1 },
      { texte: 'deux', index: 1 },
      { texte: ' fin', index: -1 },
    ]);
  });

  it('gère un résultat au tout début, collé à un autre, et au tout bout', () => {
    const texte = 'aabb';
    const plages = trouverTout(texte, 'aa', SANS).plages.concat(trouverTout(texte, 'bb', SANS).plages);
    expect(decouper(texte, plages).map((s) => s.index)).toEqual([0, 1]);
  });

  it('remis bout à bout, les morceaux redonnent le texte', () => {
    const texte = 'Le chat, le Chat\net achat !';
    const segments = decouper(texte, trouverTout(texte, 'chat', SANS).plages);
    expect(segments.map((s) => s.texte).join('')).toBe(texte);
  });
});

describe('aller de résultat en résultat', () => {
  const plages = [
    { debut: 3, fin: 7 },
    { debut: 14, fin: 18 },
    { debut: 30, fin: 34 },
  ];

  it('le suivant est le premier qui commence à la position ou après', () => {
    expect(indexSuivant(plages, 0)).toBe(0);
    expect(indexSuivant(plages, 3)).toBe(0);
    expect(indexSuivant(plages, 7)).toBe(1);
    expect(indexSuivant(plages, 15)).toBe(2);
  });

  it('après le dernier, le suivant revient au premier', () => {
    expect(indexSuivant(plages, 35)).toBe(0);
  });

  it('le précédent est le dernier qui finit à la position ou avant', () => {
    expect(indexPrecedent(plages, 40)).toBe(2);
    expect(indexPrecedent(plages, 30)).toBe(1);
    expect(indexPrecedent(plages, 18)).toBe(1);
    expect(indexPrecedent(plages, 7)).toBe(0);
  });

  it('avant le premier, le précédent passe au dernier', () => {
    expect(indexPrecedent(plages, 5)).toBe(2);
    expect(indexPrecedent(plages, 0)).toBe(2);
  });

  it('sans résultat, il n’y a ni suivant ni précédent', () => {
    expect(indexSuivant([], 0)).toBe(-1);
    expect(indexPrecedent([], 0)).toBe(-1);
  });

  it('reconnaît la sélection qui recouvre exactement un résultat', () => {
    expect(indexSelectionne(plages, 14, 18)).toBe(1);
    expect(indexSelectionne(plages, 14, 17)).toBe(-1);
    expect(indexSelectionne(plages, 15, 18)).toBe(-1);
  });
});

describe('remplacer', () => {
  it('remplace un résultat et pose le curseur juste après', () => {
    const texte = 'un deux trois';
    const edition = editionRemplacer({ debut: 3, fin: 7 }, 'quatre');
    expect(appliquerEdition(texte, edition)).toBe('un quatre trois');
    expect(edition).toMatchObject({ debut: 9, fin: 9 });
  });

  it('peut remplacer par rien', () => {
    expect(appliquerEdition('un deux trois', editionRemplacer({ debut: 3, fin: 8 }, ''))).toBe('un trois');
  });

  it('remplace tout en une seule édition', () => {
    const texte = 'deux et deux font deux';
    const plages = trouverTout(texte, 'deux', SANS, Infinity).plages;
    const edition = editionRemplacerTout(texte, plages, '2');
    expect(edition).not.toBeNull();
    if (edition === null) return;
    expect(appliquerEdition(texte, edition)).toBe('2 et 2 font 2');
    expect(edition.de).toBe(0);
    expect(edition.a).toBe(texte.length);
  });

  it('laisse intact ce qui est avant le premier et après le dernier résultat', () => {
    const texte = 'début deux milieu deux fin';
    const plages = trouverTout(texte, 'deux', SANS, Infinity).plages;
    const edition = editionRemplacerTout(texte, plages, 'X');
    expect(edition).toMatchObject({ de: 6, a: 22 });
    expect(edition && appliquerEdition(texte, edition)).toBe('début X milieu X fin');
  });

  it('prend le remplacement tel quel : « $& » et « $1 » ne sont pas des motifs', () => {
    const texte = 'un a deux a';
    const plages = trouverTout(texte, 'a', SANS, Infinity).plages;
    const edition = editionRemplacerTout(texte, plages, '$&-$1');
    expect(edition && appliquerEdition(texte, edition)).toBe('un $&-$1 deux $&-$1');
  });

  it('n’a rien à remplacer sans résultat', () => {
    expect(editionRemplacerTout('abc', [], 'x')).toBeNull();
  });

  it('un remplacement qui contient la requête ne boucle pas', () => {
    const texte = 'a a a';
    const plages = trouverTout(texte, 'a', SANS, Infinity).plages;
    const edition = editionRemplacerTout(texte, plages, 'aa');
    expect(edition && appliquerEdition(texte, edition)).toBe('aa aa aa');
  });
});

describe('textes de la barre', () => {
  it('dit le compte', () => {
    expect(libelleResultats(0, false, -1)).toBe('Aucun résultat');
    expect(libelleResultats(12, false, 2)).toBe('3 sur 12');
    expect(libelleResultats(12, false, -1)).toBe('12 résultats');
    expect(libelleResultats(1, false, -1)).toBe('1 résultat');
    expect(libelleResultats(5000, true, 10)).toMatch(/^Plus de 5\s000 résultats$/u);
  });

  it('propose la sélection comme requête seulement si c’est une ligne courte', () => {
    expect(requeteDepuisSelection('deux')).toBe('deux');
    expect(requeteDepuisSelection('')).toBe('');
    expect(requeteDepuisSelection('deux\ntrois')).toBe('');
    expect(requeteDepuisSelection('x'.repeat(201))).toBe('');
  });

  it('commence fermée, vide, sans option', () => {
    expect(rechercheVide()).toEqual({
      ouverte: false,
      remplacer: false,
      requete: '',
      remplacement: '',
      casse: false,
      motEntier: false,
    });
  });
});
