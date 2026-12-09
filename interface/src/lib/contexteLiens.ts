// Ce que l'aperçu prête à ses liens : de quoi ouvrir un document voisin. Les liens sont dessinés bien plus bas dans
// l'arbre de composants (paragraphe, liste, tableau…) : un contexte leur évite de se passer la fonction de main en main.
import { createContext } from 'svelte';

/** Ouvre le document que ce lien désigne (le chemin relatif, tel que `lienVersDocument` l'a lu). */
export type OuvrirLien = (chemin: string) => void;

export const [lireOuvrirLien, poserOuvrirLien] = createContext<OuvrirLien>();
