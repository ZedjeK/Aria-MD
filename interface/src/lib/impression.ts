// Imprimer un document, ou l'enregistrer en PDF par l'impression de Windows : le document est monté au bout du <body>
// (Impression.svelte), l'appli se masque le temps de l'impression, puis tout est remis comme avant.
//
// `window.print()` ouvre la fenêtre d'impression de WebView2, où « Enregistrer au format PDF » fait le PDF. Le titre de la
// page devient le nom du document : c'est le nom que cette fenêtre propose pour le fichier.
import { flushSync, mount, unmount } from 'svelte';
import Impression from './composants/Impression.svelte';
import type { Bloc } from './markdown';

/** Remet l'appli comme avant l'impression ; vide quand rien n'est monté. */
let retirer: (() => void) | null = null;

/** Imprime ces blocs, sous ce titre. Un document encore monté d'une impression précédente est d'abord retiré. */
export function imprimer(blocs: Bloc[], titre: string): void {
  retirer?.();
  const hote = document.createElement('div');
  hote.className = 'hote-impression';
  document.body.append(hote);
  const composant = mount(Impression, { target: hote, props: { blocs } });
  // Le document doit être dans la page avant que la fenêtre d'impression la photographie.
  flushSync();
  const titreAvant = document.title;
  document.title = titre;
  document.documentElement.classList.add('impression');

  const fin = (): void => {
    window.removeEventListener('afterprint', fin);
    document.documentElement.classList.remove('impression');
    document.title = titreAvant;
    void unmount(composant);
    hote.remove();
    retirer = null;
  };
  retirer = fin;
  window.addEventListener('afterprint', fin);
  window.print();
}
