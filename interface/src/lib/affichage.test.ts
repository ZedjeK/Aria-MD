import { describe, expect, it } from 'vitest';
import { Affichage } from './affichage.svelte.js';

describe('Affichage', () => {
  it('montre le plan et les raccourcis au départ', () => {
    const affichage = new Affichage();
    expect(affichage.plan).toBe(true);
    expect(affichage.raccourcis).toBe(true);
  });

  it('replie puis rouvre le plan sans toucher aux raccourcis', () => {
    const affichage = new Affichage();
    affichage.basculerPlan();
    expect(affichage.plan).toBe(false);
    expect(affichage.raccourcis).toBe(true);
    affichage.basculerPlan();
    expect(affichage.plan).toBe(true);
  });

  it('replie puis rouvre les raccourcis sans toucher au plan', () => {
    const affichage = new Affichage();
    affichage.basculerRaccourcis();
    expect(affichage.raccourcis).toBe(false);
    expect(affichage.plan).toBe(true);
    affichage.basculerRaccourcis();
    expect(affichage.raccourcis).toBe(true);
  });
});

describe('Affichage : réglages gardés', () => {
  it('reprend les deux choix gardés dans les réglages', () => {
    const affichage = new Affichage();
    affichage.charger({ affichage: { plan: false, raccourcis: false } });
    expect(affichage.plan).toBe(false);
    expect(affichage.raccourcis).toBe(false);
  });

  it('garde le départ quand les réglages sont vides ou illisibles', () => {
    for (const appli of [{}, { affichage: 3 }, { affichage: null }, { affichage: { plan: 'non' } }]) {
      const affichage = new Affichage();
      affichage.charger(appli);
      expect(affichage.plan).toBe(true);
      expect(affichage.raccourcis).toBe(true);
    }
  });

  it('reprend un choix sans toucher à celui qui manque', () => {
    const affichage = new Affichage();
    affichage.charger({ affichage: { raccourcis: false } });
    expect(affichage.plan).toBe(true);
    expect(affichage.raccourcis).toBe(false);
  });

  it("donne l'état à écrire dans les réglages", () => {
    const affichage = new Affichage();
    affichage.basculerPlan();
    expect(affichage.instantane()).toEqual({
      plan: false,
      raccourcis: true,
      largeurPlan: null,
      vue: 'double',
      sensDouble: null,
    });
  });
});

describe('Affichage : vue et sens de la vue Double', () => {
  it('ouvre en vue Double, dont le sens suit la largeur', () => {
    const affichage = new Affichage();
    expect(affichage.vue).toBe('double');
    expect(affichage.sensDouble).toBeNull();
  });

  it('reprend la vue et le sens gardés', () => {
    const affichage = new Affichage();
    affichage.charger({ affichage: { vue: 'code', sensDouble: 'dessous' } });
    expect(affichage.vue).toBe('code');
    expect(affichage.sensDouble).toBe('dessous');
  });

  it('ignore une vue ou un sens illisibles', () => {
    for (const illisible of ['gauche', 3, null, {}]) {
      const affichage = new Affichage();
      affichage.charger({ affichage: { vue: illisible, sensDouble: illisible } });
      expect(affichage.vue).toBe('double');
      expect(affichage.sensDouble).toBeNull();
    }
  });

  it('écrit la vue et le sens dans l’état à garder', () => {
    const affichage = new Affichage();
    affichage.vue = 'apercu';
    affichage.sensDouble = 'cote';
    expect(affichage.instantane()).toMatchObject({ vue: 'apercu', sensDouble: 'cote' });
  });
});

describe('Affichage : largeur du Plan', () => {
  it("garde la largeur d'origine au départ", () => {
    expect(new Affichage().largeurPlan).toBeNull();
  });

  it('règle la largeur, bornée et arrondie, et la rend à son origine', () => {
    const affichage = new Affichage();
    affichage.fixerLargeurPlan(412.4);
    expect(affichage.largeurPlan).toBe(412);
    affichage.fixerLargeurPlan(5);
    expect(affichage.largeurPlan).toBe(200);
    affichage.fixerLargeurPlan(5000);
    expect(affichage.largeurPlan).toBe(640);
    affichage.fixerLargeurPlan(null);
    expect(affichage.largeurPlan).toBeNull();
  });

  it('reprend la largeur gardée, et ignore ce qui n’est pas un nombre', () => {
    const affichage = new Affichage();
    affichage.charger({ affichage: { largeurPlan: 380 } });
    expect(affichage.largeurPlan).toBe(380);
    for (const illisible of ['large', NaN, null]) {
      const autre = new Affichage();
      autre.charger({ affichage: { largeurPlan: illisible } });
      expect(autre.largeurPlan).toBeNull();
    }
  });

  it('écrit la largeur dans l’état à garder', () => {
    const affichage = new Affichage();
    affichage.fixerLargeurPlan(300);
    expect(affichage.instantane().largeurPlan).toBe(300);
  });
});
