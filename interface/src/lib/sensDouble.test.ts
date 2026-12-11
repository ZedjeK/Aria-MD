import { describe, expect, it } from 'vitest';
import { LARGEUR_COTE_A_COTE, sensGarde, sensMontre, sensOppose } from './sensDouble';

describe('sensMontre', () => {
  it('suit la largeur de la zone quand rien n’est choisi', () => {
    expect(sensMontre(null, LARGEUR_COTE_A_COTE)).toBe('cote');
    expect(sensMontre(null, LARGEUR_COTE_A_COTE - 1)).toBe('dessous');
    expect(sensMontre(null, 0)).toBe('dessous');
  });

  it('garde le choix de l’utilisateur, quelle que soit la largeur', () => {
    expect(sensMontre('cote', 300)).toBe('cote');
    expect(sensMontre('dessous', 3000)).toBe('dessous');
  });
});

describe('sensOppose', () => {
  it('donne l’autre sens', () => {
    expect(sensOppose('cote')).toBe('dessous');
    expect(sensOppose('dessous')).toBe('cote');
  });
});

describe('sensGarde', () => {
  it('reprend l’un des deux sens', () => {
    expect(sensGarde('cote')).toBe('cote');
    expect(sensGarde('dessous')).toBe('dessous');
  });

  it('ignore tout le reste : le sens suit alors la largeur', () => {
    for (const illisible of ['gauche', '', 1, true, null, undefined, {}]) {
      expect(sensGarde(illisible)).toBeNull();
    }
  });
});
