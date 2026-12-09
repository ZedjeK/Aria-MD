// Les fichiers récents : la liste que Rust garde, relue chaque fois qu'un document est ouvert ou enregistré sous un nom.
// Rust est seul à l'écrire : ici, on ne fait que la montrer et demander de la vider.
import { messageErreur } from 'aria-interface';
import { lireRecents, viderRecents, type RecentAffiche } from './api';

type Signaler = (texte: string, erreur?: boolean) => void;

export class Recents {
  /** Du plus récent au plus ancien. Remplacée en entier à chaque lecture : jamais modifiée sur place. */
  liste = $state.raw<readonly RecentAffiche[]>([]);

  private readonly signaler: Signaler;

  constructor(signaler: Signaler) {
    this.signaler = signaler;
  }

  /** Relit la liste. Si la lecture échoue, l'ancienne reste affichée. */
  async charger(): Promise<void> {
    try {
      this.liste = await lireRecents();
    } catch (e) {
      this.signaler(`Les fichiers récents n'ont pas pu être lus : ${messageErreur(e)}`, true);
    }
  }

  /** Vide la liste. Si Rust n'y arrive pas, la liste reste affichée. */
  async vider(): Promise<void> {
    try {
      await viderRecents();
      this.liste = [];
      this.signaler('Liste des fichiers récents vidée.');
    } catch (e) {
      this.signaler(`La liste des récents n'a pas pu être vidée : ${messageErreur(e)}`, true);
    }
  }
}
