import { describe, expect, it, vi } from 'vitest';

// Le socle d'interface arrive avec ses composants Svelte, et api.ts parle à Tauri : ni l'un ni l'autre ne servent ici.
vi.mock('aria-interface', () => ({
  messageErreur: (e: unknown) => (e instanceof Error ? e.message : String(e)),
  octetsLisibles: (n: number) => `${n} o`,
  choisirEnregistrement: vi.fn(),
}));
vi.mock('./api', () => ({}));

import { MAX_ONGLETS, Onglets, fabriqueNumeros } from './onglets.svelte.js';
import { Session } from './session.svelte.js';

function nouveauxOnglets(): Onglets {
  return new Onglets((id) => new Session(id, vi.fn()), fabriqueNumeros(() => 1_000));
}

/** Un onglet qui a un fichier, comme après « Ouvrir ». */
function avecFichier(session: Session, chemin: string): void {
  session.chemin = chemin;
  session.contenu = 'texte';
  session.original = 'texte';
}

describe('numéros d’onglets', () => {
  it('croissent même si l’horloge ne bouge pas', () => {
    const suivant = fabriqueNumeros(() => 1_000);
    const [a, b, c] = [suivant(), suivant(), suivant()];
    expect(b).toBeGreaterThan(a);
    expect(c).toBeGreaterThan(b);
  });

  it('repartent de l’heure, pour ne jamais retomber sur le numéro d’un brouillon laissé par un lancement précédent', () => {
    const hier = fabriqueNumeros(() => 1_000)();
    const aujourdhui = fabriqueNumeros(() => 2_000)();
    expect(aujourdhui).toBeGreaterThan(hier);
  });

  it('restent des entiers que Rust et JavaScript lisent sans perte, jusqu’à l’an 2200', () => {
    const an2200 = Date.UTC(2200, 0, 1);
    const numero = fabriqueNumeros(() => an2200)();
    expect(Number.isSafeInteger(numero)).toBe(true);
    expect(numero).toBeGreaterThan(0);
  });
});

describe('Onglets', () => {
  it('démarre avec un seul onglet, vierge et actif', () => {
    const onglets = nouveauxOnglets();
    expect(onglets.liste).toHaveLength(1);
    expect(onglets.actif).toBe(onglets.liste[0]);
    expect(onglets.actif.vierge).toBe(true);
  });

  it('ajoute un onglet et l’active', () => {
    const onglets = nouveauxOnglets();
    const premier = onglets.actif;
    const second = onglets.ajouter();
    expect(second).not.toBeNull();
    expect(onglets.liste).toHaveLength(2);
    expect(onglets.actif).toBe(second);
    expect(second?.id).not.toBe(premier.id);
  });

  it('refuse un onglet de plus au-delà du maximum', () => {
    const onglets = nouveauxOnglets();
    for (let i = 1; i < MAX_ONGLETS; i++) expect(onglets.ajouter()).not.toBeNull();
    expect(onglets.liste).toHaveLength(MAX_ONGLETS);
    expect(onglets.ajouter()).toBeNull();
    expect(onglets.liste).toHaveLength(MAX_ONGLETS);
  });

  it('active l’onglet demandé, et ignore un numéro inconnu', () => {
    const onglets = nouveauxOnglets();
    const premier = onglets.actif;
    onglets.ajouter();
    onglets.activer(premier.id);
    expect(onglets.actif).toBe(premier);
    onglets.activer(-1);
    expect(onglets.actif).toBe(premier);
  });

  it('retrouve l’onglet d’un fichier déjà ouvert, sans tenir compte des majuscules', () => {
    const onglets = nouveauxOnglets();
    avecFichier(onglets.actif, 'C:\\Docs\\Notes.md');
    const autre = onglets.ajouter();
    expect(onglets.trouver('c:\\docs\\NOTES.md')).toBe(onglets.liste[0]);
    expect(onglets.trouver('C:\\Docs\\Autre.md')).toBeUndefined();
    expect(autre).not.toBeUndefined();
  });

  it('propose l’onglet actif à un fichier qu’on ouvre seulement s’il est vierge', () => {
    const onglets = nouveauxOnglets();
    expect(onglets.reutilisable()).toBe(onglets.actif);
    onglets.actif.contenu = 'du texte tapé';
    expect(onglets.reutilisable()).toBeUndefined();
    onglets.actif.contenu = '';
    avecFichier(onglets.actif, 'C:\\a.md');
    onglets.actif.contenu = '';
    onglets.actif.original = '';
    expect(onglets.reutilisable()).toBeUndefined();
  });

  it('ne réutilise pas un onglet occupé', () => {
    const onglets = nouveauxOnglets();
    onglets.actif.occupe = true;
    expect(onglets.reutilisable()).toBeUndefined();
  });

  it('retire l’onglet actif et passe au voisin', () => {
    const onglets = nouveauxOnglets();
    const a = onglets.actif;
    const b = onglets.ajouter();
    const c = onglets.ajouter();
    if (!b || !c) throw new Error('onglets non créés');
    onglets.activer(b.id);
    onglets.retirer(b.id);
    expect(onglets.liste).toEqual([a, c]);
    expect(onglets.actif).toBe(c);
    onglets.retirer(c.id);
    expect(onglets.actif).toBe(a);
  });

  it('garde l’onglet actif quand on en retire un autre', () => {
    const onglets = nouveauxOnglets();
    const a = onglets.actif;
    const b = onglets.ajouter();
    if (!b) throw new Error('onglet non créé');
    onglets.retirer(a.id);
    expect(onglets.actif).toBe(b);
    expect(onglets.liste).toEqual([b]);
  });

  it('remplace le dernier onglet fermé par un onglet neuf : il y en a toujours un', () => {
    const onglets = nouveauxOnglets();
    const seul = onglets.actif;
    onglets.retirer(seul.id);
    expect(onglets.liste).toHaveLength(1);
    expect(onglets.actif.id).not.toBe(seul.id);
    expect(onglets.actif.vierge).toBe(true);
  });

  it('ignore le retrait d’un onglet inconnu', () => {
    const onglets = nouveauxOnglets();
    onglets.retirer(-1);
    expect(onglets.liste).toHaveLength(1);
  });

  it('passe à l’onglet suivant ou précédent, en boucle', () => {
    const onglets = nouveauxOnglets();
    const a = onglets.actif;
    const b = onglets.ajouter();
    const c = onglets.ajouter();
    if (!b || !c) throw new Error('onglets non créés');
    onglets.decaler(1);
    expect(onglets.actif).toBe(a);
    onglets.decaler(-1);
    expect(onglets.actif).toBe(c);
    onglets.decaler(-1);
    expect(onglets.actif).toBe(b);
  });

  it('liste les onglets qui ont des modifications', () => {
    const onglets = nouveauxOnglets();
    const a = onglets.actif;
    const b = onglets.ajouter();
    if (!b) throw new Error('onglet non créé');
    expect(onglets.modifies).toEqual([]);
    b.contenu = 'modifié';
    expect(onglets.modifies).toEqual([b]);
    a.contenu = 'aussi';
    expect(onglets.modifies).toEqual([a, b]);
  });
});
