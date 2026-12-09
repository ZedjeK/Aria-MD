<!--
  Le document tel qu'il s'imprime (et s'enregistre en PDF par l'impression de Windows). Il est monté à la demande, au bout
  du <body>, par impression.ts : à l'écran il est invisible, et à l'impression c'est la seule chose qui reste, sur fond
  blanc, hors de la fenêtre de l'appli (menus, onglets, éditeur). Ce sont les mêmes blocs que l'aperçu, dans une page claire.
-->
<script lang="ts">
  import type { Bloc } from '../markdown';
  import Apercu from './Apercu.svelte';

  interface Props {
    blocs: Bloc[];
  }

  let { blocs }: Props = $props();
</script>

<div class="zone-impression">
  <Apercu {blocs} ouvrirLien={() => {}} />
</div>

<style>
  /* Les marges de la feuille. */
  @page {
    margin: 16mm;
  }

  .zone-impression {
    display: none;
  }

  @media print {
    /* Tout ce qui n'est pas le document disparaît, et la page reprend sa hauteur : l'appli la fixe à celle de la fenêtre. */
    :global(html.impression body > :not(.hote-impression)) {
      display: none !important;
    }

    :global(html.impression),
    :global(html.impression body) {
      height: auto !important;
      overflow: visible !important;
      background: #fff !important;
    }

    /* Une page claire : les couleurs du thème sombre sont remplacées par celles d'une feuille de papier. */
    :global(html.impression) .zone-impression {
      --texte: #111;
      --texte-2: #4a5260;
      --ligne: #c5cad3;
      --panneau: #f3f5f8;
      --cyan: #0b5cad;
      --bleu: #2f5fcb;
      --fond: #fff;
      display: block;
      background: #fff;
      color: #111;
      font-size: 11pt;
      print-color-adjust: exact;
    }

    .zone-impression :global(.rendu) {
      overflow-wrap: anywhere;
    }

    .zone-impression :global(h1),
    .zone-impression :global(h2),
    .zone-impression :global(h3),
    .zone-impression :global(h4),
    .zone-impression :global(h5),
    .zone-impression :global(h6) {
      break-after: avoid;
    }

    .zone-impression :global(table),
    .zone-impression :global(blockquote),
    .zone-impression :global(.bloc-code),
    .zone-impression :global(li) {
      break-inside: avoid;
    }

    .zone-impression :global(mark) {
      background: #fff1a8;
      color: #111;
    }

    /* Le code garde son fond sombre, celui pour lequel ses couleurs sont choisies ; il passe à la ligne au lieu de défiler. */
    .zone-impression :global(.bloc-code) {
      border-color: #0d1117;
      background: #0d1117;
    }

    .zone-impression :global(.entete-code) {
      border-bottom-color: #30363d;
      background: #161b22;
    }

    .zone-impression :global(.entete-code .langage) {
      color: #7dc4ff;
    }

    .zone-impression :global(.entete-code button) {
      display: none;
    }

    .zone-impression :global(.bloc-code pre) {
      overflow: visible;
      color: #c9d1d9;
      white-space: pre-wrap;
    }

    .zone-impression :global(.bloc-code pre code) {
      white-space: pre-wrap;
    }

    /* Un petit code dans une phrase est sur fond clair : ses couleurs pastel ne s'y liraient pas. */
    .zone-impression :global(:not(pre) > code [class*='hljs-']),
    .zone-impression :global(:not(pre) > code) {
      color: #111;
    }

    .zone-impression :global(.lien) {
      color: #0b5cad;
    }
  }
</style>
