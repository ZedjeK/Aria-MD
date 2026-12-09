<!--
  La fenêtre Chercher / Remplacer, posée en haut à droite du texte : Ctrl+F l'ouvre, Ctrl+H l'ouvre sur « Remplacer ».
  Entrée va au résultat suivant, Maj+Entrée au précédent, Échap ferme. La page fait les recherches et les
  remplacements : ici, seulement les champs et les boutons.
-->
<script lang="ts">
  import type { EtatRecherche } from '../recherche';

  interface Props {
    etat: EtatRecherche;
    /** Le compte, dit tel quel : « 3 sur 12 », « Aucun résultat »… */
    libelle: string;
    /** Le champ de recherche : la page lui rend le focus à l'ouverture. */
    champ?: HTMLInputElement | null;
    /** Un enregistrement est en cours : on ne remplace pas pendant que le texte s'écrit. */
    desactive: boolean;
    /** Le nombre de résultats ; `tronque` s'il y en a plus que ce qui est compté. */
    total: number;
    tronque: boolean;
    suivant: () => void;
    precedent: () => void;
    remplacer: () => void;
    toutRemplacer: () => void;
    fermer: () => void;
    /** Le texte du champ de recherche vient de changer : la page montre aussitôt le premier résultat. */
    surSaisie: () => void;
  }

  let {
    etat = $bindable(),
    libelle,
    champ = $bindable(null),
    desactive,
    total,
    tronque,
    suivant,
    precedent,
    remplacer,
    toutRemplacer,
    fermer,
    surSaisie,
  }: Props = $props();

  /** Ce que « Tout remplacer » annonce : le nombre de résultats, quand il est connu. */
  const nombre = $derived(total === 0 || tronque ? '' : ` (${new Intl.NumberFormat('fr-FR').format(total)})`);

  /** Échap ferme la fenêtre, où que soit le focus dedans. */
  function toucheFenetre(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    fermer();
  }

  function toucheRecherche(e: KeyboardEvent) {
    if (e.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) precedent();
      else suivant();
    }
  }

  function toucheRemplacement(e: KeyboardEvent) {
    if (e.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!desactive) remplacer();
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="fenetre" role="search" aria-label="Chercher dans le document" onkeydown={toucheFenetre}>
  <div class="ligne">
    <button type="button" class="mini onglet" aria-pressed={!etat.remplacer} onclick={() => (etat.remplacer = false)}>
      Chercher
    </button>
    <button
      type="button"
      class="mini onglet"
      aria-pressed={etat.remplacer}
      title="Remplacer (Ctrl+H)"
      onclick={() => (etat.remplacer = true)}
    >
      Remplacer
    </button>
    <span class="compte" role="status" aria-live="polite">{etat.requete === '' ? '' : libelle}</span>
    <button type="button" class="mini" title="Fermer la recherche (Échap)" onclick={fermer}>
      <span aria-hidden="true">✕</span><span class="hors-ecran">Fermer la recherche</span>
    </button>
  </div>
  <div class="ligne">
    <input
      class="champ"
      type="search"
      placeholder="Chercher"
      aria-label="Chercher"
      maxlength="500"
      spellcheck="false"
      autocomplete="off"
      bind:this={champ}
      bind:value={etat.requete}
      oninput={surSaisie}
      onkeydown={toucheRecherche}
    />
    <button type="button" class="mini" title="Résultat précédent (Maj+F3, ou Maj+Entrée)" onclick={precedent}>
      <span aria-hidden="true">↑</span><span class="hors-ecran">Résultat précédent</span>
    </button>
    <button type="button" class="mini" title="Résultat suivant (F3, ou Entrée)" onclick={suivant}>
      <span aria-hidden="true">↓</span><span class="hors-ecran">Résultat suivant</span>
    </button>
    <button
      type="button"
      class="mini option"
      aria-pressed={etat.casse}
      title="Respecter les majuscules et les minuscules"
      onclick={() => (etat.casse = !etat.casse)}
    >
      Aa
    </button>
    <button
      type="button"
      class="mini option"
      aria-pressed={etat.motEntier}
      title="Mot entier seulement"
      onclick={() => (etat.motEntier = !etat.motEntier)}
    >
      Mot
    </button>
  </div>
  {#if etat.remplacer}
    <input
      class="champ"
      type="text"
      placeholder="Remplacer par"
      aria-label="Remplacer par"
      spellcheck="false"
      autocomplete="off"
      bind:value={etat.remplacement}
      onkeydown={toucheRemplacement}
    />
    <div class="ligne">
      <button type="button" class="mini geste" disabled={desactive || total === 0} onclick={remplacer}>
        Remplacer celui-ci seulement
      </button>
      <button type="button" class="mini geste tout" disabled={desactive || total === 0} onclick={toutRemplacer}>
        Tout remplacer dans le document{nombre}
      </button>
    </div>
  {/if}
</div>

<style>
  .hors-ecran {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .fenetre {
    display: grid;
    gap: 6px;
    padding: 8px 10px;
    border: 1px solid var(--cyan);
    background: var(--panneau);
    box-shadow: 0 14px 32px color-mix(in srgb, #000 60%, transparent);
  }

  .ligne {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .champ {
    flex: 1 1 160px;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ligne);
    background: transparent;
    color: var(--texte);
    font: 500 13px var(--police);
  }

  .champ:focus-visible {
    border-color: var(--cyan);
    outline: none;
  }

  .compte {
    flex: 1;
    color: var(--texte-2);
    font-size: 12px;
    text-align: right;
    white-space: nowrap;
  }

  .mini {
    position: relative;
    flex: none;
    min-width: 28px;
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--ligne);
    background: transparent;
    color: var(--texte);
    font: 600 12px var(--police);
    cursor: pointer;
  }

  .geste {
    flex: 1 1 auto;
  }

  .tout {
    border-color: var(--orange);
    color: var(--orange);
  }

  .mini:hover:not(:disabled),
  .mini:focus-visible {
    border-color: var(--bleu);
    outline: none;
  }

  .mini:disabled {
    opacity: 0.5;
    cursor: default;
  }

  /* Allumée : liseré et fond cyan, comme les boutons Plan et Outils du menu. */
  .option[aria-pressed='true'],
  .onglet[aria-pressed='true'] {
    border-color: var(--cyan);
    background: color-mix(in srgb, var(--cyan) 12%, transparent);
    color: var(--cyan);
  }
</style>
