// L'aperçu détaché, vu de la fenêtre principale : est-il ouvert, et que lui envoyer. La fenêtre elle-même est créée
// et fermée par Rust (appli\src\apercu.rs) ; l'état vit ici, hors de la page « Éditeur », qui est détruite à chaque
// changement d'onglet.
import { messageErreur } from 'aria-interface';
import { allerDansApercu, defilerApercu, detacherApercu, envoyerApercu, rattacherApercu } from './api';
import { nomAffiche } from './documents';

type Signaler = (texte: string, erreur?: boolean) => void;

export class ApercuDetache {
  /** La fenêtre d'aperçu est ouverte : la fenêtre principale montre alors le seul code. */
  ouvert = $state(false);

  private readonly signaler: Signaler;
  /** Un envoi a échoué et a été dit : on ne le répète pas à chaque frappe. */
  private envoiEnEchec = false;

  constructor(signaler: Signaler) {
    this.signaler = signaler;
  }

  /** Ouvre la fenêtre d'aperçu. */
  async detacher(): Promise<void> {
    this.ouvert = true;
    this.envoiEnEchec = false;
    try {
      await detacherApercu();
    } catch (e) {
      this.ouvert = false;
      this.signaler(messageErreur(e), true);
    }
  }

  /** Ferme la fenêtre d'aperçu : l'onglet retrouve sa vue. */
  async rattacher(): Promise<void> {
    this.ouvert = false;
    try {
      await rattacherApercu();
    } catch (e) {
      this.signaler(messageErreur(e), true);
    }
  }

  /** La fenêtre d'aperçu a été fermée par sa croix : Rust le dit. */
  ferme(): void {
    this.ouvert = false;
  }

  /** Le document à montrer : celui de l'onglet actif. */
  async envoyer(onglet: number, nom: string | null, contenu: string): Promise<void> {
    if (!this.ouvert) return;
    try {
      await envoyerApercu(onglet, nomAffiche(nom), contenu);
      this.envoiEnEchec = false;
    } catch (e) {
      if (!this.envoiEnEchec) this.signaler(messageErreur(e), true);
      this.envoiEnEchec = true;
    }
  }

  /** Fait suivre le défilement du code : `part` du parcours, de 0 à 1. */
  async defiler(part: number): Promise<void> {
    if (!this.ouvert) return;
    // Un défilement perdu se rattrape au suivant : rien à dire à l'utilisateur.
    await defilerApercu(part).catch(() => {});
  }

  /** Un clic dans le Plan : l'aperçu va au titre de cette ligne. */
  async aller(ligne: number): Promise<void> {
    if (!this.ouvert) return;
    try {
      await allerDansApercu(ligne);
    } catch (e) {
      this.signaler(messageErreur(e), true);
    }
  }
}
