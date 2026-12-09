// Les onglets : les documents ouverts en même temps, et celui qu'on regarde. Un onglet est une Session ; il y en a toujours
// au moins un. Ce module ne parle ni à Rust ni à l'écran : il tient la liste et l'onglet actif.
import type { Session } from './session.svelte.js';

/** Combien d'onglets au plus : de quoi travailler sur de nombreux fichiers sans que la barre ou les brouillons débordent. */
export const MAX_ONGLETS = 20;

/**
 * Des numéros d'onglet croissants et uniques d'un lancement à l'autre : ils partent de l'heure (en millièmes de
 * seconde), pour qu'un onglet neuf ne retombe jamais sur le numéro d'un brouillon laissé par un arrêt. Un entier que Rust
 * (u64) et JavaScript lisent sans perte jusqu'à l'an 2200.
 */
export function fabriqueNumeros(maintenant: () => number): () => number {
  let dernier = 0;
  return () => {
    dernier = Math.max(dernier + 1, Math.floor(maintenant()) * 1000);
    return dernier;
  };
}

export class Onglets {
  /** Dans l'ordre de la barre. Remplacée en entier à chaque changement : jamais modifiée sur place. */
  liste: readonly Session[];
  /** L'onglet qu'on regarde : toujours l'un de la liste. */
  actif: Session;

  private readonly creer: (id: number) => Session;
  private readonly numero: () => number;

  constructor(creer: (id: number) => Session, numero: () => number = fabriqueNumeros(Date.now)) {
    this.creer = creer;
    this.numero = numero;
    const premier = this.fabriquer();
    this.liste = $state.raw([premier]);
    this.actif = $state.raw(premier);
  }

  /** Les onglets qui ont des modifications non enregistrées. */
  get modifies(): readonly Session[] {
    return this.liste.filter((s) => s.modifie);
  }

  private fabriquer(): Session {
    return this.creer(this.numero());
  }

  /** Un onglet neuf, qui devient l'actif ; null si la barre est pleine. */
  ajouter(): Session | null {
    if (this.liste.length >= MAX_ONGLETS) return null;
    const neuf = this.fabriquer();
    this.liste = [...this.liste, neuf];
    this.actif = neuf;
    return neuf;
  }

  /** Regarde cet onglet ; un numéro inconnu ne change rien. */
  activer(id: number): void {
    const trouve = this.liste.find((s) => s.id === id);
    if (trouve) this.actif = trouve;
  }

  /** L'onglet qui montre ce fichier, s'il y en a un (Windows ne distingue pas les majuscules). */
  trouver(chemin: string): Session | undefined {
    const cherche = chemin.toLowerCase();
    return this.liste.find((s) => s.chemin !== null && s.chemin.toLowerCase() === cherche);
  }

  /** L'onglet qui peut recevoir un fichier qu'on ouvre : l'actif, s'il est vierge (aucun texte, aucun fichier). */
  reutilisable(): Session | undefined {
    return this.actif.vierge && !this.actif.occupe ? this.actif : undefined;
  }

  /** Retire un onglet de la barre. Si c'était l'actif, le voisin le devient ; s'il n'en reste aucun, un onglet neuf prend sa place. */
  retirer(id: number): void {
    const place = this.liste.findIndex((s) => s.id === id);
    if (place === -1) return;
    const restants = this.liste.filter((s) => s.id !== id);
    if (restants.length === 0) {
      const neuf = this.fabriquer();
      this.liste = [neuf];
      this.actif = neuf;
      return;
    }
    const etaitActif = this.actif.id === id;
    this.liste = restants;
    if (etaitActif) this.actif = restants[Math.min(place, restants.length - 1)] ?? restants[0] ?? this.actif;
  }

  /** L'onglet suivant (1) ou précédent (-1), en bouclant. */
  decaler(pas: 1 | -1): void {
    const place = this.liste.findIndex((s) => s.id === this.actif.id);
    const suivant = this.liste[(place + pas + this.liste.length) % this.liste.length];
    if (suivant) this.actif = suivant;
  }
}
