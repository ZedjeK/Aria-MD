import { beforeEach, describe, expect, it, vi } from 'vitest';

// Le socle d'interface arrive avec ses composants Svelte : seul `messageErreur` sert ici.
vi.mock('aria-interface', () => ({
  messageErreur: (e: unknown) => (e instanceof Error ? e.message : String(e)),
}));
vi.mock('./api', () => ({ lireRecents: vi.fn(), viderRecents: vi.fn() }));

import { lireRecents, viderRecents } from './api';
import { Recents } from './recents.svelte.js';

const notes = { chemin: 'C:\\docs\\notes.md', nom: 'notes.md', dossier: 'C:\\docs', date: '2026-12-09 10:00:00' };
const guide = { chemin: 'C:\\docs\\guide.md', nom: 'guide.md', dossier: 'C:\\docs', date: '2026-12-09 10:00:00' };

describe('Recents', () => {
  beforeEach(() => {
    vi.mocked(lireRecents).mockReset();
    vi.mocked(viderRecents).mockReset();
  });

  it('commence vide', () => {
    expect(new Recents(vi.fn()).liste).toEqual([]);
  });

  it('charge la liste donnée par Rust, dans son ordre', async () => {
    vi.mocked(lireRecents).mockResolvedValue([notes, guide]);
    const recents = new Recents(vi.fn());
    await recents.charger();
    expect(recents.liste).toEqual([notes, guide]);
  });

  it('garde l’ancienne liste et le dit si la lecture échoue', async () => {
    vi.mocked(lireRecents).mockResolvedValueOnce([notes]).mockRejectedValueOnce(new Error('disque illisible'));
    const signaler = vi.fn();
    const recents = new Recents(signaler);
    await recents.charger();
    await recents.charger();
    expect(recents.liste).toEqual([notes]);
    expect(signaler).toHaveBeenCalledWith(expect.stringContaining('disque illisible'), true);
  });

  it('vide la liste quand Rust l’a effacée', async () => {
    vi.mocked(lireRecents).mockResolvedValue([notes]);
    vi.mocked(viderRecents).mockResolvedValue(undefined);
    const signaler = vi.fn();
    const recents = new Recents(signaler);
    await recents.charger();
    await recents.vider();
    expect(recents.liste).toEqual([]);
    expect(signaler).toHaveBeenCalledWith('Liste des fichiers récents vidée.');
  });

  it('garde la liste affichée et le dit si Rust ne peut pas l’effacer', async () => {
    vi.mocked(lireRecents).mockResolvedValue([notes]);
    vi.mocked(viderRecents).mockRejectedValue(new Error('accès refusé'));
    const signaler = vi.fn();
    const recents = new Recents(signaler);
    await recents.charger();
    await recents.vider();
    expect(recents.liste).toEqual([notes]);
    expect(signaler).toHaveBeenCalledWith(expect.stringContaining('accès refusé'), true);
  });
});
