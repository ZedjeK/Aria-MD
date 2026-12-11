<!--
  Un outil de la barre d'outils de l'éditeur : un petit bouton plat, en carré, qui applique une mise en forme. Rien ne
  l'entoure tant qu'on ne le survole pas : la barre reste fine. Il ne prend pas le focus à la souris : la zone de texte
  garde sa sélection, et c'est sur elle que l'outil agit.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** L'infobulle et le nom du bouton pour les lecteurs d'écran : description et raccourci. */
    titre: string;
    onclick: () => void;
    /** Le symbole montre la mise en forme que le bouton applique. */
    apparence?: 'gras' | 'italique' | 'barre' | 'souligne' | 'surligne' | 'code' | undefined;
    /** Rien à mettre en forme (la zone de texte est cachée) : le bouton est grisé. */
    desactive?: boolean | undefined;
    children: Snippet;
  }

  let { titre, onclick, apparence, desactive = false, children }: Props = $props();
</script>

<button
  type="button"
  class="outil"
  title={titre}
  aria-label={titre}
  disabled={desactive}
  onmousedown={(e) => e.preventDefault()}
  {onclick}
>
  <span
    class:gras={apparence === 'gras'}
    class:italique={apparence === 'italique'}
    class:barre={apparence === 'barre'}
    class:souligne={apparence === 'souligne'}
    class:surligne={apparence === 'surligne'}
    class:code={apparence === 'code'}>{@render children()}</span
  >
</button>

<style>
  .outil {
    display: grid;
    flex: none;
    place-items: center;
    min-width: 28px;
    height: 28px;
    padding: 0 5px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--texte);
    cursor: pointer;
    font: 600 12px var(--police);
  }

  .outil span {
    display: flex;
    align-items: center;
    justify-content: center;
    white-space: nowrap;
  }

  .outil:hover:not(:disabled) {
    border-color: var(--bleu);
    background: color-mix(in srgb, var(--cyan) 12%, transparent);
    color: var(--cyan);
  }

  .outil:focus-visible {
    outline: none;
    border-color: var(--ambre);
    color: var(--ambre);
  }

  .outil:disabled {
    cursor: default;
    opacity: 0.4;
  }

  .outil .gras {
    font-weight: 800;
  }

  .outil .italique {
    font-style: italic;
  }

  .outil .barre {
    text-decoration: line-through;
  }

  .outil .souligne {
    text-decoration: underline;
  }

  /* Le surlignage se voit sur « ab », comme dans le texte : un fond orange derrière la lettre. */
  .outil .surligne {
    padding: 0 2px;
    background: var(--orange);
    color: var(--fond);
  }

  .outil .code {
    font-family: var(--police-code);
    font-size: 11px;
    font-weight: 500;
  }
</style>
