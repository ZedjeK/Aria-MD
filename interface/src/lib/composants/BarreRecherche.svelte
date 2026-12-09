<!--
  La barre Chercher / Remplacer, au-dessus du texte : Ctrl+F l'ouvre, Ctrl+H l'ouvre avec le champ « Remplacer par ».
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
    /** Il y a au moins un résultat. */
    avecResultats: boolean;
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
    avecResultats,
    suivant,
    precedent,
    remplacer,
    toutRemplacer,
    fermer,
    surSaisie,
  }: Props = $props();

  function toucheRecherche(e: KeyboardEvent) {
    if (e.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) precedent();
      else suivant();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      fermer();
    }
  }

  function toucheRemplacement(e: KeyboardEvent) {
    if (e.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!desactive) remplacer();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      fermer();
    }
  }
</script>

<div class="barre" role="search" aria-label="Chercher dans le document">
  <div class="ligne">
    <button
      type="button"
      class="bascule-ligne"
      aria-expanded={etat.remplacer}
      aria-controls="champ-remplacement"
      title="Remplacer (Ctrl+H)"
      onclick={() => (etat.remplacer = !etat.remplacer)}
    >
      <span aria-hidden="true">{etat.remplacer ? '▾' : '▸'}</span>
      <span class="hors-ecran">Remplacer</span>
    </button>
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
    <span class="compte" role="status" aria-live="polite">{etat.requete === '' ? '' : libelle}</span>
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
    <button type="button" class="mini" title="Fermer la recherche (Échap)" onclick={fermer}>
      <span aria-hidden="true">✕</span><span class="hors-ecran">Fermer la recherche</span>
    </button>
  </div>
  {#if etat.remplacer}
    <div class="ligne" id="champ-remplacement">
      <span class="espace-bascule" aria-hidden="true"></span>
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
      <button type="button" class="mini texte" disabled={desactive || !avecResultats} onclick={remplacer}>
        Remplacer
      </button>
      <button type="button" class="mini texte" disabled={desactive || !avecResultats} onclick={toutRemplacer}>
        Tout remplacer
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

  .barre {
    display: grid;
    gap: 6px;
    margin-bottom: 10px;
    padding: 8px 10px;
    border: 1px solid var(--ligne);
    background: var(--fond);
  }

  .ligne {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .bascule-ligne,
  .espace-bascule {
    flex: none;
    width: 24px;
    height: 28px;
  }

  .bascule-ligne {
    position: relative;
    border: 0;
    background: transparent;
    color: var(--cyan);
    font-size: 12px;
    cursor: pointer;
  }

  .champ {
    flex: 1 1 180px;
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
    flex: none;
    min-width: 7ch;
    color: var(--texte-2);
    font-size: 12px;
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

  .texte {
    letter-spacing: 0.04em;
  }

  .mini:hover:not(:disabled),
  .mini:focus-visible,
  .bascule-ligne:focus-visible {
    border-color: var(--bleu);
    outline: none;
  }

  .mini:disabled {
    opacity: 0.5;
    cursor: default;
  }

  /* Allumée : liseré et fond cyan, comme les boutons Plan et Outils du menu. */
  .option[aria-pressed='true'] {
    border-color: var(--cyan);
    background: color-mix(in srgb, var(--cyan) 12%, transparent);
    color: var(--cyan);
  }
</style>
