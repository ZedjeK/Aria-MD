<!--
  La barre des onglets, en haut de l'éditeur : un onglet par document ouvert, avec un point quand il a des modifications
  non enregistrées, une croix pour le fermer et un « + » pour en commencer un nouveau. Au clavier : flèches gauche et
  droite (Début, Fin) passent d'un onglet à l'autre, Suppr le ferme ; Ctrl+Tab, Ctrl+W et Ctrl+N marchent depuis la page.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import { dernierDossier, nomAffiche } from '../documents';
  import { MAX_ONGLETS, type Onglets } from '../onglets.svelte.js';
  import type { Session } from '../session.svelte.js';

  interface Props {
    onglets: Onglets;
    /** Regarder cet onglet. */
    activer: (id: number) => void;
    /** Fermer cet onglet : l'appli demande d'abord quoi faire de ses modifications. */
    fermer: (session: Session) => void;
    nouveau: () => void;
  }

  let { onglets, activer, fermer, nouveau }: Props = $props();

  const pleine = $derived(onglets.liste.length >= MAX_ONGLETS);

  /** Le nom de l'onglet ; deux fichiers de même nom se distinguent par leur dossier (« README.md · Travail »). */
  function libelle(session: Session): string {
    const nom = nomAffiche(session.nom);
    if (session.chemin === null) return nom;
    const doublon = onglets.liste.some((s) => s.id !== session.id && s.chemin !== null && nomAffiche(s.nom) === nom);
    const dossier = doublon ? dernierDossier(session.chemin) : '';
    return dossier === '' ? nom : `${nom} · ${dossier}`;
  }

  /** Donne le focus à l'onglet actif, une fois la page à jour. */
  async function focaliserActif() {
    await tick();
    document.getElementById(`onglet-${onglets.actif.id}`)?.focus();
  }

  function aller(e: KeyboardEvent, session: Session) {
    const liste = onglets.liste;
    const place = liste.findIndex((s) => s.id === session.id);
    let cible: Session | undefined;
    if (e.key === 'ArrowRight') cible = liste[(place + 1) % liste.length];
    else if (e.key === 'ArrowLeft') cible = liste[(place - 1 + liste.length) % liste.length];
    else if (e.key === 'Home') cible = liste[0];
    else if (e.key === 'End') cible = liste[liste.length - 1];
    else if (e.key === 'Delete') {
      e.preventDefault();
      fermer(session);
      return;
    } else return;
    e.preventDefault();
    if (cible) {
      activer(cible.id);
      void focaliserActif();
    }
  }

  /** Clic du milieu : ferme l'onglet, comme dans un navigateur. */
  function clicAuxiliaire(e: MouseEvent, session: Session) {
    if (e.button !== 1) return;
    e.preventDefault();
    fermer(session);
  }
</script>

<div class="barre">
  <div class="onglets" role="tablist" aria-label="Documents ouverts">
    {#each onglets.liste as session (session.id)}
      {@const actif = session.id === onglets.actif.id}
      <div class="onglet" class:actif role="presentation">
        <button
          type="button"
          role="tab"
          id={`onglet-${session.id}`}
          aria-selected={actif}
          aria-controls="panneau-onglet"
          tabindex={actif ? 0 : -1}
          title={session.chemin ?? nomAffiche(session.nom)}
          onclick={() => activer(session.id)}
          onkeydown={(e) => aller(e, session)}
          onauxclick={(e) => clicAuxiliaire(e, session)}
        >
          <span class="nom">{libelle(session)}</span>
          {#if session.modifie}
            <span class="point" role="img" aria-label="modifié">●</span>
          {/if}
        </button>
        <button
          type="button"
          class="fermer"
          aria-label={`Fermer ${libelle(session)}`}
          title="Fermer (Ctrl+W)"
          onclick={() => fermer(session)}
        >
          ×
        </button>
      </div>
    {/each}
  </div>
  <button
    type="button"
    class="nouveau"
    aria-label="Nouvel onglet"
    title={pleine ? `${MAX_ONGLETS} onglets au plus` : 'Nouveau document (Ctrl+N)'}
    disabled={pleine}
    onclick={nouveau}
  >
    +
  </button>
</div>

<style>
  .barre {
    display: flex;
    align-items: stretch;
    gap: 6px;
    min-width: 0;
    border-bottom: 1px solid var(--ligne);
  }

  .onglets {
    display: flex;
    flex: 1;
    min-width: 0;
    overflow-x: auto;
  }

  .onglet {
    display: flex;
    flex: none;
    align-items: stretch;
    max-width: 220px;
    border: 1px solid transparent;
    border-bottom: 0;
    color: var(--texte-2);
  }

  .onglet.actif {
    border-color: var(--ligne);
    border-bottom: 2px solid var(--cyan);
    background: color-mix(in srgb, var(--cyan) 10%, transparent);
    color: var(--texte);
  }

  button {
    border: 0;
    background: transparent;
    color: inherit;
    font: 500 12px var(--police);
    cursor: pointer;
  }

  [role='tab'] {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding: 8px 4px 8px 12px;
  }

  .nom {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .point {
    flex: none;
    color: var(--ambre);
    font-size: 9px;
  }

  .fermer,
  .nouveau {
    padding: 0 8px;
    font-size: 16px;
    line-height: 1;
  }

  .nouveau {
    flex: none;
    padding: 0 12px;
  }

  button:hover,
  button:focus-visible {
    color: var(--cyan);
  }

  button:disabled {
    opacity: 0.4;
    cursor: default;
  }
</style>
