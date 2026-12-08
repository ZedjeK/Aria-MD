<!--
  L'éditeur : en haut la barre d'outils (la mise en forme Markdown : titres, gras, listes…), dessous le texte du
  document et son aperçu, en trois vues (Code, Aperçu, Double), avec ses actions, et à droite le Plan (les titres du
  document, cliquables), repliable. La page remplit la fenêtre, en largeur et en hauteur. Le fichier lui-même est géré
  côté Rust (boîtes « Ouvrir » et « Enregistrer sous », copie avant remplacement) : ici, seulement le texte. Un seul
  bouton orange : « Enregistrer », sur le panneau accentué.
-->
<script lang="ts">
  import { ASavoir, Bouton, Panneau, SousOnglets, ZoneDepot, type Outils } from 'aria-interface';
  import { onMount } from 'svelte';
  import { fractionDefilement, positionDeFraction } from '../lib/defilement';
  import { libelleFins, nomAffiche, nombreDeLignes, nombreDeMots } from '../lib/documents';
  import {
    appliquer as appliquerAction,
    blocDeCodeEn,
    continuerListe,
    indenter,
    raccourciVersAction,
    type Action,
    type Edition,
  } from '../lib/formatage';
  import { analyser } from '../lib/markdown';
  import { extraireTitres, ligneDuCurseur, titreCourant, type Titre } from '../lib/plan';
  import type { Session } from '../lib/session.svelte.js';
  import { appliquerDansZone, defilerVersPosition } from '../lib/zoneTexte';
  import Apercu from '../lib/composants/Apercu.svelte';
  import BarreOutils from '../lib/composants/BarreOutils.svelte';
  import PanneauPlan from '../lib/composants/PanneauPlan.svelte';

  interface Props {
    session: Session;
    outils: Outils;
    /** Prête la ligne d'état de la fenêtre à la session. */
    brancher: (signaler: Outils['signaler']) => void;
    /** Ouvrir et nouveau passent par l'appli : elle demande d'abord quoi faire des modifications en cours. */
    ouvrir: () => void;
    nouveau: () => void;
    /** Un fichier déposé sur la page. */
    deposer: (chemin: string) => void;
    /** Un dialogue de l'appli attend une réponse : les raccourcis clavier se taisent. */
    bloque: boolean;
  }

  let { session, outils, brancher, ouvrir, nouveau, deposer, bloque }: Props = $props();

  onMount(() => brancher(outils.signaler));

  /** Ctrl+S enregistre, Maj+Ctrl+S enregistre sous, Ctrl+O ouvre, Ctrl+N commence un document. */
  function raccourci(e: KeyboardEvent) {
    // Sous un dialogue, de l'appli ou du socle (mise à jour, assistant), rien ne doit se passer derrière.
    if (!e.ctrlKey || e.altKey || bloque || document.querySelector('[role="dialog"]')) return;
    const touche = e.key.toLowerCase();
    if (touche === 's') {
      e.preventDefault();
      void (e.shiftKey ? session.enregistrerSous() : session.enregistrer());
    } else if (touche === 'o') {
      e.preventDefault();
      ouvrir();
    } else if (touche === 'n') {
      e.preventDefault();
      nouveau();
    }
  }

  const vues = [
    { id: 'code', titre: 'Code' },
    { id: 'apercu', titre: 'Aperçu' },
    { id: 'double', titre: 'Double' },
  ];

  let zone = $state<HTMLTextAreaElement | null>(null);
  let cadreApercu = $state<HTMLDivElement | null>(null);
  /** « code », « apercu » ou « double ». */
  let vue = $state('double');
  let planOuvert = $state(true);
  /** Le plan garde sa recherche, ses replis et ses numéros quand on le masque. */
  let recherchePlan = $state('');
  let repliesPlan = $state<ReadonlySet<string>>(new Set());
  let numerotePlan = $state(false);
  /** La ligne du curseur, pour marquer le titre sous lequel on écrit. */
  let ligneCurseur = $state(0);
  /** Le texte que l'aperçu montre : il suit le texte avec un léger retard, pour ne pas ramer pendant la frappe. */
  let contenuApercu = $state('');

  let premierPassage = true;
  $effect(() => {
    const contenu = session.contenu;
    if (premierPassage) {
      premierPassage = false;
      contenuApercu = contenu;
      return;
    }
    const minuterie = setTimeout(() => {
      contenuApercu = contenu;
    }, 150);
    return () => clearTimeout(minuterie);
  });

  const titre = $derived(`${nomAffiche(session.nom)}${session.modifie ? ' · modifié' : ''}`);
  const lignes = $derived(nombreDeLignes(session.contenu));
  const mots = $derived(nombreDeMots(session.contenu));
  const titres = $derived(extraireTitres(session.contenu));
  const courant = $derived(titreCourant(titres, ligneCurseur));
  const blocs = $derived(vue === 'code' ? [] : analyser(contenuApercu));

  function suivreCurseur() {
    if (zone) ligneCurseur = ligneDuCurseur(zone.value, zone.selectionStart);
  }

  /** Une mise en forme, sur ce qui est sélectionné dans la zone. */
  function appliquer(action: Action) {
    if (!zone || session.occupe || vue === 'apercu') return;
    appliquerDansZone(zone, appliquerAction(action, zone.value, zone.selectionStart, zone.selectionEnd));
    suivreCurseur();
  }

  /** Un bloc de code dans le langage choisi : posé autour de la sélection, ou son langage change si le curseur est dedans. */
  function blocCodeEn(langage: string) {
    if (!zone || session.occupe || vue === 'apercu') return;
    appliquerDansZone(zone, blocDeCodeEn(langage, zone.value, zone.selectionStart, zone.selectionEnd));
    suivreCurseur();
  }

  // Le défilement lié : quand une vue défile, l'autre va à la même part du parcours. Un défilement fait par le code lui-même
  // ne doit pas rebondir sur l'autre vue : on ignore ses échos pendant un court moment.
  let silenceCode = 0;
  let silenceApercu = 0;

  function codeDefile() {
    if (vue !== 'double' || !zone || !cadreApercu || performance.now() < silenceCode) return;
    const part = fractionDefilement(zone.scrollTop, zone.scrollHeight, zone.clientHeight);
    const cible = positionDeFraction(part, cadreApercu.scrollHeight, cadreApercu.clientHeight);
    if (Math.abs(cible - cadreApercu.scrollTop) < 2) return;
    silenceApercu = performance.now() + 120;
    cadreApercu.scrollTop = cible;
  }

  function apercuDefile() {
    if (vue !== 'double' || !zone || !cadreApercu || performance.now() < silenceApercu) return;
    const part = fractionDefilement(cadreApercu.scrollTop, cadreApercu.scrollHeight, cadreApercu.clientHeight);
    const cible = positionDeFraction(part, zone.scrollHeight, zone.clientHeight);
    if (Math.abs(cible - zone.scrollTop) < 2) return;
    silenceCode = performance.now() + 120;
    zone.scrollTop = cible;
  }

  /** Un clic dans le plan : le curseur va au début du titre, et le code comme l'aperçu défilent jusque-là. */
  function aller(cible: Titre) {
    silenceCode = performance.now() + 200;
    silenceApercu = performance.now() + 200;
    if (zone && vue !== 'apercu') {
      zone.focus();
      zone.setSelectionRange(cible.debut, cible.debut);
      defilerVersPosition(zone, cible.debut);
    }
    if (cadreApercu && vue !== 'code') {
      const element = cadreApercu.querySelector(`:is(h1, h2, h3, h4, h5, h6)[data-ligne="${cible.ligne}"]`);
      if (element) {
        const decalage = element.getBoundingClientRect().top - cadreApercu.getBoundingClientRect().top;
        cadreApercu.scrollTop += decalage - 8;
      }
    }
    suivreCurseur();
  }

  /** Échap vient d'être pressé : le prochain Tab quitte la zone au lieu d'indenter (sans quoi le clavier y resterait pris). */
  let tabSort = false;

  function ecrire(edition: Edition) {
    if (!zone) return;
    appliquerDansZone(zone, edition);
    suivreCurseur();
  }

  function touche(e: KeyboardEvent) {
    if (e.isComposing) return;
    const action = raccourciVersAction(e);
    if (action !== null) {
      e.preventDefault();
      appliquer(action);
      return;
    }
    if (e.key === 'Shift') return;
    const sortir = tabSort;
    tabSort = e.key === 'Escape';
    if (!zone || session.occupe || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === 'Tab' && !sortir) {
      e.preventDefault();
      ecrire(indenter(zone.value, zone.selectionStart, zone.selectionEnd, e.shiftKey));
    } else if (e.key === 'Enter' && !e.shiftKey) {
      const suite = continuerListe(zone.value, zone.selectionStart, zone.selectionEnd);
      if (suite === null) return;
      e.preventDefault();
      ecrire(suite);
    }
  }

  function saisie(e: Event & { currentTarget: HTMLTextAreaElement }) {
    session.changer(e.currentTarget.value);
    suivreCurseur();
  }
</script>

<svelte:window onkeydown={raccourci} />

<!-- Le chemin en haut de la fenêtre dit déjà où l'on est : le titre ne reste que pour les lecteurs d'écran. -->
<h1 class="hors-ecran">Éditeur</h1>

<div class="editeur">
  {#if session.melange}
    <ASavoir>Ce fichier mélange des fins de ligne (LF et CRLF) : elles seront unifiées à l'enregistrement.</ASavoir>
  {/if}

  <ZoneDepot texte="Dépose ton fichier Markdown pour l’ouvrir" deposer={(chemins) => chemins[0] && deposer(chemins[0])}>
    <BarreOutils {appliquer} {blocCodeEn} desactive={vue === 'apercu'} />

    <div class="espace" class:sans-plan={!planOuvert}>
      <Panneau {titre} accentue>
        <div class="entete-vues">
          <SousOnglets onglets={vues} bind:actif={vue} />
          <Bouton genre="discret" petit onclick={() => (planOuvert = !planOuvert)}>
            {planOuvert ? 'Masquer le plan' : 'Afficher le plan'}
          </Bouton>
        </div>

        <div class="cadre-vues">
          <div class="vues" data-vue={vue}>
            <textarea
              class="code"
              class:cache={vue === 'apercu'}
              aria-label="Contenu du document"
              aria-describedby="aide-tab"
              spellcheck="false"
              readonly={session.occupe}
              value={session.contenu}
              bind:this={zone}
              oninput={saisie}
              onkeydown={touche}
              onblur={() => (tabSort = false)}
              onkeyup={suivreCurseur}
              onclick={suivreCurseur}
              onfocus={suivreCurseur}
              onscroll={codeDefile}
            ></textarea>
            <div class="cadre-apercu" class:cache={vue === 'code'} bind:this={cadreApercu} onscroll={apercuDefile}>
              <Apercu {blocs} />
            </div>
          </div>
        </div>

        <p id="aide-tab" class="hors-ecran">Tab indente. Échap puis Tab pour quitter la zone de texte.</p>

        <div class="pied">
          <p class="infos code discret">
            {mots}
            {mots > 1 ? 'mots' : 'mot'} · {lignes}
            {lignes > 1 ? 'lignes' : 'ligne'} · {libelleFins(session.finsDeLigne)}{session.chemin ? ` · ${session.chemin}` : ''}
          </p>
          <div class="actions">
            <Bouton genre="discret" desactive={session.occupe} onclick={nouveau}>Nouveau</Bouton>
            <Bouton desactive={session.occupe} onclick={ouvrir}>Ouvrir</Bouton>
            <Bouton desactive={session.occupe} onclick={() => void session.enregistrerSous()}>Enregistrer sous</Bouton>
            <Bouton genre="principal" desactive={session.occupe} onclick={() => void session.enregistrer()}>
              Enregistrer
            </Bouton>
          </div>
        </div>
      </Panneau>

      {#if planOuvert}
        <aside class="plan" aria-label="Plan du document">
          <Panneau titre="Plan">
            <div class="liste">
              <PanneauPlan
                {titres}
                {courant}
                {aller}
                bind:recherche={recherchePlan}
                bind:replies={repliesPlan}
                bind:numerote={numerotePlan}
              />
            </div>
          </Panneau>
        </aside>
      {/if}
    </div>
  </ZoneDepot>
</div>

<style>
  /*
    La page est déclarée pleine au socle (toute la largeur). Ici on resserre ses marges, pour cette page seule (elle se
    reconnaît à .editeur) : la hauteur va au texte.
  */
  :global(main .page:has(> .editeur)) {
    gap: 8px;
    padding: 4px 16px 8px;
  }

  .hors-ecran {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* Toute la hauteur libre ; sous ce plancher, la page défile plutôt que d'écraser le texte. */
  .editeur {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    gap: 8px;
    min-height: 480px;
  }

  .editeur > :global(.zone) {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 10px;
    min-height: 0;
  }

  .espace {
    display: grid;
    flex: 1;
    grid-template-columns: minmax(0, 1fr) clamp(230px, 20%, 340px);
    grid-template-rows: minmax(0, 1fr);
    gap: 12px;
    min-height: 0;
  }

  .espace.sans-plan {
    grid-template-columns: minmax(0, 1fr);
  }

  .plan {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  /* Les deux panneaux prennent toute la hauteur, et leur contenu se partage ce qui reste. */
  .espace > :global(.panneau),
  .plan > :global(.panneau) {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .espace :global(.panneau > .dedans) {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    padding: 12px 14px;
  }

  .liste {
    flex: 1;
    min-height: 0;
    overflow: hidden auto;
  }

  .entete-vues {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 10px;
  }

  .cadre-vues {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    container-type: inline-size;
  }

  /* Une vue seule remplit la place ; en vue Double, le code et l'aperçu sont l'un sous l'autre, ou côte à côte si la zone est large. */
  .vues {
    display: grid;
    flex: 1;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 12px;
    min-height: 0;
  }

  .vues[data-vue='double'] {
    grid-template-rows: repeat(2, minmax(0, 1fr));
  }

  @container (min-width: 900px) {
    .vues[data-vue='double'] {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-template-rows: minmax(0, 1fr);
    }
  }

  .cache {
    display: none;
  }

  textarea {
    display: block;
    width: 100%;
    height: 100%;
    padding: 12px 14px;
    border: 1px solid var(--ligne);
    background: var(--fond);
    color: var(--texte);
    font-size: 14px;
    line-height: 1.6;
    resize: none;
    tab-size: 4;
  }

  .cadre-apercu {
    height: 100%;
    min-height: 0;
    padding: 14px 20px;
    overflow-y: auto;
    border: 1px solid var(--ligne);
    background: var(--fond);
  }

  .pied {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
    margin-top: 10px;
  }

  .infos {
    min-width: 0;
    margin: 0;
    font-size: 12px;
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 12px;
    margin-left: auto;
  }
</style>
