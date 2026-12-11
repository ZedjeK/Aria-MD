// Les commandes propres à Aria MD : une fonction typée par commande, et les événements de l’appli. Les commandes
// du socle (réglages, journal, mises à jour, fenêtres de Windows…) viennent du paquet aria-interface.
import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

export type FinsDeLigne = 'lf' | 'crlf';

/** Un document ouvert. Le chemin n'est là que pour l'affichage : c'est Rust qui le garde et qui écrit. */
export interface DocumentOuvert {
  chemin: string;
  nom: string;
  contenu: string;
  finsDeLigne: FinsDeLigne;
  bom: boolean;
  melange: boolean;
  octets: number;
}

/** Ce qu'un enregistrement a fait. */
export interface Enregistre {
  chemin: string;
  nom: string;
  octets: number;
  /** L'ancien contenu a été copié dans les sauvegardes avant d'être remplacé. */
  copie: boolean;
}

/** Un brouillon laissé par un arrêt avant l'enregistrement. */
export interface BrouillonRetrouve {
  /** Le numéro de l'onglet dont il vient ; 0 pour le brouillon unique des versions d'avant les onglets. */
  id: number;
  contenu: string;
  /** Le nom du fichier dont il vient ; null pour un document qui n'en avait pas. */
  nom: string | null;
  /** Quand il a été écrit, « AAAA-MM-JJ HH:MM:SS ». */
  date: string;
}

// Chaque document est dans un onglet, que Rust connaît par son numéro (`id`) : il garde, par numéro, le fichier ouvert et
// ce qui n'est pas enregistré.

/** Ouvre dans l'onglet `id` un fichier que l'utilisateur a désigné (fenêtre « Ouvrir », dépôt, Explorateur) : Rust refuse les autres. */
export const ouvrirDocument = (id: number, chemin: string): Promise<DocumentOuvert> =>
  invoke<DocumentOuvert>('ouvrir_document', { id, chemin });

/** Enregistre le texte dans le document de l'onglet `id`, après copie de l'ancien contenu. */
export const enregistrerDocument = (id: number, contenu: string): Promise<Enregistre> =>
  invoke<Enregistre>('enregistrer_document', { id, contenu });

/** Enregistre le texte de l'onglet `id` à l'endroit choisi dans la fenêtre « Enregistrer sous ». */
export const enregistrerDocumentSous = (id: number, chemin: string, contenu: string): Promise<Enregistre> =>
  invoke<Enregistre>('enregistrer_document_sous', { id, chemin, contenu });

/** L'onglet `id` est fermé : Rust oublie son fichier et ses modifications. Son brouillon s'efface à part. */
export const fermerOnglet = (id: number): Promise<void> => invoke<void>('fermer_onglet', { id });

/** Dit à Rust si l'onglet `id` a des modifications non enregistrées : c'est ce qui retient la fermeture et la mise à jour. */
export const signalerModification = (id: number, modifie: boolean): Promise<void> =>
  invoke<void>('signaler_modification', { id, modifie });

/** Garde le texte de l'onglet `id` en brouillon, à la place du précédent. */
export const enregistrerBrouillon = (id: number, contenu: string): Promise<void> =>
  invoke<void>('enregistrer_brouillon', { id, contenu });

/** Les brouillons laissés par un arrêt avant l'enregistrement, du plus ancien au plus récent ; vide s'il n'y en a pas. */
export const lireBrouillons = (): Promise<BrouillonRetrouve[]> => invoke<BrouillonRetrouve[]>('lire_brouillons');

/** Efface le brouillon de l'onglet `id` : le document est enregistré, abandonné, fermé ou repris dans un autre onglet. */
export const effacerBrouillon = (id: number): Promise<void> => invoke<void>('effacer_brouillon', { id });

/** Un fichier récent. Le chemin sert à le rouvrir : Rust vérifie qu'il figure bien dans sa liste. */
export interface RecentAffiche {
  chemin: string;
  nom: string;
  /** Le dossier qui le contient, pour distinguer deux fichiers de même nom. */
  dossier: string;
  /** La dernière ouverture ou le dernier enregistrement, « AAAA-MM-JJ HH:MM:SS » ; vide pour un fichier noté avant. */
  date: string;
}

/** Les derniers fichiers ouverts ou enregistrés, du plus récent au plus ancien. */
export const lireRecents = (): Promise<RecentAffiche[]> => invoke<RecentAffiche[]>('lire_fichiers_recents');

/** Rouvre dans l'onglet `id` un fichier de la liste des récents ; un fichier qui n'existe plus en est retiré. */
export const ouvrirRecent = (id: number, chemin: string): Promise<DocumentOuvert> =>
  invoke<DocumentOuvert>('ouvrir_recent', { id, chemin });

/** Vide la liste des récents ; les fichiers eux-mêmes ne sont pas touchés. */
export const viderRecents = (): Promise<void> => invoke<void>('vider_fichiers_recents');

/** Ce qu'est un élément d'un dossier : un sous-dossier qui se déplie, ou un document Markdown qui s'ouvre. */
export type GenreEntree = 'dossier' | 'fichier';

/** Un élément d'un dossier. Le chemin sert à déplier ou ouvrir : Rust vérifie qu'il est dans le dossier ouvert. */
export interface Entree {
  nom: string;
  chemin: string;
  genre: GenreEntree;
}

/** Ce qu'un dossier contient : dossiers d'abord, puis documents, dans l'ordre alphabétique. */
export interface ContenuDossier {
  entrees: Entree[];
  /** Le dossier en contient plus que ce qui est montré. */
  tronque: boolean;
}

/** Un dossier que l'utilisateur vient d'ouvrir, avec son premier niveau. */
export interface DossierOuvert {
  chemin: string;
  nom: string;
  contenu: ContenuDossier;
}

/** La fenêtre « Choisir un dossier » de Windows ; `null` si l'utilisateur annule. Le dossier choisi devient celui de l'arborescence. */
export const ouvrirDossier = (): Promise<DossierOuvert | null> => invoke<DossierOuvert | null>('ouvrir_dossier');

/** Ce que contient un dossier de l'arborescence ; Rust refuse tout ce qui n'est pas dans le dossier ouvert. */
export const listerDossier = (chemin: string): Promise<ContenuDossier> =>
  invoke<ContenuDossier>('lister_dossier', { chemin });

/** Ouvre dans l'onglet `id` un document de l'arborescence. */
export const ouvrirDansDossier = (id: number, chemin: string): Promise<DocumentOuvert> =>
  invoke<DocumentOuvert>('ouvrir_dans_dossier', { id, chemin });

/** Ferme l'arborescence : Rust n'ouvre plus rien dans ce dossier. Les onglets ouverts restent. */
export const fermerDossier = (): Promise<void> => invoke<void>('fermer_dossier');

/**
 * Où mène ce lien, écrit dans le document de l'onglet `id` : le chemin complet du document voisin, pour savoir s'il est
 * déjà ouvert. Rust refuse tout ce qui sort du dossier du document (ou du dossier ouvert), et tout ce qui n'est pas du Markdown.
 */
export const resoudreLien = (id: number, lien: string): Promise<string> =>
  invoke<string>('resoudre_lien', { id, lien });

/** Ouvre dans l'onglet `idCible` le document que ce lien, écrit dans le document de l'onglet `id`, désigne. */
export const ouvrirLien = (id: number, idCible: number, lien: string): Promise<DocumentOuvert> =>
  invoke<DocumentOuvert>('ouvrir_lien', { id, idCible, lien });

/**
 * Écrit la page HTML que l'interface a fabriquée à l'endroit choisi dans « Enregistrer sous ». Rust refuse tout fichier
 * qui n'est pas un `.html` ou `.htm` (l'export ne remplace jamais un document), et copie l'ancien contenu s'il en existe.
 */
export const exporterHtml = (chemin: string, page: string): Promise<Enregistre> =>
  invoke<Enregistre>('exporter_html', { chemin, page });

/** Un dossier déjà ouvert dans l'arborescence. Le chemin sert à le rouvrir : Rust vérifie qu'il figure dans sa liste. */
export interface DossierRetenu {
  chemin: string;
  nom: string;
}

/** Les derniers dossiers ouverts, du plus récent au plus ancien. */
export const lireDossiers = (): Promise<DossierRetenu[]> => invoke<DossierRetenu[]>('lire_dossiers');

/** Rouvre un dossier de la liste sans repasser par la fenêtre de Windows ; un dossier qui n'existe plus en est retiré. */
export const ouvrirDossierRetenu = (chemin: string): Promise<DossierOuvert> =>
  invoke<DossierOuvert>('ouvrir_dossier_retenu', { chemin });

/** La fenêtre voulait se fermer avec des modifications non enregistrées : Rust l'a retenue. */
export const ecouterFermeture = (rappel: () => void): Promise<UnlistenFn> =>
  listen('fermeture-demandee', () => rappel());

// L'aperçu détaché : une seconde fenêtre, en lecture seule, à poser sur un autre écran.

/** Ce que la fenêtre d'aperçu montre : le document d'un onglet, et où il en est dans son défilement (de 0 à 1). */
export interface ApercuMontre {
  onglet: number;
  nom: string;
  contenu: string;
  part: number;
}

/** Un lien relatif cliqué dans la fenêtre d'aperçu, avec l'onglet dont le texte le contient. */
export interface LienDApercu {
  onglet: number;
  lien: string;
}

/** Règle la plus petite taille de la fenêtre selon les panneaux affichés ; plus petite, elle s'agrandit. */
export const reglerTailleMinimale = (plan: boolean, outils: boolean): Promise<void> =>
  invoke<void>('regler_taille_minimale', { plan, outils });

/** Ouvre la fenêtre d'aperçu, ou la ramène au premier plan. */
export const detacherApercu = (): Promise<void> => invoke<void>('detacher_apercu');

/** Ferme la fenêtre d'aperçu. */
export const rattacherApercu = (): Promise<void> => invoke<void>('rattacher_apercu');

/** Donne à la fenêtre d'aperçu le document à montrer. */
export const envoyerApercu = (onglet: number, nom: string, contenu: string): Promise<void> =>
  invoke<void>('envoyer_apercu', { onglet, nom, contenu });

/** Fait défiler la fenêtre d'aperçu à cette part du parcours, de 0 à 1. */
export const defilerApercu = (part: number): Promise<void> => invoke<void>('defiler_apercu', { part });

/** Montre dans la fenêtre d'aperçu le titre écrit à cette ligne. */
export const allerDansApercu = (ligne: number): Promise<void> => invoke<void>('aller_dans_apercu', { ligne });

/** Depuis la fenêtre d'aperçu : ce qu'elle doit montrer, à son ouverture ; `null` tant que rien n'est envoyé. */
export const lireApercu = (): Promise<ApercuMontre | null> => invoke<ApercuMontre | null>('lire_apercu');

/** Depuis la fenêtre d'aperçu : un lien relatif a été cliqué, la fenêtre principale s'en charge. */
export const suivreLienApercu = (onglet: number, lien: string): Promise<void> =>
  invoke<void>('suivre_lien_apercu', { onglet, lien });

/** La fenêtre d'aperçu a été fermée. */
export const ecouterApercuFerme = (rappel: () => void): Promise<UnlistenFn> => listen('apercu-ferme', () => rappel());

/** Un lien cliqué dans la fenêtre d'aperçu. */
export const ecouterApercuLien = (rappel: (lien: LienDApercu) => void): Promise<UnlistenFn> =>
  listen<LienDApercu>('apercu-lien', (e) => rappel(e.payload));

/** Dans la fenêtre d'aperçu : un nouveau texte à montrer. */
export const ecouterApercuContenu = (rappel: (montre: ApercuMontre) => void): Promise<UnlistenFn> =>
  listen<ApercuMontre>('apercu-contenu', (e) => rappel(e.payload));

/** Dans la fenêtre d'aperçu : le code a défilé. */
export const ecouterApercuDefile = (rappel: (part: number) => void): Promise<UnlistenFn> =>
  listen<number>('apercu-defile', (e) => rappel(e.payload));

/** Dans la fenêtre d'aperçu : le Plan vise le titre de cette ligne. */
export const ecouterApercuAller = (rappel: (ligne: number) => void): Promise<UnlistenFn> =>
  listen<number>('apercu-aller', (e) => rappel(e.payload));
