<!--
  L'arborescence du dossier ouvert, dans le menu latéral : les sous-dossiers se déplient, un document s'ouvre dans un
  onglet. Chaque ligne est un bouton : tout se fait au clavier (Tab, Entrée ou Espace).
-->
<script lang="ts">
  import { memeChemin, type Ligne } from '../arbre';
  import type { Dossier } from '../dossier.svelte.js';
  import { lieuCourt } from '../documents';

  interface Props {
    dossier: Dossier;
    /** Ouvre ce document dans un onglet. */
    ouvrirFichier: (chemin: string) => void;
    /** Le chemin du document de l'onglet affiché, pour le repérer dans l'arbre. */
    actuel: string | null;
  }

  let { dossier, ouvrirFichier, actuel }: Props = $props();
  /** La liste des derniers dossiers est dépliée. */
  let choix = $state(false);

  async function choisirRetenu(chemin: string) {
    choix = false;
    await dossier.ouvrirRetenu(chemin);
  }

  async function parcourir() {
    choix = false;
    await dossier.ouvrir();
  }

  /** Échap referme la liste sans rien changer. */
  function toucheChoix(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !choix) return;
    e.preventDefault();
    choix = false;
  }

  /** Où se trouve le dossier ouvert, sans son propre nom (il est déjà au-dessus). */
  const emplacement = $derived.by(() => {
    const chemin = dossier.racine?.chemin ?? '';
    const coupure = Math.max(chemin.lastIndexOf('\\'), chemin.lastIndexOf('/'));
    return coupure > 0 ? lieuCourt(chemin.slice(0, coupure)) : '';
  });

  /** Une clé stable par ligne. */
  function cle(ligne: Ligne): string {
    return ligne.type === 'entree' ? ligne.entree.chemin : `suite:${ligne.chemin}`;
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="selecteur" onkeydown={toucheChoix}>
  <div class="rangee">
    <button
      type="button"
      class="choisir"
      title={dossier.racine?.chemin ?? 'Choisir un dossier'}
      aria-expanded={choix}
      disabled={dossier.occupe}
      onclick={() => (choix = !choix)}
    >
      <span class="nom">{dossier.racine?.nom ?? 'Choisir un dossier'}</span>
      <span class="fleche" aria-hidden="true">▾</span>
    </button>
    {#if dossier.racine !== null}
      <button
        type="button"
        class="actualiser"
        title="Actualiser"
        aria-label="Actualiser le dossier"
        disabled={dossier.occupe}
        onclick={() => void dossier.actualiser()}
      >
        ↻
      </button>
    {/if}
  </div>
  {#if choix}
    <ul class="retenus">
      {#each dossier.retenus as retenu (retenu.chemin)}
        <li>
          <button type="button" title={retenu.chemin} onclick={() => void choisirRetenu(retenu.chemin)}>
            <span class="nom">{retenu.nom}</span>
            <span class="lieu">{lieuCourt(retenu.chemin)}</span>
          </button>
        </li>
      {/each}
      <li>
        <button type="button" class="parcourir" onclick={() => void parcourir()}>Parcourir…</button>
      </li>
    </ul>
  {/if}
</div>

{#if dossier.racine !== null}
  <p class="emplacement">{emplacement}</p>
  {#if dossier.lignes.length === 0}
    <p class="aucun">Aucun document Markdown ici.</p>
  {:else}
    <ul class="arbre">
      {#each dossier.lignes as ligne (cle(ligne))}
        <li style:--niveau={ligne.profondeur}>
          {#if ligne.type === 'suite'}
            <span class="suite">… d'autres éléments, non montrés</span>
          {:else if ligne.entree.genre === 'dossier'}
            <button
              type="button"
              class="ligne"
              aria-expanded={ligne.ouvert}
              title={ligne.entree.chemin}
              disabled={dossier.occupe && !ligne.ouvert}
              onclick={() => void dossier.basculer(ligne.entree.chemin)}
            >
              <span class="fleche" aria-hidden="true">{ligne.ouvert ? '▾' : '▸'}</span>
              <span class="nom">{ligne.entree.nom}</span>
            </button>
          {:else}
            <button
              type="button"
              class="ligne fichier"
              aria-current={memeChemin(actuel, ligne.entree.chemin) ? 'true' : undefined}
              title={ligne.entree.chemin}
              onclick={() => ouvrirFichier(ligne.entree.chemin)}
            >
              <span class="fleche" aria-hidden="true"></span>
              <span class="nom">{ligne.entree.nom}</span>
            </button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  <div class="actions">
    <button type="button" class="lien" disabled={dossier.occupe} onclick={() => void dossier.fermer()}>
      Fermer le dossier
    </button>
  </div>
{/if}

<style>
  .aucun {
    margin: 0;
    padding: 6px 20px 0;
    color: var(--texte-2);
    font-size: 12px;
  }

  .selecteur {
    padding: 4px 16px 0;
  }

  .rangee {
    display: flex;
    gap: 6px;
  }

  .choisir,
  .actualiser {
    height: 30px;
    border: 1px solid var(--ligne);
    background: var(--fond);
    color: var(--texte);
    font: 600 13px var(--police);
    cursor: pointer;
  }

  .choisir {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
    padding: 0 10px;
    text-align: left;
  }

  .actualiser {
    flex: none;
    width: 30px;
  }

  .choisir:hover:not(:disabled),
  .choisir:focus-visible,
  .actualiser:hover:not(:disabled),
  .actualiser:focus-visible {
    border-color: var(--bleu);
  }

  .choisir:disabled,
  .actualiser:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .retenus {
    margin: 4px 0 0;
    padding: 0;
    border: 1px solid var(--cyan);
    background: var(--fond);
    list-style: none;
  }

  .retenus button {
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

  .retenus button:hover,
  .retenus button:focus-visible {
    background: color-mix(in srgb, var(--cyan) 10%, transparent);
  }

  .retenus .parcourir {
    border-top: 1px solid var(--ligne);
    color: var(--cyan);
  }

  .emplacement {
    margin: 0;
    padding: 4px 16px 6px;
    color: var(--texte-2);
    font: 500 11px var(--police);
  }

  .nom,
  .lieu {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .lieu {
    color: var(--texte-2);
    font: 500 11px var(--police);
  }

  /* `minmax(0, 1fr)` : une colonne qui ne dépasse jamais le menu, pour que les noms trop longs se coupent par « … ». */
  .arbre {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1px;
    margin: 0;
    padding: 0 8px;
    list-style: none;
  }

  /* Le retrait grandit avec la profondeur : `--niveau` vient du gabarit (CSP : pas d'attribut style en dur). */
  .arbre li {
    padding-left: calc(var(--niveau, 0) * 14px);
  }

  .ligne {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    padding: 4px 8px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--texte);
    font: 500 13px var(--police);
    text-align: left;
    cursor: pointer;
  }

  .fichier {
    color: var(--texte-2);
  }

  .fleche {
    flex: none;
    width: 10px;
    color: var(--cyan);
    font-size: 10px;
  }

  .ligne:hover:not(:disabled),
  .ligne:focus-visible {
    border-color: var(--bleu);
    color: var(--texte);
  }

  .ligne:disabled {
    opacity: 0.6;
    cursor: default;
  }

  /* Le document de l'onglet affiché. */
  .ligne[aria-current='true'] {
    border-color: var(--cyan);
    background: color-mix(in srgb, var(--cyan) 12%, transparent);
    color: var(--cyan);
  }

  .suite {
    display: block;
    padding: 2px 8px 2px 24px;
    color: var(--texte-2);
    font-size: 11px;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
    padding: 8px 20px 0;
  }

  .lien {
    padding: 2px 0;
    border: 0;
    background: transparent;
    color: var(--texte-2);
    font: 500 11px var(--police);
    letter-spacing: 0.08em;
    text-decoration: underline;
    cursor: pointer;
  }

  .lien:hover:not(:disabled),
  .lien:focus-visible {
    color: var(--texte);
  }

  .lien:disabled {
    opacity: 0.5;
    cursor: default;
  }
</style>
