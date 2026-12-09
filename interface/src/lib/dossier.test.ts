import { beforeEach, describe, expect, it, vi } from 'vitest';

// Le socle d'interface arrive avec ses composants Svelte : seul `messageErreur` sert ici.
vi.mock('aria-interface', () => ({
  messageErreur: (e: unknown) => (e instanceof Error ? e.message : String(e)),
}));
vi.mock('./api', () => ({
  ouvrirDossier: vi.fn(),
  listerDossier: vi.fn(),
  fermerDossier: vi.fn(),
  lireDossiers: vi.fn(),
  ouvrirDossierRetenu: vi.fn(),
}));

import type { ContenuDossier, DossierOuvert, Entree } from './api';
import { fermerDossier, lireDossiers, listerDossier, ouvrirDossier, ouvrirDossierRetenu } from './api';
import { Dossier } from './dossier.svelte.js';

const RACINE = 'C:\\docs';
const dossier = (nom: string, parent = RACINE): Entree => ({ nom, chemin: `${parent}\\${nom}`, genre: 'dossier' });
const fichier = (nom: string, parent = RACINE): Entree => ({ nom, chemin: `${parent}\\${nom}`, genre: 'fichier' });
const contenu = (entrees: Entree[], tronque = false): ContenuDossier => ({ entrees, tronque });

const notes = dossier('notes');
const idees = fichier('idees.md', notes.chemin);
const lisez = fichier('lisez-moi.md');
const ouvert: DossierOuvert = { chemin: RACINE, nom: 'docs', contenu: contenu([notes, lisez]) };

/** Un dossier déjà ouvert, avec son premier niveau. */
async function dossierOuvert(signaler = vi.fn()): Promise<Dossier> {
  vi.mocked(ouvrirDossier).mockResolvedValue(ouvert);
  const d = new Dossier(signaler);
  await d.ouvrir();
  return d;
}

describe('Dossier', () => {
  beforeEach(() => {
    vi.mocked(ouvrirDossier).mockReset();
    vi.mocked(listerDossier).mockReset();
    vi.mocked(fermerDossier).mockReset();
    vi.mocked(ouvrirDossierRetenu).mockReset();
    vi.mocked(lireDossiers).mockReset();
    vi.mocked(lireDossiers).mockResolvedValue([]);
  });

  it('commence sans dossier', () => {
    const d = new Dossier(vi.fn());
    expect(d.racine).toBeNull();
    expect(d.lignes).toEqual([]);
  });

  it('ouvre un dossier et montre son premier niveau', async () => {
    const signaler = vi.fn();
    const d = await dossierOuvert(signaler);
    expect(d.racine).toEqual({ chemin: RACINE, nom: 'docs' });
    expect(d.lignes.map((l) => (l.type === 'entree' ? l.entree.nom : '…'))).toEqual(['notes', 'lisez-moi.md']);
    expect(signaler).toHaveBeenCalledWith('Dossier ouvert : docs.');
  });

  it('garde le dossier d’avant quand l’utilisateur annule la fenêtre', async () => {
    const d = await dossierOuvert();
    vi.mocked(ouvrirDossier).mockResolvedValue(null);
    await d.ouvrir();
    expect(d.racine?.nom).toBe('docs');
    expect(d.lignes).toHaveLength(2);
  });

  it('dit l’erreur et garde le dossier d’avant si l’ouverture échoue', async () => {
    const signaler = vi.fn();
    const d = await dossierOuvert(signaler);
    vi.mocked(ouvrirDossier).mockRejectedValue(new Error('accès refusé'));
    await d.ouvrir();
    expect(d.racine?.nom).toBe('docs');
    expect(signaler).toHaveBeenLastCalledWith(expect.stringContaining('accès refusé'), true);
  });

  it('un autre dossier remplace le premier et replie tout', async () => {
    const d = await dossierOuvert();
    vi.mocked(listerDossier).mockResolvedValue(contenu([idees]));
    await d.basculer(notes.chemin);
    vi.mocked(ouvrirDossier).mockResolvedValue({ chemin: 'D:\\autre', nom: 'autre', contenu: contenu([]) });
    await d.ouvrir();
    expect(d.racine).toEqual({ chemin: 'D:\\autre', nom: 'autre' });
    expect(d.ouverts.size).toBe(0);
    expect(d.lignes).toEqual([]);
  });

  it('déplie un sous-dossier en lisant son contenu', async () => {
    const d = await dossierOuvert();
    vi.mocked(listerDossier).mockResolvedValue(contenu([idees]));
    await d.basculer(notes.chemin);
    expect(listerDossier).toHaveBeenCalledWith(notes.chemin);
    expect(d.lignes.map((l) => (l.type === 'entree' ? l.entree.nom : '…'))).toEqual([
      'notes',
      'idees.md',
      'lisez-moi.md',
    ]);
  });

  it('replie puis redéplie sans relire le disque', async () => {
    const d = await dossierOuvert();
    vi.mocked(listerDossier).mockResolvedValue(contenu([idees]));
    await d.basculer(notes.chemin);
    await d.basculer(notes.chemin);
    expect(d.lignes).toHaveLength(2);
    await d.basculer(notes.chemin);
    expect(d.lignes).toHaveLength(3);
    expect(listerDossier).toHaveBeenCalledTimes(1);
  });

  it('ne déplie pas un dossier dont la lecture échoue, et le dit', async () => {
    const signaler = vi.fn();
    const d = await dossierOuvert(signaler);
    vi.mocked(listerDossier).mockRejectedValue(new Error('dossier disparu'));
    await d.basculer(notes.chemin);
    expect(d.ouverts.has(notes.chemin)).toBe(false);
    expect(d.lignes).toHaveLength(2);
    expect(d.occupe).toBe(false);
    expect(signaler).toHaveBeenLastCalledWith(expect.stringContaining('dossier disparu'), true);
  });

  it('actualiser relit la racine et les dossiers dépliés', async () => {
    const d = await dossierOuvert();
    vi.mocked(listerDossier).mockResolvedValue(contenu([idees]));
    await d.basculer(notes.chemin);
    const nouveau = fichier('nouveau.md');
    vi.mocked(listerDossier).mockImplementation(async (chemin) =>
      chemin === RACINE ? contenu([notes, lisez, nouveau]) : contenu([idees, fichier('plus.md', notes.chemin)]),
    );
    await d.actualiser();
    expect(d.lignes.map((l) => (l.type === 'entree' ? l.entree.nom : '…'))).toEqual([
      'notes',
      'idees.md',
      'plus.md',
      'lisez-moi.md',
      'nouveau.md',
    ]);
  });

  it('actualiser replie un dossier qui n’existe plus', async () => {
    const d = await dossierOuvert();
    vi.mocked(listerDossier).mockResolvedValue(contenu([idees]));
    await d.basculer(notes.chemin);
    vi.mocked(listerDossier).mockImplementation(async (chemin) => {
      if (chemin === RACINE) return contenu([lisez]);
      throw new Error('absent');
    });
    await d.actualiser();
    expect(d.ouverts.size).toBe(0);
    expect(d.lignes.map((l) => (l.type === 'entree' ? l.entree.nom : '…'))).toEqual(['lisez-moi.md']);
  });

  it('actualiser garde l’arborescence et le dit si la racine ne se lit plus', async () => {
    const signaler = vi.fn();
    const d = await dossierOuvert(signaler);
    vi.mocked(listerDossier).mockRejectedValue(new Error('lecteur débranché'));
    await d.actualiser();
    expect(d.lignes).toHaveLength(2);
    expect(d.occupe).toBe(false);
    expect(signaler).toHaveBeenLastCalledWith(expect.stringContaining('lecteur débranché'), true);
  });

  it('fermer vide l’arborescence après que Rust a oublié le dossier', async () => {
    const d = await dossierOuvert();
    vi.mocked(fermerDossier).mockResolvedValue(undefined);
    await d.fermer();
    expect(fermerDossier).toHaveBeenCalledTimes(1);
    expect(d.racine).toBeNull();
    expect(d.lignes).toEqual([]);
  });

  it('fermer garde l’arborescence et le dit si Rust ne peut pas fermer', async () => {
    const signaler = vi.fn();
    const d = await dossierOuvert(signaler);
    vi.mocked(fermerDossier).mockRejectedValue(new Error('erreur interne'));
    await d.fermer();
    expect(d.racine).not.toBeNull();
    expect(signaler).toHaveBeenLastCalledWith(expect.stringContaining('erreur interne'), true);
  });

  it('fermer sans dossier ouvert ne fait rien', async () => {
    const d = new Dossier(vi.fn());
    await d.fermer();
    expect(fermerDossier).not.toHaveBeenCalled();
  });

  it('relit les derniers dossiers après en avoir ouvert un', async () => {
    vi.mocked(lireDossiers).mockResolvedValue([{ chemin: RACINE, nom: 'docs' }]);
    const d = await dossierOuvert();
    expect(d.retenus).toEqual([{ chemin: RACINE, nom: 'docs' }]);
  });

  it('rouvre un dossier retenu sans la fenêtre de Windows', async () => {
    vi.mocked(ouvrirDossierRetenu).mockResolvedValue({ chemin: 'D:\\autre', nom: 'autre', contenu: contenu([]) });
    const d = new Dossier(vi.fn());
    await d.ouvrirRetenu('D:\\autre');
    expect(ouvrirDossierRetenu).toHaveBeenCalledWith('D:\\autre');
    expect(ouvrirDossier).not.toHaveBeenCalled();
    expect(d.racine?.nom).toBe('autre');
  });

  it('garde le dossier d’avant et relit la liste quand le dossier retenu n’existe plus', async () => {
    const signaler = vi.fn();
    const d = await dossierOuvert(signaler);
    vi.mocked(ouvrirDossierRetenu).mockRejectedValue(new Error('autre n’existe plus : il est retiré de la liste'));
    vi.mocked(lireDossiers).mockResolvedValue([{ chemin: RACINE, nom: 'docs' }]);
    await d.ouvrirRetenu('D:\\autre');
    expect(d.racine?.nom).toBe('docs');
    expect(d.retenus).toEqual([{ chemin: RACINE, nom: 'docs' }]);
    expect(signaler).toHaveBeenLastCalledWith(expect.stringContaining('n’existe plus'), true);
  });
});
