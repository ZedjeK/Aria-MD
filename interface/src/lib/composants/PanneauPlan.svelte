<!--
  Le Plan, à droite de l'éditeur : les titres du document, le glossaire du texte. Des lignes verticales montrent leur
  niveau, avec ou sans numéros (1, 1.1, 1.2…), et un titre qui a des sous-titres se replie. Une recherche filtre les titres
  (sans tenir compte des majuscules ni des accents). Un clic sur un titre place le curseur dessus ; celui sous lequel se
  trouve le curseur est marqué. Ce qui est recherché, replié et numéroté reste quand on masque le plan : l'état vit dans
  l'éditeur.
-->
<script lang="ts">
  import {
    aDesSousTitres,
    cleDeTitre,
    clesJusquAuNiveau,
    clesRepliables,
    indicesVisibles,
    niveauAllume,
    numeros as numerosDe,
    type Titre,
  } from '../plan';

  interface Props {
    titres: Titre[];
    /** L'indice du titre sous le curseur dans `titres` ; -1 avant le premier titre. */
    courant: number;
    aller: (titre: Titre) => void;
    recherche: string;
    /** Les clés (`cleDeTitre`) des titres repliés. */
    replies: ReadonlySet<string>;
    numerote: boolean;
  }

  let {
    titres,
    courant,
    aller,
    recherche = $bindable(),
    replies = $bindable(),
    numerote = $bindable(),
  }: Props = $props();

  const enRecherche = $derived(recherche.trim() !== '');
  const visibles = $derived(indicesVisibles(titres, replies, recherche));
  const numeros = $derived(numerote ? numerosDe(titres) : []);
  /** Le titre du plan qui contient le curseur : lui-même s'il est visible, sinon le plus proche titre visible au-dessus. */
  const marque = $derived(visibles.filter((i) => i <= courant).pop() ?? -1);

  /** Les niveaux proposés d'un geste : le plan se replie pour ne montrer que les titres jusque-là. */
  const NIVEAUX = [1, 2, 3, 4, 5, 6];
  const allume = $derived(enRecherche ? null : niveauAllume(titres, replies));
  /** Le niveau le plus haut du document : un plan qui commence au H2 n'est pas décalé pour rien. */
  const racine = $derived(titres.reduce((min, t) => Math.min(min, t.niveau), 6));

  function jusquAuNiveau(niveau: number) {
    replies = new Set(clesJusquAuNiveau(titres, niveau));
  }

  function basculer(indice: number) {
    const cle = cleDeTitre(titres, indice);
    const suite = new Set(replies);
    if (!suite.delete(cle)) suite.add(cle);
    replies = suite;
  }
</script>

{#if titres.length === 0}
  <p class="vide">Aucun titre pour l'instant. Écris « # Titre », ou utilise les boutons H1 à H6 de la barre d'outils.</p>
{:else}
  <div class="outils">
    <div class="tete">
      <span class="compte-titres code">{titres.length} titre{titres.length > 1 ? 's' : ''}</span>
      <button
        type="button"
        class="icone"
        title="Tout replier"
        aria-label="Tout replier"
        disabled={enRecherche}
        onclick={() => (replies = new Set(clesRepliables(titres)))}
      >
        <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 7l4-4 4 4M3 11l4-4 4 4" /></svg>
      </button>
      <button
        type="button"
        class="icone"
        title="Tout déplier"
        aria-label="Tout déplier"
        disabled={enRecherche}
        onclick={() => (replies = new Set())}
      >
        <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 3l4 4 4-4M3 7l4 4 4-4" /></svg>
      </button>
    </div>
    <input type="search" placeholder="Chercher un titre" aria-label="Chercher un titre" bind:value={recherche} />
    <div>
      <span class="intitule" aria-hidden="true">Afficher jusqu'à</span>
      <div class="niveaux" role="group" aria-label="Montrer les titres jusqu'au niveau">
        {#each NIVEAUX as niveau (niveau)}
          <button
            type="button"
            class="niveau"
            disabled={enRecherche}
            aria-pressed={allume === niveau}
            title={`Montrer les titres jusqu'au niveau ${niveau} (${'#'.repeat(niveau)})`}
            onclick={() => jusquAuNiveau(niveau)}
          >
            H{niveau}
          </button>
        {/each}
      </div>
    </div>
    <label class="numeros">Numéroter les titres <input type="checkbox" bind:checked={numerote} /></label>
  </div>

  {#if enRecherche}
    <p class="compte" role="status">
      {visibles.length === 0
        ? 'Aucun titre ne contient ces lettres.'
        : `${visibles.length} titre${visibles.length > 1 ? 's' : ''} sur ${titres.length}`}
    </p>
  {/if}

  <nav aria-label="Plan du document">
    <ul>
      {#each visibles as i (titres[i]?.debut)}
        {@const titre = titres[i]}
        {#if titre}
          {@const repliable = !enRecherche && aDesSousTitres(titres, i)}
          {@const replie = repliable && replies.has(cleDeTitre(titres, i))}
          <li class:courant={i === courant} class:dedans={i === marque && i !== courant}>
            {#each { length: enRecherche ? 0 : titre.niveau - racine } as _, profondeur (profondeur)}
              <span class="guide" aria-hidden="true"></span>
            {/each}
            {#if repliable}
              <button
                type="button"
                class="pli"
                class:ouvert={!replie}
                aria-expanded={!replie}
                aria-label={`${replie ? 'Déplier' : 'Replier'} ${titre.texte}`}
                onmousedown={(e) => e.preventDefault()}
                onclick={() => basculer(i)}
              >
                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2l4 4-4 4" /></svg>
              </button>
            {:else}
              <span class="pli feuille" aria-hidden="true"></span>
            {/if}
            <button
              type="button"
              class="titre n{titre.niveau}"
              aria-current={i === courant ? 'location' : undefined}
              onmousedown={(e) => e.preventDefault()}
              onclick={() => aller(titre)}
            >
              {#if numerote}<span class="numero">{numeros[i]}</span>{/if}
              <span class="texte">{titre.texte}</span>
            </button>
            <span class="etiquette code" aria-hidden="true">H{titre.niveau}</span>
          </li>
        {/if}
      {/each}
    </ul>
  </nav>
{/if}

<style>
  .vide {
    margin: 14px 0 0;
    color: var(--texte-2);
  }

  .outils {
    display: grid;
    gap: 10px;
    margin-top: 2px;
  }

  .tete {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .compte-titres {
    margin-right: auto;
    color: var(--texte-2);
    font-size: 11px;
  }

  svg {
    display: block;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.8;
  }

  .icone {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 1px solid var(--ligne);
    background: transparent;
    color: var(--texte);
    cursor: pointer;
  }

  .icone svg {
    width: 14px;
    height: 14px;
  }

  input[type='search'] {
    width: 100%;
  }

  .intitule {
    display: block;
    margin-bottom: 4px;
    color: var(--texte-2);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }

  /* Les six niveaux en boutons accolés : celui qui est montré est plein. */
  .niveaux {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    border: 1px solid var(--ligne);
  }

  .niveau {
    height: 28px;
    padding: 0;
    border: 0;
    border-right: 1px solid var(--ligne);
    background: transparent;
    color: var(--texte-2);
    font: 700 11px var(--police);
    cursor: pointer;
  }

  .niveau:last-child {
    border-right: 0;
  }

  .niveau:hover:not(:disabled),
  .niveau:focus-visible {
    color: var(--texte);
  }

  .niveau[aria-pressed='true'] {
    background: var(--cyan);
    color: var(--fond);
  }

  .niveau:disabled,
  .icone:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .numeros {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    color: var(--texte-2);
    font-size: 12px;
    cursor: pointer;
  }

  .compte {
    margin: 8px 0 0;
    color: var(--texte-2);
    font-size: 12px;
  }

  ul {
    margin: 10px 0 0;
    padding: 6px 0 0;
    border-top: 1px solid var(--ligne);
    list-style: none;
  }

  li {
    display: flex;
    align-items: stretch;
    min-height: 30px;
    border-left: 3px solid transparent;
  }

  li:hover {
    background: color-mix(in srgb, var(--cyan) 6%, transparent);
  }

  /* Une ligne verticale par niveau au-dessus du titre : la hiérarchie se lit d'un coup d'œil. */
  .guide {
    flex: none;
    width: 7px;
    margin-left: 8px;
    border-left: 1px solid color-mix(in srgb, var(--bleu) 45%, transparent);
  }

  .pli {
    display: grid;
    flex: none;
    place-items: center;
    width: 20px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--cyan);
  }

  button.pli {
    cursor: pointer;
  }

  button.pli svg {
    width: 12px;
    height: 12px;
    stroke-width: 2;
    transition: transform 0.15s;
  }

  button.pli.ouvert svg {
    transform: rotate(90deg);
  }

  .feuille::before {
    content: '';
    width: 5px;
    height: 5px;
    background: var(--bleu);
    transform: rotate(45deg);
  }

  .titre {
    display: flex;
    flex: 1;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
    padding: 5px 4px;
    border: 0;
    background: none;
    color: var(--texte);
    cursor: pointer;
    font: inherit;
    line-height: 1.35;
    text-align: left;
  }

  .titre:focus-visible {
    background: color-mix(in srgb, var(--cyan) 10%, transparent);
  }

  .n1 {
    color: #fff;
    font-weight: 700;
  }

  .n2 {
    font-size: 13px;
    font-weight: 600;
  }

  .n3 {
    font-size: 12.5px;
  }

  .n4,
  .n5,
  .n6 {
    color: var(--texte-2);
    font-size: 12px;
  }

  .texte {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .numero {
    flex: none;
    color: var(--cyan);
    font-family: var(--police-code);
    font-size: 11px;
  }

  .etiquette {
    flex: none;
    align-self: center;
    margin-right: 4px;
    padding: 0 4px;
    border: 1px solid var(--ligne);
    color: var(--texte-2);
    font-size: 9px;
  }

  li.courant {
    border-left-color: var(--cyan);
    background: color-mix(in srgb, var(--cyan) 12%, transparent);
  }

  /* Le curseur est dans un titre replié : son plus proche titre visible est marqué, plus discrètement. */
  li.dedans {
    border-left-color: var(--bleu);
  }
</style>
