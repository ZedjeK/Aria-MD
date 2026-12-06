<!--
  Aria MD, posée sur la fenêtre du socle (Fenetre) : menu latéral, barre de titre, décor, bandeau de mise à jour,
  Journal, Paramètres et assistant viennent de lui. L'appli donne son logo, sa page « Éditeur » (large, pour le code et
  l'aperçu côte à côte), sa pastille « Document », son fond animé, et décide du sort des modifications non enregistrées.
-->
<script lang="ts">
  import {
    Fenetre,
    ecouterFichiers,
    fichiersOuverts,
    messageErreur,
    quitter,
    type Famille,
    type Outils,
    type Pastille,
  } from 'aria-interface';
  import { onMount } from 'svelte';
  import DialogueBrouillon from './dialogues/Brouillon.svelte';
  import DialogueModifications from './dialogues/Modifications.svelte';
  import { ecouterFermeture, lireBrouillon, type BrouillonRetrouve } from './lib/api';
  import { brouillonUtile, detailDocument, nomAffiche, tonDocument } from './lib/documents';
  import { motifMarkdown } from './lib/motif';
  import { Session } from './lib/session.svelte.js';
  import logo from './logo.svg';
  import Editeur from './pages/Editeur.svelte';

  /** Ce qu'on allait faire quand des modifications non enregistrées ont demandé qu'on décide d'abord. */
  type Suite = { genre: 'ouvrir' | 'nouveau' | 'fermer' } | { genre: 'fichier'; chemin: string };

  const familles: Famille[] = [{ titre: 'Travail', pages: [{ id: 'editeur', titre: 'Éditeur', large: true }] }];

  let suite = $state<Suite | null>(null);
  /** Le brouillon laissé par un arrêt avant l'enregistrement, proposé au lancement. */
  let brouillonRetrouve = $state<BrouillonRetrouve | null>(null);
  /** Un fichier venu de l'Explorateur pendant qu'un brouillon attendait une réponse. */
  let fichierEnAttente: string | null = null;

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

  // Le document ouvert : il vit ici, pour que la page puisse changer sans le perdre.
  const session = new Session(signaler);

  const pastilles: Pastille[] = $derived([
    {
      nom: 'Document',
      detail: detailDocument(session.nom, session.modifie),
      ton: tonDocument(session.nom, session.modifie),
    },
  ]);

  onMount(() => {
    void (async () => {
      try {
        const brouillon = await lireBrouillon();
        if (brouillon !== null) {
          // Un texte tout effacé ne vaut pas d'être proposé : le brouillon s'en va sans bruit.
          if (brouillonUtile(brouillon.contenu)) brouillonRetrouve = brouillon;
          else await session.oublierBrouillon();
        }
      } catch (e) {
        signaler(`Le brouillon n'a pas pu être lu : ${messageErreur(e)}`, true);
      }
      try {
        venuDeWindows(await fichiersOuverts());
      } catch (e) {
        signaler(messageErreur(e), true);
      }
    })();
    // La fenêtre voulait se fermer avec des modifications non enregistrées : Rust l'a retenue et nous le dit.
    const arretFermeture = ecouterFermeture(() => demander({ genre: 'fermer' }));
    // Un fichier ouvert depuis l'Explorateur pendant que l'appli tourne.
    const arretFichiers = ecouterFichiers('fichiers-ouverts', venuDeWindows);
    return () => {
      void arretFermeture.then((f) => f());
      void arretFichiers.then((f) => f());
    };
  });

  function venuDeWindows(chemins: string[]) {
    const chemin = chemins[0];
    if (chemin === undefined) return;
    if (brouillonRetrouve !== null) fichierEnAttente = chemin;
    else demander({ genre: 'fichier', chemin });
  }

  async function poursuivre(prochaine: Suite) {
    suite = null;
    if (prochaine.genre === 'ouvrir') {
      await session.ouvrir();
    } else if (prochaine.genre === 'fichier') {
      await session.ouvrirFichier(prochaine.chemin);
    } else if (prochaine.genre === 'nouveau') {
      await session.nouveau();
    } else {
      // On quitte en ayant décidé de ces modifications : le brouillon ne doit pas revenir au prochain lancement.
      await session.oublierBrouillon();
      try {
        await quitter();
      } catch (e) {
        signaler(messageErreur(e), true);
      }
    }
  }

  /** Ouvrir, commencer un nouveau document ou fermer : d'abord décider des modifications en cours, s'il y en a. */
  function demander(prochaine: Suite) {
    if (session.occupe) return;
    if (session.modifie) {
      suite = prochaine;
      return;
    }
    void poursuivre(prochaine);
  }

  async function enregistrerPuisPoursuivre() {
    const prochaine = suite;
    if (prochaine === null) return;
    if (await session.enregistrer()) await poursuivre(prochaine);
  }

  function abandonner() {
    if (suite !== null) void poursuivre(suite);
  }

  function ouvrirEnAttente() {
    const chemin = fichierEnAttente;
    fichierEnAttente = null;
    if (chemin !== null) demander({ genre: 'fichier', chemin });
  }

  /** « Récupérer » : le texte du brouillon devient le document, sans fichier, à enregistrer sous un nom. */
  function recupererBrouillon() {
    if (brouillonRetrouve === null) return;
    session.reprendre(brouillonRetrouve);
    brouillonRetrouve = null;
    ouvrirEnAttente();
  }

  async function supprimerBrouillon() {
    brouillonRetrouve = null;
    await session.oublierBrouillon();
    signaler('Brouillon supprimé.');
    ouvrirEnAttente();
  }
</script>

<Fenetre {logo} {familles} {pastilles} motif={motifMarkdown}>
  {#snippet contenu(page, outils)}
    {#if page === 'editeur'}
      <Editeur
        {session}
        {outils}
        {brancher}
        ouvrir={() => demander({ genre: 'ouvrir' })}
        nouveau={() => demander({ genre: 'nouveau' })}
        deposer={(chemin) => demander({ genre: 'fichier', chemin })}
        bloque={suite !== null || brouillonRetrouve !== null}
      />
    {/if}
  {/snippet}
</Fenetre>

{#if brouillonRetrouve !== null}
  <DialogueBrouillon
    brouillon={brouillonRetrouve}
    recuperer={recupererBrouillon}
    supprimer={() => void supprimerBrouillon()}
  />
{/if}

{#if suite !== null}
  <DialogueModifications
    nom={nomAffiche(session.nom)}
    occupe={session.occupe}
    enregistrer={() => void enregistrerPuisPoursuivre()}
    {abandonner}
    annuler={() => (suite = null)}
  />
{/if}
