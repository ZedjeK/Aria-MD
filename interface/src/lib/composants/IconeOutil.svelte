<!--
  Le dessin d'un outil de la barre d'outils : un trait fin, 16 px, de la couleur du texte. Les outils qui se disent par une
  lettre ou un mot (titres, gras, italique…) n'ont pas d'icône : leur bouton écrit un symbole (`outils.ts`).
-->
<script lang="ts">
  import type { Action } from '../formatage';

  interface Props {
    action: Action;
  }

  let { action }: Props = $props();
</script>

<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
  {#if action === 'puces'}
    <circle cx="3" cy="4" r="1" class="plein" />
    <circle cx="3" cy="8" r="1" class="plein" />
    <circle cx="3" cy="12" r="1" class="plein" />
    <path d="M6.5 4h7.5M6.5 8h7.5M6.5 12h7.5" />
  {:else if action === 'numerotee'}
    <text x="1" y="5.5" class="chiffre">1</text>
    <text x="1" y="9.5" class="chiffre">2</text>
    <text x="1" y="13.5" class="chiffre">3</text>
    <path d="M6.5 4h7.5M6.5 8h7.5M6.5 12h7.5" />
  {:else if action === 'taches'}
    <rect x="1.5" y="2" width="5" height="5" />
    <path d="M2.7 4.5l1.3 1.3 2-2.6" />
    <path d="M9 4.5h5" />
    <rect x="1.5" y="9" width="5" height="5" />
    <path d="M9 11.5h5" />
  {:else if action === 'citation'}
    <path d="M3 2.5v11" class="epais" />
    <path d="M6.5 4.5H14M6.5 8H14M6.5 11.5H11" />
  {:else if action === 'blocCode'}
    <rect x="1.5" y="2.5" width="13" height="11" />
    <path d="M6 6L4.2 8 6 10M10 6l1.8 2L10 10" />
  {:else if action === 'lien'}
    <path d="M7 5.2l1-1a2.8 2.8 0 0 1 4 4l-1 1" />
    <path d="M9 10.8l-1 1a2.8 2.8 0 0 1-4-4l1-1" />
    <path d="M6.2 9.8l3.6-3.6" />
  {:else if action === 'image'}
    <rect x="1.5" y="2.5" width="13" height="11" />
    <circle cx="5.2" cy="6" r="1.1" />
    <path d="M1.8 12.2L6 8.2l2.7 2.6 2-1.9 3.5 3.3" />
  {:else if action === 'tableau'}
    <rect x="1.5" y="2.5" width="13" height="11" />
    <path d="M1.5 6.5h13M1.5 10h13M7 2.5v11" />
  {:else if action === 'separateur'}
    <path d="M2 8h12" class="epais" />
    <path d="M5 4.5h6M5 11.5h6" class="pale" />
  {/if}
</svg>

<style>
  svg {
    display: block;
    width: 16px;
    height: 16px;
    fill: none;
    stroke: currentcolor;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-width: 1.4;
  }

  .plein {
    fill: currentcolor;
    stroke: none;
  }

  .epais {
    stroke-width: 2;
  }

  .pale {
    opacity: 0.45;
  }

  /* Les numéros de la liste : de petits chiffres pleins, à la police de l'appli. */
  .chiffre {
    fill: currentcolor;
    stroke: none;
    font: 700 5px var(--police);
  }
</style>
