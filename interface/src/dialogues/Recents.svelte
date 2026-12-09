<!--
  Les derniers fichiers ouverts ou enregistrés (vingt au plus) : leur dossier, leur date, et un filtre par nom ou dossier.
  Un clic rouvre le fichier dans un onglet. La liste est tenue par Rust : « Vider la liste » ne touche pas aux fichiers.
-->
<script lang="ts">
  import { Bouton, Dialogue } from 'aria-interface';
  import type { RecentAffiche } from '../lib/api';
  import { lieuCourt, quandRecent } from '../lib/documents';

  interface Props {
    liste: readonly RecentAffiche[];
    ouvrir: (chemin: string) => void;
    vider: () => void;
    fermer: () => void;
  }

  let { liste, ouvrir, vider, fermer }: Props = $props();
  let filtre = $state('');

  const maintenant = new Date();
  const visibles = $derived(
    liste.filter((f) => `${f.nom} ${f.dossier}`.toLowerCase().includes(filtre.trim().toLowerCase())),
  );
</script>

<Dialogue titre="Fichiers récents" {fermer}>
  {#if liste.length === 0}
    <p class="vide">Aucun fichier pour l'instant.</p>
  {:else}
    <input
      type="search"
      placeholder="Filtrer par nom ou dossier"
      aria-label="Filtrer les fichiers récents"
      bind:value={filtre}
    />
    {#if visibles.length === 0}
      <p class="vide">Aucun fichier ne correspond.</p>
    {:else}
      <ul>
        {#each visibles as fichier (fichier.chemin)}
          <li>
            <button type="button" title={fichier.chemin} onclick={() => ouvrir(fichier.chemin)}>
              <span class="nom">{fichier.nom}</span>
              <span class="quand code">{quandRecent(fichier.date, maintenant)}</span>
              <span class="lieu">{lieuCourt(fichier.dossier)}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
  {#snippet pied()}
    {#if liste.length > 0}
      <Bouton genre="discret" onclick={vider}>Vider la liste</Bouton>
    {/if}
    <Bouton onclick={fermer}>Fermer</Bouton>
  {/snippet}
</Dialogue>

<style>
  input {
    width: 100%;
  }

  .vide {
    margin: 0;
    color: var(--texte-2);
  }

  ul {
    max-height: 50vh;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    border: 1px solid var(--ligne);
    list-style: none;
  }

  li + li {
    border-top: 1px solid var(--ligne);
  }

  /* Le nom et la date sur une ligne, le dossier en petit dessous. */
  button {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 2px 12px;
    width: 100%;
    padding: 8px 12px;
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

  .nom {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .quand,
  .lieu {
    color: var(--texte-2);
    font-size: 11px;
  }

  .lieu {
    grid-column: 1 / -1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
