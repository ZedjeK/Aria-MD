// Un onglet de l'éditeur : le document qu'il montre, ce qu'on y a changé, et les gestes qui l'ouvrent ou l'enregistrent.
// Rust garde le chemin du fichier (par le numéro de l'onglet) et fait toute l'écriture (boîtes de Windows, copie avant
// remplacement) : ici, seulement le texte et son état.
import {
  effacerBrouillon,
  enregistrerBrouillon,
  enregistrerDocument,
  enregistrerDocumentSous,
  fermerOnglet,
  ouvrirDansDossier,
  ouvrirDocument,
  ouvrirLien,
  ouvrirRecent,
  signalerModification,
  type BrouillonRetrouve,
  type DocumentOuvert,
  type Enregistre,
  type FinsDeLigne,
} from './api';
import { choisirEnregistrement, messageErreur, octetsLisibles } from 'aria-interface';
import { FILTRES, estModifie, nomAffiche, origineBrouillon } from './documents';
import { rechercheVide, type EtatRecherche } from './recherche';

type Signaler = (texte: string, erreur?: boolean) => void;

/** Le brouillon s'écrit au plus une fois par ce délai (en millisecondes) tant que le texte est modifié. */
const DELAI_BROUILLON = 2000;

/** Ce que l'onglet montre autour du texte : retenu quand on change d'onglet, pour le retrouver tel qu'on l'a laissé. */
export interface VueOnglet {
  /** « code », « apercu » ou « double ». */
  vue: string;
  /** Où le texte défilait, et ce qui y était sélectionné. */
  defilement: number;
  debutSelection: number;
  finSelection: number;
  /** Le Plan : sa recherche, ses titres repliés et ses numéros. */
  recherchePlan: string;
  repliesPlan: ReadonlySet<string>;
  numerotePlan: boolean;
  /** La barre Chercher / Remplacer : ouverte ou non, ce qu'elle cherche et ses options. */
  recherche: EtatRecherche;
}

export class Session {
  /** Le numéro de l'onglet : Rust et le brouillon le connaissent par lui. Unique d'un lancement à l'autre. */
  readonly id: number;
  /** Le texte à l'écran. */
  contenu = $state('');
  /** Le texte tel qu'il était à la dernière ouverture ou au dernier enregistrement. */
  original = $state('');
  /** Où est le fichier, pour l'affichage ; null tant que le document n'a pas de fichier. */
  chemin = $state<string | null>(null);
  nom = $state<string | null>(null);
  finsDeLigne = $state<FinsDeLigne>('lf');
  /** Le fichier mélange LF et CRLF : elles seront unifiées à l'enregistrement. */
  melange = $state(false);
  /** Une boîte de Windows ou une écriture est en cours : un seul geste à la fois. */
  occupe = $state(false);
  modifie = $derived(estModifie(this.contenu, this.original));
  /** Un document neuf, jamais touché : sans fichier, sans texte. Un fichier qu'on ouvre peut prendre sa place. */
  vierge = $derived(this.chemin === null && this.contenu === '' && !this.modifie);

  /** La vue de l'onglet, retenue par la page quand elle se ferme. Pas réactive : seule la page la lit, au montage. */
  readonly vueRetenue: VueOnglet = {
    vue: 'double',
    defilement: 0,
    debutSelection: 0,
    finSelection: 0,
    recherchePlan: '',
    repliesPlan: new Set<string>(),
    numerotePlan: false,
    recherche: rechercheVide(),
  };

  /** Ce que Rust sait de « modifié » : il n'est prévenu que quand cela change. */
  private dernierSignal = false;
  private readonly signaler: Signaler;
  /** Appelée quand un fichier vient d'être ouvert ou enregistré sous un nom : Rust a mis à jour les récents. */
  private readonly surFichier: () => void;

  /** Le brouillon : une copie de sûreté du texte modifié, pour le retrouver si l'appli s'arrête avant l'enregistrement. */
  private minuterieBrouillon: ReturnType<typeof setTimeout> | undefined;
  private brouillonSurDisque = false;
  private echecBrouillonSignale = false;
  /** Les écritures et effacements du brouillon se font l'un après l'autre : un effacement n'est jamais doublé par une écriture en retard. */
  private suiteBrouillon: Promise<void> = Promise.resolve();

  constructor(id: number, signaler: Signaler, surFichier: () => void = () => undefined) {
    this.id = id;
    this.signaler = signaler;
    this.surFichier = surFichier;
  }

  /** Le texte change (saisie). */
  changer(contenu: string): void {
    this.contenu = contenu;
    this.relayer();
    this.suivreBrouillon();
  }

  private enfiler(tache: () => Promise<void>): Promise<void> {
    const suite = this.suiteBrouillon.then(tache);
    this.suiteBrouillon = suite.catch(() => undefined);
    return suite;
  }

  /** Le brouillon suit le texte : écrit au plus toutes les deux secondes tant qu'il est modifié, effacé dès qu'il est propre. */
  private suivreBrouillon(): void {
    if (this.modifie) {
      if (this.minuterieBrouillon !== undefined) return;
      this.minuterieBrouillon = setTimeout(() => {
        this.minuterieBrouillon = undefined;
        this.ecrireBrouillon();
      }, DELAI_BROUILLON);
      return;
    }
    clearTimeout(this.minuterieBrouillon);
    this.minuterieBrouillon = undefined;
    if (this.brouillonSurDisque) void this.oublierBrouillon();
  }

  private ecrireBrouillon(): void {
    if (!this.modifie) return;
    const contenu = this.contenu;
    // Posé avant l'écriture : si le document devient propre pendant qu'elle part, l'effacement qui suit la rattrape.
    this.brouillonSurDisque = true;
    void this.enfiler(async () => {
      try {
        await enregistrerBrouillon(this.id, contenu);
        this.echecBrouillonSignale = false;
      } catch (e) {
        // Une seule alerte : un disque plein ne doit pas écrire dans la ligne d'état toutes les deux secondes.
        if (!this.echecBrouillonSignale) {
          this.echecBrouillonSignale = true;
          this.signaler(`Le brouillon n'est pas gardé : ${messageErreur(e)}`, true);
        }
      }
    });
  }

  /** Efface le brouillon : le document est enregistré, abandonné ou fermé. Rend la main quand c'est fait. */
  async oublierBrouillon(): Promise<void> {
    clearTimeout(this.minuterieBrouillon);
    this.minuterieBrouillon = undefined;
    this.brouillonSurDisque = false;
    await this.enfiler(async () => {
      try {
        await effacerBrouillon(this.id);
      } catch (e) {
        this.signaler(`Le brouillon n'a pas pu être effacé : ${messageErreur(e)}`, true);
      }
    });
  }

  /**
   * Reprend le texte d'un brouillon retrouvé au lancement : un document sans fichier, modifié, à enregistrer sous un nom.
   * Le brouillon de l'ancien onglet ne s'efface qu'une fois le nouveau écrit : le texte n'est jamais sans copie.
   */
  reprendre(brouillon: BrouillonRetrouve): void {
    this.contenu = brouillon.contenu;
    this.original = '';
    this.chemin = null;
    this.nom = null;
    this.finsDeLigne = 'lf';
    this.melange = false;
    this.relayer();
    const contenu = brouillon.contenu;
    void this.enfiler(async () => {
      try {
        await enregistrerBrouillon(this.id, contenu);
        this.brouillonSurDisque = true;
        await effacerBrouillon(brouillon.id);
      } catch (e) {
        this.signaler(`Le brouillon n'est pas gardé : ${messageErreur(e)}`, true);
      }
    });
    this.signaler(
      `Brouillon récupéré (${origineBrouillon(brouillon.nom, brouillon.date)}). Enregistre-le avec « Enregistrer sous ».`,
    );
  }

  /** Prévient Rust quand l'onglet passe de « propre » à « modifié » ou l'inverse : c'est ce qui retient la fermeture. */
  private relayer(): void {
    const modifie = this.modifie;
    if (modifie === this.dernierSignal) return;
    this.dernierSignal = modifie;
    void signalerModification(this.id, modifie).catch((e: unknown) => {
      this.signaler(`La fermeture n'est pas protégée : ${messageErreur(e)}`, true);
    });
  }

  private charger(ouvert: DocumentOuvert): void {
    this.contenu = ouvert.contenu;
    this.original = ouvert.contenu;
    this.chemin = ouvert.chemin;
    this.nom = ouvert.nom;
    this.finsDeLigne = ouvert.finsDeLigne;
    this.melange = ouvert.melange;
    // Rust a remis « modifié » à faux en ouvrant le fichier.
    this.dernierSignal = false;
    this.suivreBrouillon();
  }

  /** Un fichier déposé sur la fenêtre, choisi dans la fenêtre « Ouvrir » ou ouvert depuis l'Explorateur : déjà désigné par l'utilisateur. */
  async ouvrirFichier(chemin: string): Promise<boolean> {
    return this.ouvrirDe(chemin, (c) => ouvrirDocument(this.id, c));
  }

  /** Un fichier de la liste des récents : Rust vérifie qu'il y figure, et le retire de la liste s'il n'existe plus. */
  async ouvrirRecent(chemin: string): Promise<boolean> {
    return this.ouvrirDe(chemin, (c) => ouvrirRecent(this.id, c));
  }

  /** Un document de l'arborescence : Rust vérifie qu'il est dans le dossier ouvert, sans lien sur le chemin. */
  async ouvrirDuDossier(chemin: string): Promise<boolean> {
    return this.ouvrirDe(chemin, (c) => ouvrirDansDossier(this.id, c));
  }

  /** Le document qu'un lien relatif, écrit dans l'onglet `source`, désigne : Rust le résout depuis le document de cet onglet. */
  async ouvrirDuLien(source: number, lien: string): Promise<boolean> {
    return this.ouvrirDe(lien, (l) => ouvrirLien(source, this.id, l));
  }

  private async ouvrirDe(chemin: string, ouvrir: (chemin: string) => Promise<DocumentOuvert>): Promise<boolean> {
    if (this.occupe) return false;
    this.occupe = true;
    try {
      let ouvert: DocumentOuvert;
      try {
        ouvert = await ouvrir(chemin);
      } catch (e) {
        // Un récent qui n'existe plus est retiré par Rust : la liste affichée doit le suivre.
        this.surFichier();
        throw e;
      }
      this.charger(ouvert);
      const avertissement = ouvert.melange ? ' Ses fins de ligne sont mélangées.' : '';
      this.signaler(`Ouvert : ${ouvert.nom} (${octetsLisibles(ouvert.octets)}).${avertissement}`);
      this.surFichier();
      return true;
    } catch (e) {
      this.signaler(messageErreur(e), true);
      return false;
    } finally {
      this.occupe = false;
    }
  }

  /** Enregistre dans le fichier ouvert (ou demande où, s'il n'y en a pas) ; true si c'est fait. */
  async enregistrer(): Promise<boolean> {
    if (this.occupe) return false;
    if (this.chemin === null) return this.enregistrerSous();
    this.occupe = true;
    // Le texte envoyé, pas celui de la fin de l'écriture : ce qui est tapé pendant l'enregistrement reste « modifié ».
    const envoye = this.contenu;
    try {
      this.apresEnregistrement(envoye, await enregistrerDocument(this.id, envoye));
      return true;
    } catch (e) {
      this.signaler(messageErreur(e), true);
      return false;
    } finally {
      this.occupe = false;
    }
  }

  /** La boîte « Enregistrer sous » ; true si le document a été enregistré. */
  async enregistrerSous(): Promise<boolean> {
    if (this.occupe) return false;
    this.occupe = true;
    try {
      const chemin = await choisirEnregistrement({
        titre: 'Enregistrer sous',
        nomPropose: this.nom ?? `${nomAffiche(null)}.md`,
        filtres: FILTRES,
      });
      if (chemin === null) return false;
      // Le texte au moment d'écrire : ce qui a été tapé pendant que la fenêtre était ouverte en fait partie.
      const envoye = this.contenu;
      this.apresEnregistrement(envoye, await enregistrerDocumentSous(this.id, chemin, envoye));
      this.surFichier();
      return true;
    } catch (e) {
      this.signaler(messageErreur(e), true);
      return false;
    } finally {
      this.occupe = false;
    }
  }

  private apresEnregistrement(envoye: string, bilan: Enregistre): void {
    this.original = envoye;
    this.chemin = bilan.chemin;
    this.nom = bilan.nom;
    // Rust écrit avec des fins de ligne uniformes : le document n'est plus « mélangé ».
    this.melange = false;
    this.relayer();
    this.suivreBrouillon();
    const copie = bilan.copie ? ', ancien contenu gardé dans les sauvegardes' : '';
    this.signaler(`Enregistré : ${bilan.nom} (${octetsLisibles(bilan.octets)})${copie}.`);
  }

  /** L'onglet se ferme, avec ses modifications réglées : Rust l'oublie, et son brouillon s'efface. */
  async fermer(): Promise<void> {
    try {
      await fermerOnglet(this.id);
    } catch (e) {
      this.signaler(`L'onglet n'a pas pu être fermé côté Rust : ${messageErreur(e)}`, true);
    }
    await this.oublierBrouillon();
  }
}
