<!--
  La barre d'outils de l'éditeur, en haut comme le ruban d'un traitement de texte : tous les outils de mise en forme
  Markdown, par groupe (titres, mise en forme, listes et blocs, insertions), puis le bloc de code par langage en liste.
  Chacun agit sur la sélection, ou sur le mot ou la ligne du curseur. Quand la fenêtre est étroite, les groupes passent
  à la ligne.
-->
<script lang="ts">
  import type { Action } from '../formatage';
  import { GROUPES, LANGAGES_DE_BLOC, infobulle } from '../outils';
  import Outil from './Outil.svelte';

  interface Props {
    appliquer: (action: Action) => void;
    /** Un bloc de code dans ce langage (rien pour « sans langage ») ; si le curseur est dans un bloc, c'est son langage qui change. */
    blocCodeEn: (langage: string) => void;
    /** Pas de zone de texte à mettre en forme : les outils sont grisés. */
    desactive?: boolean | undefined;
  }

  let { appliquer, blocCodeEn, desactive = false }: Props = $props();

  /** La liste revient sur son intitulé après chaque choix : le même langage peut être reposé de suite. */
  const INTITULE = '-';

  function choisir(e: Event & { currentTarget: HTMLSelectElement }) {
    const langage = e.currentTarget.value;
    e.currentTarget.value = INTITULE;
    if (langage !== INTITULE) blocCodeEn(langage);
  }
</script>

<div class="ruban">
  <div
    class="dedans"
    role="toolbar"
    aria-label="Mise en forme"
    title={desactive ? 'Passe en vue Code ou Double pour mettre le texte en forme.' : undefined}
  >
    {#each GROUPES as groupe (groupe.titre)}
      <div class="groupe" role="group" aria-label={groupe.titre}>
        <div class="outils">
          {#each groupe.outils as outil (outil.action)}
            <Outil titre={infobulle(outil)} apparence={outil.apparence} {desactive} onclick={() => appliquer(outil.action)}>
              {outil.libelle}
            </Outil>
          {/each}
        </div>
        <span class="nom" aria-hidden="true">{groupe.titre}</span>
      </div>
    {/each}

    <div class="groupe" role="group" aria-label="Bloc de code par langage">
      <div class="outils">
        <select
          aria-label="Bloc de code par langage"
          title="Pose un bloc de code dans le langage choisi. Dans un bloc, change son langage sans toucher au code."
          disabled={desactive}
          onchange={choisir}
        >
          <option value={INTITULE}>Choisir un langage</option>
          {#each LANGAGES_DE_BLOC as { libelle, langage } (langage)}
            <option value={langage}>{libelle}</option>
          {/each}
        </select>
      </div>
      <span class="nom" aria-hidden="true">Bloc de code par langage</span>
    </div>
  </div>
</div>

<style>
  /* Un panneau à coins coupés au liseré cyan fin, comme les autres, mais serré : il ne prend que sa hauteur. */
  .ruban {
    --coins: polygon(
      var(--coupe) 0,
      100% 0,
      100% calc(100% - var(--coupe)),
      calc(100% - var(--coupe)) 100%,
      0 100%,
      0 var(--coupe)
    );
    position: relative;
    z-index: 1;
    padding: 1px;
    clip-path: var(--coins);
    background: color-mix(in srgb, var(--cyan) 45%, transparent);
  }

  .dedans {
    display: flex;
    flex-wrap: wrap;
    align-items: stretch;
    gap: 8px 14px;
    padding: 8px 16px 6px;
    clip-path: var(--coins);
    background: var(--panneau);
  }

  .groupe {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 4px;
    padding-right: 14px;
    border-right: 1px solid var(--ligne);
  }

  .groupe:last-child {
    padding-right: 0;
    border-right: 0;
  }

  .outils {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  .nom {
    color: var(--texte-2);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-align: center;
    text-transform: uppercase;
    white-space: nowrap;
  }

  select {
    height: 30px;
    padding: 0 8px;
    font-size: 12px;
  }

  select:disabled {
    opacity: 0.45;
  }
</style>
