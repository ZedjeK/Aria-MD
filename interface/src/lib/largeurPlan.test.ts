import { describe, expect, it } from 'vitest';
import { LARGEUR_PLAN_MAX, LARGEUR_PLAN_MIN, borner, largeurDepuisPointeur } from './largeurPlan';

describe('borner', () => {
  it('laisse passer une largeur raisonnable', () => {
    expect(borner(300, 1400)).toBe(300);
  });

  it('ne descend pas sous le minimum', () => {
    expect(borner(50, 1400)).toBe(LARGEUR_PLAN_MIN);
  });

  it('ne dépasse pas le maximum', () => {
    expect(borner(2000, 3000)).toBe(LARGEUR_PLAN_MAX);
  });

  it('laisse toujours de la place au texte dans une zone étroite', () => {
    expect(borner(600, 700)).toBeLessThanOrEqual(700 - 320 - 12);
    expect(borner(600, 700)).toBeGreaterThanOrEqual(LARGEUR_PLAN_MIN);
  });

  it('garde le minimum quand la zone est plus étroite que lui', () => {
    expect(borner(400, 300)).toBe(LARGEUR_PLAN_MIN);
  });

  it('arrondit à l’entier', () => {
    expect(borner(300.6, 1400)).toBe(301);
  });
});

describe('largeurDepuisPointeur', () => {
  it('prend la distance entre le pointeur et le bord droit de la zone', () => {
    expect(largeurDepuisPointeur(1300, 1000, 1300)).toBe(300);
  });

  it('borne un pointeur tiré trop loin à gauche ou à droite', () => {
    expect(largeurDepuisPointeur(1300, 10, 1300)).toBe(LARGEUR_PLAN_MAX);
    expect(largeurDepuisPointeur(1300, 1295, 1300)).toBe(LARGEUR_PLAN_MIN);
  });
});
