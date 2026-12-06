import { describe, expect, it } from 'vitest';
import { tirerModele } from './fondMarkdown';
import { placeDeLaLigne, suiteDe } from './motif';

const hasard = { valeurs: [0.1, 0.42, 0.77] as const, angle: 2 };

describe('motif du fond', () => {
  it('tire la même ligne à chaque image du passage', () => {
    expect(tirerModele(suiteDe(hasard))).toEqual(tirerModele(suiteDe(hasard)));
  });

  it('tire des lignes différentes d’un élément à l’autre', () => {
    const lignes = new Set(
      Array.from({ length: 40 }, (_, i) =>
        tirerModele(suiteDe({ valeurs: [0, i / 40, ((i * 7) % 40) / 40], angle: i / 10 })).source,
      ),
    );
    expect(lignes.size).toBeGreaterThan(10);
  });

  it('rend des nombres de 0 à 1', () => {
    const suite = suiteDe({ valeurs: [0, 0.999, 0.999], angle: Math.PI * 2 });
    for (let i = 0; i < 20; i += 1) {
      const n = suite();
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });

  it('ne pose ni sous le titre de la page ni sur la ligne d’état', () => {
    for (const ligne of [-1, 0.08, 0.5, 0.92, 2]) {
      const { y } = placeDeLaLigne(0.5, ligne);
      expect(y).toBeGreaterThanOrEqual(0.2);
      expect(y).toBeLessThanOrEqual(0.84 + 1e-9);
    }
    expect(placeDeLaLigne(0, 0.5).x).toBeCloseTo(0.03);
    expect(placeDeLaLigne(1, 0.5).x).toBeCloseTo(0.53);
  });
});
