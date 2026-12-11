<!--
  La barre d'outils de l'éditeur, en haut comme le ruban d'un traitement de texte, mais fine : une seule rangée de petits
  boutons plats, rangés en groupes séparés par un trait (titres, mise en forme, listes, blocs, insertions). Les noms des
  groupes ne s'écrivent plus : ils restent pour les lecteurs d'écran, et chaque bouton dit ce qu'il fait et son raccourci
  dans son infobulle. La liste des langages se pose juste après le bloc de code. Chacun agit sur la sélection, ou sur le mot
  ou la ligne du curseur. Quand la fenêtre est étroite, les groupes passent à la ligne.
-->
<script lang="ts">
  import type { Action } from '../formatage';
  import { ACTIONS_AVEC_ICONE, GROUPES, LANGAGES_DE_BLOC, infobulle } from '../outils';
  import IconeOutil from './IconeOutil.svelte';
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
        {#each groupe.outils as outil (outil.action)}
          <Outil titre={infobulle(outil)} apparence={outil.apparence} {desactive} onclick={() => appliquer(outil.action)}>
            {#if ACTIONS_AVEC_ICONE.has(outil.action)}
              <IconeOutil action={outil.action} />
            {:else}
              {outil.symbole}
            {/if}
          </Outil>
        {/each}
        {#if groupe.avecLangages}
          <select
            aria-label="Bloc de code par langage"
            title="Pose un bloc de code dans le langage choisi. Dans un bloc, change son langage sans toucher au code."
            disabled={desactive}
            onchange={choisir}
          >
            <option value={INTITULE}>Langage…</option>
            {#each LANGAGES_DE_BLOC as { libelle, langage } (langage)}
              <option value={langage}>{libelle}</option>
            {/each}
          </select>
        {/if}
      </div>
    {/each}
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
    align-items: center;
    gap: 4px 10px;
    padding: 6px 12px;
    clip-path: var(--coins);
    background: var(--panneau);
  }

  /* Un trait fin sépare chaque groupe du suivant, à la hauteur des boutons. */
  .groupe {
    display: flex;
    align-items: center;
    gap: 2px;
    padding-right: 10px;
    border-right: 1px solid var(--ligne);
  }

  .groupe:last-child {
    padding-right: 0;
    border-right: 0;
  }

  select {
    height: 28px;
    margin-left: 4px;
    padding: 0 6px;
    font-size: 12px;
  }

  select:disabled {
    opacity: 0.4;
  }
</style>
