// Les commandes propres à Aria MD : une fonction typée par commande, et l'événement de la fermeture retenue. Les commandes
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
  contenu: string;
  /** Le nom du fichier dont il vient ; null pour un document qui n'en avait pas. */
  nom: string | null;
  /** Quand il a été écrit, « AAAA-MM-JJ HH:MM:SS ». */
  date: string;
}

/** Ouvre un fichier que l'utilisateur a désigné (fenêtre « Ouvrir », dépôt, Explorateur) : Rust refuse les autres. */
export const ouvrirDocument = (chemin: string): Promise<DocumentOuvert> =>
  invoke<DocumentOuvert>('ouvrir_document', { chemin });

/** Enregistre le texte dans le document ouvert, après copie de l'ancien contenu. */
export const enregistrerDocument = (contenu: string): Promise<Enregistre> =>
  invoke<Enregistre>('enregistrer_document', { contenu });

/** Enregistre le texte à l'endroit choisi dans la fenêtre « Enregistrer sous ». */
export const enregistrerDocumentSous = (chemin: string, contenu: string): Promise<Enregistre> =>
  invoke<Enregistre>('enregistrer_document_sous', { chemin, contenu });

/** Repart d'un document vide, sans fichier. */
export const nouveauDocument = (): Promise<void> => invoke<void>('nouveau_document');

/** Dit à Rust si le document a des modifications non enregistrées : c'est ce qui retient la fermeture et la mise à jour. */
export const signalerModification = (modifie: boolean): Promise<void> =>
  invoke<void>('signaler_modification', { modifie });

/** Garde le texte en brouillon, à la place du précédent. */
export const enregistrerBrouillon = (contenu: string): Promise<void> =>
  invoke<void>('enregistrer_brouillon', { contenu });

/** Le brouillon laissé par un arrêt avant l'enregistrement ; null s'il n'y en a pas. */
export const lireBrouillon = (): Promise<BrouillonRetrouve | null> =>
  invoke<BrouillonRetrouve | null>('lire_brouillon');

/** Efface le brouillon : le document est enregistré, abandonné ou remplacé. */
export const effacerBrouillon = (): Promise<void> => invoke<void>('effacer_brouillon');

/** La fenêtre voulait se fermer avec des modifications non enregistrées : Rust l'a retenue. */
export const ecouterFermeture = (rappel: () => void): Promise<UnlistenFn> =>
  listen('fermeture-demandee', () => rappel());
