<!--
  « Exporter ▾ » : un seul bouton, qui propose les formats. Le menu se ferme au choix, à Échap, ou quand on clique ailleurs.
-->
<script lang="ts">
  import { Bouton } from 'aria-interface';

  interface Props {
    html: () => void;
    pdf: () => void;
  }

  let { html, pdf }: Props = $props();
  let ouvert = $state(false);
  let racine = $state<HTMLElement | null>(null);

  function choisir(geste: () => void) {
    ouvert = false;
    geste();
  }

  function ailleurs(e: MouseEvent) {
    if (ouvert && racine && e.target instanceof Node && !racine.contains(e.target)) ouvert = false;
  }

  function touche(e: KeyboardEvent) {
    if (ouvert && e.key === 'Escape') {
      e.preventDefault();
      ouvert = false;
      racine?.querySelector('button')?.focus();
    }
  }
</script>

<svelte:window onclick={ailleurs} onkeydown={touche} />

<div class="export" bind:this={racine}>
  <Bouton petit onclick={() => (ouvert = !ouvert)}>Exporter ▾</Bouton>
  {#if ouvert}
    <ul aria-label="Exporter en">
      <li>
        <button type="button" onclick={() => choisir(html)}>
          <strong>Page HTML</strong>
          <span>un seul fichier .html, avec son style</span>
        </button>
      </li>
      <li>
        <button type="button" onclick={() => choisir(pdf)}>
          <strong>PDF</strong>
          <span>par l'impression de Windows (Ctrl+P)</span>
        </button>
      </li>
    </ul>
  {/if}
</div>

<style>
  .export {
    position: relative;
  }

  ul {
    position: absolute;
    top: calc(100% + 4px);
    right: 0;
    z-index: 6;
    width: 270px;
    margin: 0;
    padding: 4px;
    border: 1px solid var(--cyan);
    background: var(--panneau);
    box-shadow: 0 12px 30px color-mix(in srgb, #000 55%, transparent);
    list-style: none;
  }

  button {
    display: grid;
    gap: 1px;
    width: 100%;
    padding: 6px 10px;
    border: 0;
    background: transparent;
    color: var(--texte);
    font: 500 13px var(--police);
    text-align: left;
    cursor: pointer;
  }

  button:hover,
  button:focus-visible {
    background: color-mix(in srgb, var(--cyan) 10%, transparent);
  }

  span {
    color: var(--texte-2);
    font-size: 11px;
  }
</style>
