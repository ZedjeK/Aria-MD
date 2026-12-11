<!--
  Aria MD, posée sur la fenêtre du socle (Fenetre) : menu latéral, barre de titre, décor, bandeau de mise à jour,
  Journal, Paramètres et assistant viennent de lui. L'appli donne son logo, sa page « Éditeur » (pleine : toute la largeur de la
  fenêtre), sa pastille « Document », son fond animé, et décide du sort des modifications non enregistrées. Les documents
  sont ouverts dans des onglets : un fichier s'ouvre dans un onglet, et seule la fermeture d'un onglet modifié, ou de la
  fenêtre, pose la question des modifications.
-->
<script lang="ts">
  import {
    Fenetre,
    choisirFichiers,
    ecouterFichiers,
    enregistrerReglages,
    fichiersOuverts,
    lireReglages,
    messageErreur,
    quitter,
    type Famille,
    type Outils,
    type Pastille,
  } from 'aria-interface';
  import { onMount } from 'svelte';
  import DialogueBrouillon from './dialogues/Brouillon.svelte';
  import DialogueModifications from './dialogues/Modifications.svelte';
  import DialogueRecents from './dialogues/Recents.svelte';
  import {
    ecouterApercuFerme,
    ecouterApercuLien,
    ecouterFermeture,
    effacerBrouillon,
    lireBrouillons,
    reglerTailleMinimale,
    resoudreLien,
    type BrouillonRetrouve,
  } from './lib/api';
  import { Affichage } from './lib/affichage.svelte.js';
  import { ApercuDetache } from './lib/apercuDetache.svelte.js';
  import ArbreDossier from './lib/composants/ArbreDossier.svelte';
  import BarreOnglets from './lib/composants/BarreOnglets.svelte';
  import { Dossier } from './lib/dossier.svelte.js';
  import { FILTRES, brouillonUtile, detailDocument, nomAffiche, tonDocument } from './lib/documents';
  import { motifMarkdown } from './lib/motif';
  import { MAX_ONGLETS, Onglets } from './lib/onglets.svelte.js';
  import { Recents } from './lib/recents.svelte.js';
  import { Session } from './lib/session.svelte.js';
  import logo from './logo.svg';
  import Editeur from './pages/Editeur.svelte';

  /** Ce qui attend la décision de l'utilisateur sur des modifications non enregistrées : fermer un onglet, ou la fenêtre. */
  type Suite = { genre: 'onglet'; id: number } | { genre: 'fermer' };

  const familles: Famille[] = [{ titre: 'Travail', pages: [{ id: 'editeur', titre: 'Éditeur', pleine: true, serree: true }] }];

  let suite = $state<Suite | null>(null);
  /** À la fermeture de la fenêtre : les onglets dont l'utilisateur a choisi de perdre les modifications. */
  let abandonnes = $state.raw<ReadonlySet<number>>(new Set());
  /** Les brouillons laissés par un arrêt avant l'enregistrement, proposés au lancement un par un. */
  let brouillonsRetrouves = $state.raw<readonly BrouillonRetrouve[]>([]);
  const brouillonRetrouve = $derived(brouillonsRetrouves[0] ?? null);
  /** Des fichiers venus de l'Explorateur pendant qu'un brouillon attendait une réponse. */
  let fichiersEnAttente: string[] = [];
  /** La fenêtre « Ouvrir » est affichée : une seule à la fois. */
  let fenetreOuvrir = false;

  // La ligne d'état est celle de la fenêtre du socle : la page la prête à la session. Un message arrivé avant attend.
  let ligne: Outils['signaler'] | null = null;
  let message: [string, boolean] | null = null;
  function signaler(texte: string, erreur = false) {
    if (ligne) ligne(texte, erreur);
    else message = [texte, erreur];
  }
  function brancher(nouvelle: Outils['signaler']) {
    ligne = nouvelle;
    if (message) {
      nouvelle(...message);
      message = null;
    }
  }

  // Les fichiers récents, tenus par Rust : relus chaque fois qu'un fichier est ouvert ou enregistré sous un nom.
  const recents = new Recents(signaler);
  // Le dossier ouvert et son arborescence : Rust seul lit le disque, et n'ouvre que ce qui est dans ce dossier.
  const dossier = new Dossier(signaler);
  /** La fenêtre des fichiers récents est ouverte. */
  let recentsOuverts = $state(false);
  // Les documents ouverts : ils vivent ici, pour que la page puisse changer sans les perdre.
  // Ce que l'éditeur montre autour du texte : il vit ici, comme les documents, pour que le menu et la page le partagent.
  const affichage = new Affichage();
  // Un onglet neuf s'ouvre dans la vue que l'utilisateur a choisie en dernier.
  const onglets = new Onglets((id) => {
    const session = new Session(id, signaler, () => void recents.charger());
    session.vueRetenue.vue = affichage.vue;
    return session;
  });
  // La plus petite taille de la fenêtre suit les panneaux affichés, une fois le choix gardé relu : avant, elle
  // s'agrandirait pour des panneaux que l'utilisateur avait repliés.
  let affichageRelu = $state(false);
  $effect(() => {
    if (!affichageRelu) return;
    reglerTailleMinimale(affichage.plan, affichage.raccourcis).catch((e: unknown) => signaler(messageErreur(e), true));
  });
  // La fenêtre d'aperçu détachée : son état vit ici, la page « Éditeur » est détruite à chaque changement d'onglet.
  const apercu = new ApercuDetache(signaler);

  /** L'onglet dont les modifications attendent une réponse : celui qu'on ferme, ou le premier modifié à la fermeture de la fenêtre. */
  const cible = $derived.by(() => {
    if (suite === null) return null;
    if (suite.genre === 'onglet') {
      const id = suite.id;
      return onglets.liste.find((s) => s.id === id) ?? null;
    }
    return onglets.modifies.find((s) => !abandonnes.has(s.id)) ?? null;
  });

  /**
   * Garde dans les réglages ce que l'éditeur montre (Plan, barre d'outils, largeur du Plan). Le choix est écrit dans
   * les réglages de la fenêtre elle-même (et non dans une relecture du fichier) : la page Paramètres enregistre ces
   * mêmes réglages en entier, elle effacerait sinon le choix avec sa copie plus ancienne.
   */
  async function garderAffichage(outils: Outils) {
    const reglages = outils.reglages;
    if (reglages === null) return;
    reglages.appli['affichage'] = affichage.instantane();
    try {
      await enregistrerReglages($state.snapshot(reglages));
    } catch (e) {
      signaler(`Le choix d'affichage n'a pas pu être gardé : ${messageErreur(e)}`, true);
    }
  }

  /** Replie ou rouvre le Plan ou la barre d'outils, et garde le choix. */
  async function changerAffichage(quoi: 'plan' | 'raccourcis', outils: Outils) {
    if (quoi === 'plan') affichage.basculerPlan();
    else affichage.basculerRaccourcis();
    await garderAffichage(outils);
  }

  const pastilles: Pastille[] = $derived([
    {
      nom: 'Document',
      detail: detailDocument(onglets.actif.nom, onglets.actif.modifie),
      ton: tonDocument(onglets.actif.nom, onglets.actif.modifie),
    },
  ]);

  onMount(() => {
    void (async () => {
      void recents.charger();
      void dossier.chargerRetenus();
      try {
        affichage.charger((await lireReglages()).appli);
      } catch (e) {
        signaler(`Le choix d'affichage n'a pas pu être relu : ${messageErreur(e)}`, true);
      }
      // Le premier onglet est né avant la relecture des réglages : il prend lui aussi la vue retenue (la page n'est montrée
      // qu'ensuite, voir `affichageRelu`, donc elle ne l'a pas encore lue).
      for (const ouvert of onglets.liste) ouvert.vueRetenue.vue = affichage.vue;
      affichageRelu = true;
      try {
        const trouves = await lireBrouillons();
        // Un texte tout effacé ne vaut pas d'être proposé : son brouillon s'en va sans bruit.
        await Promise.all(trouves.filter((b) => !brouillonUtile(b.contenu)).map((b) => effacerBrouillon(b.id)));
        brouillonsRetrouves = trouves.filter((b) => brouillonUtile(b.contenu));
      } catch (e) {
        signaler(`Les brouillons n'ont pas pu être lus : ${messageErreur(e)}`, true);
      }
      try {
        venuDeWindows(await fichiersOuverts());
      } catch (e) {
        signaler(messageErreur(e), true);
      }
    })();
    // La fenêtre voulait se fermer avec des modifications non enregistrées : Rust l'a retenue et nous le dit.
    const arretFermeture = ecouterFermeture(() => {
      abandonnes = new Set();
      void continuerFermeture();
    });
    const arretApercu = ecouterApercuFerme(() => apercu.ferme());
    // Un lien cliqué dans la fenêtre d'aperçu se suit comme un lien de l'aperçu d'ici, depuis l'onglet qu'elle montre.
    const arretLiens = ecouterApercuLien(({ onglet, lien }) => {
      const source = onglets.liste.find((s) => s.id === onglet);
      if (source) void ouvrirLien(source, lien);
    });
    // Un fichier ouvert depuis l'Explorateur pendant que l'appli tourne.
    const arretFichiers = ecouterFichiers('fichiers-ouverts', venuDeWindows);
    return () => {
      void arretFermeture.then((f) => f());
      void arretFichiers.then((f) => f());
      void arretApercu.then((f) => f());
      void arretLiens.then((f) => f());
    };
  });

  function venuDeWindows(chemins: string[]) {
    if (chemins.length === 0) return;
    if (brouillonRetrouve !== null) fichiersEnAttente.push(...chemins);
    else void ouvrirChemins(chemins);
  }

  /**
   * Place un document dans un onglet : celui d'un document neuf et vide, sinon un nouveau. Un onglet commencé pour ce
   * document, qui ne s'est pas ouvert (refus, fichier illisible), n'a rien à montrer : il repart. `false` si les onglets
   * sont au maximum.
   */
  async function dansUnOnglet(ouvrir: (destination: Session) => Promise<boolean>): Promise<boolean> {
    const reutilise = onglets.reutilisable();
    const destination = reutilise ?? onglets.ajouter();
    if (destination === null) {
      signaler(`${MAX_ONGLETS} onglets au plus : ferme-en avant d'ouvrir d'autres fichiers.`, true);
      return false;
    }
    if (!(await ouvrir(destination)) && reutilise === undefined) {
      await destination.fermer();
      onglets.retirer(destination.id);
    }
    return true;
  }

  /**
   * Ouvre ces fichiers, un onglet chacun. Un fichier déjà ouvert redonne la main à son onglet ; un document neuf et
   * vide, lui, reçoit le premier fichier au lieu de rester là.
   */
  async function ouvrirChemins(chemins: readonly string[], genre: 'fichier' | 'recent' | 'dossier' = 'fichier') {
    for (const chemin of chemins) {
      const deja = onglets.trouver(chemin);
      if (deja) {
        onglets.activer(deja.id);
        signaler(`Déjà ouvert : ${nomAffiche(deja.nom)}.`);
        continue;
      }
      const place = await dansUnOnglet((destination) =>
        genre === 'recent'
          ? destination.ouvrirRecent(chemin)
          : genre === 'dossier'
            ? destination.ouvrirDuDossier(chemin)
            : destination.ouvrirFichier(chemin),
      );
      if (!place) return;
    }
  }

  /**
   * Un clic sur un lien relatif de l'aperçu de `source` : Rust dit où il mène (et refuse ce qui sort du dossier du
   * document ou du dossier ouvert). Un document déjà ouvert redonne la main à son onglet ; sinon il s'ouvre dans un onglet.
   */
  async function ouvrirLien(source: Session, lien: string) {
    let chemin: string;
    try {
      chemin = await resoudreLien(source.id, lien);
    } catch (e) {
      signaler(messageErreur(e), true);
      return;
    }
    const deja = onglets.trouver(chemin);
    if (deja) {
      onglets.activer(deja.id);
      signaler(`Déjà ouvert : ${nomAffiche(deja.nom)}.`);
      return;
    }
    await dansUnOnglet((destination) => destination.ouvrirDuLien(source.id, lien));
  }

  /** La fenêtre « Ouvrir » : un ou plusieurs fichiers, un onglet chacun. */
  async function ouvrirDepuisFenetre() {
    if (fenetreOuvrir) return;
    fenetreOuvrir = true;
    try {
      await ouvrirChemins(await choisirFichiers({ titre: 'Ouvrir des documents', filtres: FILTRES, plusieurs: true }));
    } catch (e) {
      signaler(messageErreur(e), true);
    } finally {
      fenetreOuvrir = false;
    }
  }

  /** Un onglet pour un document neuf ; rien de plus si celui qu'on regarde est déjà neuf et vide. */
  function nouvelOnglet() {
    if (onglets.actif.vierge) {
      signaler('Ce document est déjà vide.');
      return;
    }
    if (onglets.ajouter() === null) {
      signaler(`${MAX_ONGLETS} onglets au plus : ferme-en avant d'en ouvrir d'autres.`, true);
    }
  }

  /** Ferme l'onglet, après avoir réglé ses modifications. Rust l'oublie et son brouillon s'efface. */
  async function fermerOnglet(session: Session) {
    suite = null;
    await session.fermer();
    onglets.retirer(session.id);
  }

  /** Fermer un onglet : d'abord décider de ses modifications, s'il en a. */
  function demanderFermeture(session: Session) {
    if (session.occupe) return;
    if (session.modifie) {
      onglets.activer(session.id);
      suite = { genre: 'onglet', id: session.id };
      return;
    }
    void fermerOnglet(session);
  }

  /** Fermer la fenêtre : décider des modifications de chaque onglet modifié, un par un, puis quitter. */
  async function continuerFermeture() {
    const prochain = onglets.modifies.find((s) => !abandonnes.has(s.id));
    if (prochain) {
      onglets.activer(prochain.id);
      suite = { genre: 'fermer' };
      return;
    }
    suite = null;
    // On quitte en ayant décidé de tout : aucun brouillon ne doit revenir au prochain lancement.
    await Promise.all(onglets.liste.map((s) => s.oublierBrouillon()));
    try {
      await quitter();
    } catch (e) {
      signaler(messageErreur(e), true);
    }
    abandonnes = new Set();
  }

  /** Les modifications de l'onglet sont réglées (enregistrées ou abandonnées) : la suite dépend de ce qu'on faisait. */
  async function poursuivre(session: Session) {
    if (suite?.genre === 'onglet') await fermerOnglet(session);
    else await continuerFermeture();
  }

  async function enregistrerPuisPoursuivre() {
    const session = cible;
    if (session === null) return;
    if (await session.enregistrer()) await poursuivre(session);
  }

  function abandonner() {
    const session = cible;
    if (session === null) return;
    if (suite?.genre === 'fermer') abandonnes = new Set([...abandonnes, session.id]);
    void poursuivre(session);
  }

  function annuler() {
    suite = null;
    abandonnes = new Set();
  }

  /** Passe au brouillon suivant ; quand il n'y en a plus, les fichiers venus pendant l'attente s'ouvrent. */
  function brouillonSuivant() {
    brouillonsRetrouves = brouillonsRetrouves.slice(1);
    if (brouillonsRetrouves.length > 0) return;
    const chemins = fichiersEnAttente;
    fichiersEnAttente = [];
    if (chemins.length > 0) void ouvrirChemins(chemins);
  }

  /** « Récupérer » : le texte du brouillon devient un document sans fichier, dans un onglet, à enregistrer sous un nom. */
  function recupererBrouillon() {
    const brouillon = brouillonRetrouve;
    if (brouillon === null) return;
    const destination = onglets.reutilisable() ?? onglets.ajouter();
    if (destination === null) {
      signaler(`${MAX_ONGLETS} onglets au plus : ferme-en un avant de récupérer ce brouillon.`, true);
      return;
    }
    destination.reprendre(brouillon);
    brouillonSuivant();
  }

  async function supprimerBrouillon() {
    const brouillon = brouillonRetrouve;
    if (brouillon === null) return;
    try {
      await effacerBrouillon(brouillon.id);
      signaler('Brouillon supprimé.');
    } catch (e) {
      signaler(`Le brouillon n'a pas pu être effacé : ${messageErreur(e)}`, true);
    }
    brouillonSuivant();
  }
</script>

<Fenetre {logo} {familles} {pastilles} motif={motifMarkdown}>
  {#snippet menu(page, outils)}
    {#if page === 'editeur'}
      <p class="famille">Fichiers</p>
      <button
        type="button"
        class="ligne-recents"
        onclick={() => {
          void recents.charger();
          recentsOuverts = true;
        }}
      >
        <svg viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="5.5" /><path d="M7 4v3.3l2.2 1.4" /></svg>
        <span>Récents</span>
        <span class="nombre code">{recents.liste.length}</span>
      </button>
      <ArbreDossier
        {dossier}
        ouvrirFichier={(chemin) => void ouvrirChemins([chemin], 'dossier')}
        actuel={onglets.actif.chemin}
      />
      <p class="famille">Affichage</p>
      <div class="bascules">
        <button
          type="button"
          class="bascule"
          aria-pressed={affichage.plan}
          onclick={() => void changerAffichage('plan', outils)}
        >
          <span class="carre" aria-hidden="true"></span>
          Plan
        </button>
        <button
          type="button"
          class="bascule"
          aria-pressed={affichage.raccourcis}
          onclick={() => void changerAffichage('raccourcis', outils)}
        >
          <span class="carre" aria-hidden="true"></span>
          Outils
        </button>
      </div>
    {/if}
  {/snippet}
  {#snippet contenu(page, outils)}
    {#if page === 'editeur'}
      <BarreOnglets
        {onglets}
        activer={(id) => onglets.activer(id)}
        fermer={demanderFermeture}
        nouveau={nouvelOnglet}
      />
      <!-- Chaque onglet a sa propre page : elle se retrouve comme on l'a laissée (vue, Plan, défilement, sélection). -->
      {#key onglets.actif.id}
        {#if affichageRelu}
        <Editeur
          session={onglets.actif}
          {affichage}
          {apercu}
          garderAffichage={() => void garderAffichage(outils)}
          {outils}
          {brancher}
          ouvrir={() => void ouvrirDepuisFenetre()}
          nouveau={nouvelOnglet}
          fermerOnglet={() => demanderFermeture(onglets.actif)}
          decalerOnglet={(pas) => onglets.decaler(pas)}
          deposer={(chemins) => void ouvrirChemins(chemins)}
          ouvrirLien={(lien) => void ouvrirLien(onglets.actif, lien)}
          bloque={cible !== null || brouillonRetrouve !== null || recentsOuverts}
        />
        {/if}
      {/key}
    {/if}
  {/snippet}
</Fenetre>

{#if recentsOuverts}
  <DialogueRecents
    liste={recents.liste}
    ouvrir={(chemin) => {
      recentsOuverts = false;
      void ouvrirChemins([chemin], 'recent');
    }}
    vider={() => void recents.vider()}
    fermer={() => (recentsOuverts = false)}
  />
{/if}

{#if brouillonRetrouve !== null}
  <DialogueBrouillon
    brouillon={brouillonRetrouve}
    suivants={brouillonsRetrouves.length - 1}
    recuperer={recupererBrouillon}
    supprimer={() => void supprimerBrouillon()}
  />
{/if}

{#if cible !== null}
  <DialogueModifications
    nom={nomAffiche(cible.nom)}
    occupe={cible.occupe}
    enregistrer={() => void enregistrerPuisPoursuivre()}
    {abandonner}
    {annuler}
  />
{/if}

<style>
  /* L'option d'affichage du menu latéral : un titre de section comme ceux du socle, puis deux boutons qui se colorient. */
  .famille {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0;
    padding: 30px 20px 8px;
    color: var(--cyan);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.2em;
    text-transform: uppercase;
  }

  .famille::after {
    content: '';
    flex: 1;
    height: 1px;
    background: var(--ligne);
  }

  /* « Récents » : une ligne de menu, avec le nombre de fichiers à droite. */
  .ligne-recents {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    margin-bottom: 4px;
    padding: 8px 20px;
    border: 0;
    background: transparent;
    color: var(--texte);
    font: 500 13px var(--police);
    text-align: left;
    cursor: pointer;
  }

  .ligne-recents:hover,
  .ligne-recents:focus-visible {
    background: color-mix(in srgb, var(--cyan) 10%, transparent);
  }

  .ligne-recents svg {
    width: 14px;
    height: 14px;
    fill: none;
    stroke: var(--cyan);
    stroke-width: 1.5;
  }

  .nombre {
    margin-left: auto;
    color: var(--texte-2);
    font-size: 11px;
  }

  /* Côte à côte : les deux restent visibles dans une fenêtre basse. */
  .bascules {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    padding: 6px 16px 0;
  }

  /* Éteint : terne, carré vide. Allumé : liseré et fond cyan, carré plein. */
  .bascule {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 38px;
    padding: 0 12px;
    border: 1px solid var(--ligne);
    background: transparent;
    color: var(--texte-2);
    font: 600 12px var(--police);
    letter-spacing: 0.12em;
    text-align: left;
    text-transform: uppercase;
    cursor: pointer;
  }

  .carre {
    flex: none;
    width: 8px;
    height: 8px;
    border: 1px solid currentcolor;
  }

  .bascule:hover,
  .bascule:focus-visible {
    border-color: var(--bleu);
    color: var(--texte);
  }

  .bascule[aria-pressed='true'] {
    border-color: var(--cyan);
    background: color-mix(in srgb, var(--cyan) 12%, transparent);
    color: var(--cyan);
  }

  .bascule[aria-pressed='true'] .carre {
    background: currentcolor;
  }
</style>
