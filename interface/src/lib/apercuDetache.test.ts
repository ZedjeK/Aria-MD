import { beforeEach, describe, expect, it, vi } from 'vitest';

// Le socle d'interface arrive avec ses composants Svelte : seul `messageErreur` sert ici.
vi.mock('aria-interface', () => ({
  messageErreur: (e: unknown) => (e instanceof Error ? e.message : String(e)),
}));
vi.mock('./api', () => ({
  allerDansApercu: vi.fn(),
  defilerApercu: vi.fn(),
  detacherApercu: vi.fn(),
  envoyerApercu: vi.fn(),
  rattacherApercu: vi.fn(),
}));

import { allerDansApercu, defilerApercu, detacherApercu, envoyerApercu, rattacherApercu } from './api';
import { ApercuDetache } from './apercuDetache.svelte.js';

describe('ApercuDetache', () => {
  beforeEach(() => {
    for (const commande of [allerDansApercu, defilerApercu, detacherApercu, envoyerApercu, rattacherApercu]) {
      vi.mocked(commande).mockReset().mockResolvedValue(undefined);
    }
  });

  it('commence rattaché et n’envoie rien', async () => {
    const apercu = new ApercuDetache(vi.fn());
    await apercu.envoyer(1, 'notes.md', '# Titre');
    await apercu.defiler(0.5);
    await apercu.aller(3);
    expect(apercu.ouvert).toBe(false);
    expect(envoyerApercu).not.toHaveBeenCalled();
    expect(defilerApercu).not.toHaveBeenCalled();
    expect(allerDansApercu).not.toHaveBeenCalled();
  });

  it('une fois détaché, envoie le document, le défilement et le titre visé', async () => {
    const apercu = new ApercuDetache(vi.fn());
    await apercu.detacher();
    await apercu.envoyer(2, null, '# Titre');
    await apercu.defiler(0.5);
    await apercu.aller(3);
    expect(apercu.ouvert).toBe(true);
    expect(envoyerApercu).toHaveBeenCalledWith(2, 'Sans titre', '# Titre');
    expect(defilerApercu).toHaveBeenCalledWith(0.5);
    expect(allerDansApercu).toHaveBeenCalledWith(3);
  });

  it('reste rattaché et le dit si la fenêtre ne s’ouvre pas', async () => {
    vi.mocked(detacherApercu).mockRejectedValue(new Error('WebView2 refuse'));
    const signaler = vi.fn();
    const apercu = new ApercuDetache(signaler);
    await apercu.detacher();
    expect(apercu.ouvert).toBe(false);
    expect(signaler).toHaveBeenCalledWith(expect.stringContaining('WebView2 refuse'), true);
  });

  it('se rattache à la demande', async () => {
    const apercu = new ApercuDetache(vi.fn());
    await apercu.detacher();
    await apercu.rattacher();
    expect(apercu.ouvert).toBe(false);
    expect(rattacherApercu).toHaveBeenCalledOnce();
  });

  it('se rattache quand sa fenêtre est fermée par sa croix', async () => {
    const apercu = new ApercuDetache(vi.fn());
    await apercu.detacher();
    apercu.ferme();
    expect(apercu.ouvert).toBe(false);
    expect(rattacherApercu).not.toHaveBeenCalled();
  });

  it('ne répète pas l’erreur d’envoi à chaque frappe', async () => {
    vi.mocked(envoyerApercu).mockRejectedValue(new Error('document trop gros'));
    const signaler = vi.fn();
    const apercu = new ApercuDetache(signaler);
    await apercu.detacher();
    await apercu.envoyer(1, 'a.md', 'x');
    await apercu.envoyer(1, 'a.md', 'xy');
    expect(signaler).toHaveBeenCalledOnce();
  });
});
