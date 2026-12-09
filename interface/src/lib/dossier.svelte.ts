// Le dossier ouvert dans l'arborescence : sa racine, ce qui est déplié, et le contenu de chaque dossier déjà lu.
// Rust est seul à lire le disque et à décider ce qui est dans le dossier : ici, on ne fait que le montrer.
import { messageErreur } from 'aria-interface';
import {
  fermerDossier,
  lireDossiers,
  listerDossier,
  ouvrirDossier,
  ouvrirDossierRetenu,
  type ContenuDossier,
  type DossierOuvert,
  type DossierRetenu,
} from './api';
import { aplatir, type Ligne } from './arbre';

type Signaler = (texte: string, erreur?: boolean) => void;

/** Le dossier ouvert : son chemin complet et son nom. */
export interface Racine {
  chemin: string;
  nom: string;
}

export class Dossier {
  /** Le dossier ouvert ; null tant que l'utilisateur n'en a pas ouvert. Remplacé en entier, jamais modifié. */
  racine = $state.raw<Racine | null>(null);
  /** Le contenu de chaque dossier déjà lu, par chemin (la racine comprise). Remplacé en entier à chaque changement. */
  enfants = $state.raw<ReadonlyMap<string, ContenuDossier>>(new Map());
  /** Les sous-dossiers dépliés, par chemin. */
  ouverts = $state.raw<ReadonlySet<string>>(new Set());
  /** Une fenêtre de Windows ou une lecture du disque est en cours : un geste de plus attend. */
  occupe = $state(false);
  /** Les derniers dossiers ouverts, tenus par Rust, pour en changer sans repasser par la fenêtre de Windows. */
  retenus = $state.raw<readonly DossierRetenu[]>([]);

  /** Les lignes à montrer, à plat. */
  lignes = $derived<Ligne[]>(this.racine === null ? [] : aplatir(this.racine.chemin, this.enfants, this.ouverts));

  private readonly signaler: Signaler;

  constructor(signaler: Signaler) {
    this.signaler = signaler;
  }

  /** Relit les derniers dossiers ouverts. Si la lecture échoue, l'ancienne liste reste proposée. */
  async chargerRetenus(): Promise<void> {
    try {
      this.retenus = await lireDossiers();
    } catch (e) {
      this.signaler(`Les derniers dossiers n'ont pas pu être lus : ${messageErreur(e)}`, true);
    }
  }

  /** La fenêtre « Choisir un dossier » de Windows. Annuler laisse le dossier d'avant en place. */
  async ouvrir(): Promise<void> {
    await this.montrer(ouvrirDossier);
  }

  /** Rouvre un des derniers dossiers, sans la fenêtre de Windows : Rust vérifie qu'il est bien dans sa liste. */
  async ouvrirRetenu(chemin: string): Promise<void> {
    await this.montrer(() => ouvrirDossierRetenu(chemin));
  }

  /** Montre le dossier que `choisir` ouvre ; rien ne change s'il rend `null` (annulation) ou échoue. */
  private async montrer(choisir: () => Promise<DossierOuvert | null>): Promise<void> {
    if (this.occupe) return;
    this.occupe = true;
    try {
      const ouvert = await choisir();
      if (ouvert === null) return;
      this.racine = { chemin: ouvert.chemin, nom: ouvert.nom };
      this.enfants = new Map([[ouvert.chemin, ouvert.contenu]]);
      this.ouverts = new Set();
      this.signaler(`Dossier ouvert : ${ouvert.nom}.`);
    } catch (e) {
      this.signaler(`Le dossier n'a pas pu être ouvert : ${messageErreur(e)}`, true);
    } finally {
      this.occupe = false;
    }
    // Rust a retenu le dossier ouvert, ou retiré celui qui n'existe plus : la liste proposée suit.
    await this.chargerRetenus();
  }

  /** Déplie un sous-dossier (en lisant son contenu la première fois) ou le replie. */
  async basculer(chemin: string): Promise<void> {
    if (this.ouverts.has(chemin)) {
      const restants = new Set(this.ouverts);
      restants.delete(chemin);
      this.ouverts = restants;
      return;
    }
    if (this.occupe) return;
    if (!this.enfants.has(chemin)) {
      this.occupe = true;
      try {
        const contenu = await listerDossier(chemin);
        this.enfants = new Map(this.enfants).set(chemin, contenu);
      } catch (e) {
        this.signaler(`Le dossier n'a pas pu être lu : ${messageErreur(e)}`, true);
        return;
      } finally {
        this.occupe = false;
      }
    }
    this.ouverts = new Set(this.ouverts).add(chemin);
  }

  /**
   * Relit la racine et chaque dossier déplié. Un dossier qui n'existe plus se replie et s'oublie ; si la racine elle-même
   * ne se lit plus, l'arborescence reste telle qu'elle était et l'erreur est dite.
   */
  async actualiser(): Promise<void> {
    const racine = this.racine;
    if (racine === null || this.occupe) return;
    this.occupe = true;
    try {
      let nouveaux: Map<string, ContenuDossier>;
      try {
        nouveaux = new Map([[racine.chemin, await listerDossier(racine.chemin)]]);
      } catch (e) {
        this.signaler(`Le dossier n'a pas pu être relu : ${messageErreur(e)}`, true);
        return;
      }
      const toujoursOuverts = new Set<string>();
      // Du plus haut au plus bas : un dossier dont le parent a disparu ne se relit pas.
      const aRelire = [...this.ouverts].sort((a, b) => a.length - b.length);
      for (const chemin of aRelire) {
        if (!estDansUnContenu(nouveaux, chemin)) continue;
        try {
          nouveaux.set(chemin, await listerDossier(chemin));
          toujoursOuverts.add(chemin);
        } catch {
          // Disparu ou illisible : il se replie.
        }
      }
      this.enfants = nouveaux;
      this.ouverts = toujoursOuverts;
      this.signaler('Dossier actualisé.');
    } finally {
      this.occupe = false;
    }
  }

  /** Ferme l'arborescence. Les documents déjà ouverts restent dans leurs onglets. */
  async fermer(): Promise<void> {
    if (this.racine === null || this.occupe) return;
    try {
      await fermerDossier();
    } catch (e) {
      this.signaler(`Le dossier n'a pas pu être fermé : ${messageErreur(e)}`, true);
      return;
    }
    this.racine = null;
    this.enfants = new Map();
    this.ouverts = new Set();
  }
}

/** Ce chemin figure-t-il parmi les éléments d'un des dossiers déjà relus ? */
function estDansUnContenu(contenus: ReadonlyMap<string, ContenuDossier>, chemin: string): boolean {
  for (const contenu of contenus.values()) {
    if (contenu.entrees.some((e) => e.chemin === chemin && e.genre === 'dossier')) return true;
  }
  return false;
}
