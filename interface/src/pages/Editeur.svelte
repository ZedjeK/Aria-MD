<!--
  L'éditeur : en haut la barre d'outils (la mise en forme Markdown : titres, gras, listes…), dessous le texte du
  document et son aperçu, en trois vues (Code, Aperçu, Double), avec ses actions, et à droite le Plan (les titres du
  document, cliquables), repliable. La page remplit la fenêtre, en largeur et en hauteur. Le fichier lui-même est géré
  côté Rust (boîtes « Ouvrir » et « Enregistrer sous », copie avant remplacement) : ici, seulement le texte. Le Plan et
  la barre d'outils se replient depuis le menu latéral, sans perdre les raccourcis clavier. Un seul
  bouton orange : « Enregistrer », sur le panneau accentué.
-->
<script lang="ts">
  import {
    ASavoir,
    Bouton,
    Panneau,
    SousOnglets,
    ZoneDepot,
    choisirEnregistrement,
    messageErreur,
    octetsLisibles,
    type Outils,
  } from 'aria-interface';
  import { onMount, tick } from 'svelte';
  import { exporterHtml } from '../lib/api';
  import { nomDeLExport, versHtml } from '../lib/exportHtml';
  import { imprimer } from '../lib/impression';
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
  import { vueGardee, type Affichage } from '../lib/affichage.svelte.js';
  import type { ApercuDetache } from '../lib/apercuDetache.svelte.js';
  import { LARGEUR_PLAN_MAX, LARGEUR_PLAN_MIN, borner, largeurDepuisPointeur } from '../lib/largeurPlan';
  import { analyser } from '../lib/markdown';
  import { extraireTitres, ligneDuCurseur, titreCourant, type Titre } from '../lib/plan';
  import { sensMontre, sensOppose } from '../lib/sensDouble';
  import {
    decouper,
    editionRemplacer,
    editionRemplacerTout,
    indexPrecedent,
    indexSelectionne,
    indexSuivant,
    MAX_REMPLACEMENTS,
    libelleResultats,
    rechercheVide,
    requeteDepuisSelection,
    trouverTout,
    type EtatRecherche,
    type Plage,
  } from '../lib/recherche';
  import type { Session } from '../lib/session.svelte.js';
  import { appliquerDansZone, defilerVersPosition } from '../lib/zoneTexte';
  import Apercu from '../lib/composants/Apercu.svelte';
  import BarreOutils from '../lib/composants/BarreOutils.svelte';
  import BarreRecherche from '../lib/composants/BarreRecherche.svelte';
  import MenuExport from '../lib/composants/MenuExport.svelte';
  import PanneauPlan from '../lib/composants/PanneauPlan.svelte';

  interface Props {
    session: Session;
    /** Ce qui est replié autour du texte (Plan, raccourcis) : le menu latéral le règle. */
    affichage: Affichage;
    /** La fenêtre d'aperçu détachée : ouverte, la page ne montre que le code. */
    apercu: ApercuDetache;
    /** La largeur du Plan vient d'être réglée : l'appli la garde dans les réglages. */
    garderAffichage: () => void;
    outils: Outils;
    /** Prête la ligne d'état de la fenêtre à la session. */
    brancher: (signaler: Outils['signaler']) => void;
    /** Ouvrir et nouveau passent par l'appli : un fichier s'ouvre dans un onglet, un document neuf aussi. */
    ouvrir: () => void;
    nouveau: () => void;
    /** Ctrl+W : fermer l'onglet ; l'appli demande d'abord quoi faire de ses modifications. */
    fermerOnglet: () => void;
    /** Ctrl+Tab et Ctrl+Maj+Tab (ou Ctrl+PageSuivante et Ctrl+PagePrécédente) : l'onglet suivant ou précédent. */
    decalerOnglet: (pas: 1 | -1) => void;
    /** Des fichiers déposés sur la page : un onglet chacun. */
    deposer: (chemins: string[]) => void;
    /** Un clic sur un lien relatif de l'aperçu : l'appli ouvre le document voisin dans un onglet. */
    ouvrirLien: (chemin: string) => void;
    /** Un dialogue de l'appli attend une réponse : les raccourcis clavier se taisent. */
    bloque: boolean;
  }

  let {
    session,
    affichage,
    apercu,
    garderAffichage,
    outils,
    brancher,
    ouvrir,
    nouveau,
    fermerOnglet,
    decalerOnglet,
    deposer,
    ouvrirLien,
    bloque,
  }: Props = $props();

  onMount(() => {
    brancher(outils.signaler);
    // L'onglet se retrouve comme on l'a laissé : sa vue, son Plan, l'endroit où le texte défilait et ce qui était sélectionné.
    const retenue = session.vueRetenue;
    vue = retenue.vue;
    recherchePlan = retenue.recherchePlan;
    repliesPlan = retenue.repliesPlan;
    numerotePlan = retenue.numerotePlan;
    recherche = { ...retenue.recherche };
    void tick().then(() => {
      if (!zone) return;
      zone.setSelectionRange(retenue.debutSelection, retenue.finSelection);
      zone.scrollTop = retenue.defilement;
      suivreCurseur();
    });
  });

  // Ce que l'onglet montre est retenu au fil de l'eau : la page est détruite quand on change d'onglet.
  $effect(() => {
    const retenue = session.vueRetenue;
    retenue.vue = vue;
    retenue.recherchePlan = recherchePlan;
    retenue.repliesPlan = repliesPlan;
    retenue.numerotePlan = numerotePlan;
    retenue.recherche = $state.snapshot(recherche);
  });

  /**
   * Ctrl+S enregistre, Maj+Ctrl+S enregistre sous, Ctrl+O ouvre, Ctrl+N commence un document, Ctrl+W ferme l'onglet,
   * Ctrl+Tab change d'onglet, Ctrl+F cherche, Ctrl+H cherche et remplace, F3 et Maj+F3 vont de résultat en résultat.
   */
  function raccourci(e: KeyboardEvent) {
    // Sous un dialogue, de l'appli ou du socle (mise à jour, assistant), rien ne doit se passer derrière.
    if (e.altKey || bloque || document.querySelector('[role="dialog"]')) return;
    if (e.key === 'F3' && !e.ctrlKey) {
      if (recherche.ouverte) {
        e.preventDefault();
        allerAuResultat(e.shiftKey ? -1 : 1);
      }
      return;
    }
    if (!e.ctrlKey) return;
    const touche = e.key.toLowerCase();
    if ((touche === 'f' || touche === 'h') && !e.shiftKey) {
      // Ctrl+Maj+H est le surligné : seul Ctrl+H ouvre le remplacement.
      e.preventDefault();
      ouvrirRecherche(touche === 'h');
    } else if (touche === 'p' && !e.shiftKey) {
      // Sans cela, WebView2 imprimerait toute la fenêtre de l'appli.
      e.preventDefault();
      exporterEnPdf();
    } else if (touche === 's') {
      e.preventDefault();
      void (e.shiftKey ? session.enregistrerSous() : session.enregistrer());
    } else if (touche === 'o') {
      e.preventDefault();
      ouvrir();
    } else if (touche === 'n') {
      e.preventDefault();
      nouveau();
    } else if (touche === 'w') {
      e.preventDefault();
      fermerOnglet();
    } else if (touche === 'tab' || touche === 'pagedown' || touche === 'pageup') {
      e.preventDefault();
      decalerOnglet(touche === 'pageup' || (touche === 'tab' && e.shiftKey) ? -1 : 1);
    }
  }

  /**
   * Choisir « Aperçu » ou « Double » rattache l'aperçu : il revient dans la fenêtre. Le choix est aussi gardé : un onglet
   * neuf, et l'appli au prochain lancement, s'ouvrent dans cette vue.
   */
  function choisirVue(choisie: string) {
    vue = choisie;
    if (apercu.ouvert && choisie !== 'code') void apercu.rattacher();
    const gardee = vueGardee(choisie);
    if (gardee !== null && gardee !== affichage.vue) {
      affichage.vue = gardee;
      garderAffichage();
    }
  }

  /** Le bouton du sens : la vue Double passe de côte à côte à l'un sous l'autre, ou l'inverse ; le choix est gardé. */
  function changerSens() {
    affichage.sensDouble = sensOppose(sensVu);
    garderAffichage();
  }

  const vues = [
    { id: 'code', titre: 'Code' },
    { id: 'apercu', titre: 'Aperçu' },
    { id: 'double', titre: 'Double' },
  ];

  let zone = $state<HTMLTextAreaElement | null>(null);
  let cadreApercu = $state<HTMLDivElement | null>(null);
  /** La zone qui porte le texte et le Plan côte à côte : la poignée mesure dedans. */
  let espace = $state<HTMLDivElement | null>(null);
  /** La largeur que le Plan a vraiment à l'écran, réglée ou non (la poignée la dit aux lecteurs d'écran). */
  let largeurReelleDuPlan = $state(0);
  /** « code », « apercu » ou « double ». */
  let vue = $state('double');
  /** La vue à l'écran : le seul code tant que l'aperçu est détaché ; `vue` reste celle de l'onglet, pour son retour. */
  const vueMontree = $derived(apercu.ouvert ? 'code' : vue);
  /** La largeur de la zone des vues : sans choix de l'utilisateur, elle décide du sens de la vue Double. */
  let largeurVues = $state(0);
  /** Le sens de la vue Double à l'écran : côte à côte ou l'un sous l'autre. */
  const sensVu = $derived(sensMontre(affichage.sensDouble, largeurVues));
  /** Ce que fait le bouton du sens, dit comme une action : c'est son nom pour les lecteurs d'écran et son infobulle. */
  const libelleSens = $derived(
    sensVu === 'cote' ? "Mettre le code et l'aperçu l'un sous l'autre" : "Mettre le code et l'aperçu côte à côte",
  );
  /** Le plan garde sa recherche, ses replis et ses numéros quand on le masque. */
  let recherchePlan = $state('');
  let repliesPlan = $state<ReadonlySet<string>>(new Set());
  let numerotePlan = $state(false);
  /** La ligne du curseur, pour marquer le titre sous lequel on écrit. */
  let ligneCurseur = $state(0);
  /** Le texte que l'aperçu montre : il suit le texte avec un léger retard, pour ne pas ramer pendant la frappe. */
  let contenuApercu = $state('');
  /** La barre Chercher / Remplacer de cet onglet. */
  let recherche = $state<EtatRecherche>(rechercheVide());
  let champRecherche = $state<HTMLInputElement | null>(null);
  /** Hauteurs mesurées de l'en-tête et de la fenêtre de recherche, qui le recouvre et déborde un peu sur le texte. */
  let hauteurEntete = $state(0);
  let hauteurRecherche = $state(0);
  /** La copie du texte, derrière la zone, où les résultats sont surlignés. */
  let reflet = $state<HTMLDivElement | null>(null);
  /** La largeur utile de la zone, tenue à jour par le navigateur : son seul rôle est de relancer la mesure de la barre de défilement. */
  let largeurUtileZone = $state(0);
  /** La sélection du texte, pour dire quel résultat est « en cours » (« 3 sur 12 »). */
  let debutSelection = $state(0);
  let finSelection = $state(0);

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

  // La fenêtre détachée suit le texte (avec le même léger retard que l'aperçu d'ici) et l'onglet actif.
  $effect(() => {
    if (apercu.ouvert) void apercu.envoyer(session.id, session.nom, contenuApercu).then(suivreDefilement);
  });

  const titre = $derived(`${nomAffiche(session.nom)}${session.modifie ? ' · modifié' : ''}`);
  const lignes = $derived(nombreDeLignes(session.contenu));
  const mots = $derived(nombreDeMots(session.contenu));
  const titres = $derived(extraireTitres(session.contenu));
  const courant = $derived(titreCourant(titres, ligneCurseur));
  const blocs = $derived(vueMontree === 'code' ? [] : analyser(contenuApercu));
  /** Les résultats de la recherche : calculés seulement quand la barre est ouverte. */
  const resultats = $derived(
    recherche.ouverte ? trouverTout(session.contenu, recherche.requete, recherche) : { plages: [], tronque: false },
  );
  /** Le résultat que la sélection recouvre, ou -1 : c'est lui que le texte surligne en orange. */
  const resultatCourant = $derived(indexSelectionne(resultats.plages, debutSelection, finSelection));
  const libelleRecherche = $derived(libelleResultats(resultats.plages.length, resultats.tronque, resultatCourant));
  // Une zone de saisie ne peut pas surligner une partie de son texte, et sa sélection ne se voit pas quand le focus est dans la
  // barre : les résultats sont donc surlignés sur une copie du texte posée derrière la zone, de même police et de même largeur.
  const surligne = $derived(recherche.ouverte && recherche.requete !== '' && resultats.plages.length > 0);
  const segments = $derived(surligne ? decouper(session.contenu, resultats.plages) : []);
  /** Ce que la fenêtre de recherche cache du texte : la zone s'en écarte d'autant, pour qu'aucun résultat ne reste dessous. */
  const degagement = $derived(
    recherche.ouverte && vueMontree !== 'apercu' ? Math.max(0, hauteurRecherche - hauteurEntete - 10) : 0,
  );
  /** La largeur de la barre de défilement de la zone : la copie la réserve, pour que les lignes passent à la ligne au même endroit. */
  let barreDeDefilement = $state(0);

  // La barre de défilement de la zone apparaît ou disparaît quand le texte grandit ou que la zone change de taille : la mesure
  // se refait alors (la largeur utile de la zone est lue ici pour que le changement de taille relance l'effet).
  $effect(() => {
    void session.contenu;
    void surligne;
    void largeurUtileZone;
    if (zone) barreDeDefilement = Math.max(0, zone.offsetWidth - zone.clientWidth - 2);
  });

  function suivreCurseur() {
    if (!zone) return;
    debutSelection = zone.selectionStart;
    finSelection = zone.selectionEnd;
    ligneCurseur = ligneDuCurseur(zone.value, zone.selectionStart);
    session.vueRetenue.debutSelection = zone.selectionStart;
    session.vueRetenue.finSelection = zone.selectionEnd;
  }

  /** Une mise en forme, sur ce qui est sélectionné dans la zone. */
  function appliquer(action: Action) {
    if (!zone || session.occupe || vueMontree === 'apercu') return;
    appliquerDansZone(zone, appliquerAction(action, zone.value, zone.selectionStart, zone.selectionEnd));
    suivreCurseur();
  }

  /** Un bloc de code dans le langage choisi : posé autour de la sélection, ou son langage change si le curseur est dedans. */
  function blocCodeEn(langage: string) {
    if (!zone || session.occupe || vueMontree === 'apercu') return;
    appliquerDansZone(zone, blocDeCodeEn(langage, zone.value, zone.selectionStart, zone.selectionEnd));
    suivreCurseur();
  }

  /** Le nom du document sans son extension : le titre de la page exportée ou imprimée. */
  const titreDuDocument = $derived(nomAffiche(session.nom).replace(/\.[^./\\]+$/, ''));
  /** Une fenêtre « Enregistrer sous » ou un enregistrement de l'export est en cours : un seul à la fois. */
  let exportEnCours = false;

  /** « Exporter HTML » : une page autonome (un seul fichier, avec son style) à l'endroit choisi. */
  async function exporterEnHtml() {
    if (exportEnCours) return;
    exportEnCours = true;
    try {
      const chemin = await choisirEnregistrement({
        titre: 'Exporter en HTML',
        nomPropose: nomDeLExport(session.nom),
        filtres: [{ nom: 'Page HTML', extensions: ['html', 'htm'] }],
      });
      if (chemin === null) return;
      // Le texte au moment d'écrire, pas celui d'avant l'ouverture de la fenêtre.
      const bilan = await exporterHtml(chemin, versHtml(analyser(session.contenu), titreDuDocument));
      outils.signaler(`Exporté en HTML : ${bilan.nom} (${octetsLisibles(bilan.octets)}).`);
    } catch (e) {
      outils.signaler(messageErreur(e), true);
    } finally {
      exportEnCours = false;
    }
  }

  /** « Exporter PDF » (Ctrl+P) : la fenêtre d'impression de Windows, où « Enregistrer au format PDF » fait le fichier. */
  function exporterEnPdf() {
    try {
      imprimer(analyser(session.contenu), titreDuDocument);
    } catch (e) {
      outils.signaler(`L'impression n'a pas pu s'ouvrir : ${messageErreur(e)}`, true);
    }
  }

  /** Ctrl+F (ou Ctrl+H, avec « Remplacer par ») : ouvre la barre, propose la sélection, et met le focus sur le champ. */
  function ouvrirRecherche(avecRemplacement: boolean) {
    // Le texte doit se voir : la recherche sélectionne dans le code, pas dans l'aperçu.
    if (vueMontree === 'apercu') vue = 'double';
    const proposee = zone ? requeteDepuisSelection(zone.value.slice(zone.selectionStart, zone.selectionEnd)) : '';
    recherche.ouverte = true;
    if (avecRemplacement) recherche.remplacer = true;
    if (proposee !== '') recherche.requete = proposee;
    void tick().then(() => {
      champRecherche?.focus();
      champRecherche?.select();
    });
  }

  function fermerRecherche() {
    recherche.ouverte = false;
    if (zone && vueMontree !== 'apercu') zone.focus();
  }

  /** Sélectionne ce résultat dans le texte et y fait défiler, sans prendre le focus à la barre. */
  function montrer(plage: Plage) {
    if (!zone) return;
    zone.setSelectionRange(plage.debut, plage.fin);
    defilerVersPosition(zone, plage.debut, degagement + 12);
    suivreCurseur();
  }

  /** Le résultat suivant (1) ou précédent (-1), à partir de la sélection ; le tour recommence au bout du texte. */
  function allerAuResultat(sens: 1 | -1) {
    if (!zone) return;
    const { plages } = trouverTout(zone.value, recherche.requete, recherche);
    const i = sens === 1 ? indexSuivant(plages, zone.selectionEnd) : indexPrecedent(plages, zone.selectionStart);
    const plage = plages[i];
    if (plage !== undefined) montrer(plage);
  }

  /** On tape dans le champ : le premier résultat à partir de la sélection se montre aussitôt. */
  function chercherEnTapant() {
    if (!zone) return;
    const { plages } = trouverTout(zone.value, recherche.requete, recherche);
    const plage = plages[indexSuivant(plages, zone.selectionStart)];
    if (plage !== undefined) montrer(plage);
  }

  /** Applique une édition en rendant le focus à ce qui l'avait (le champ ou le bouton de la barre), pour enchaîner. */
  function ecrireEnGardantLeFocus(edition: Edition) {
    const actif = document.activeElement;
    ecrire(edition);
    if (actif instanceof HTMLElement && actif !== zone) actif.focus();
  }

  /** Remplace le résultat sélectionné puis va au suivant ; si la sélection n'est pas un résultat, va d'abord au suivant. */
  function remplacerCourant() {
    if (!zone || session.occupe || vueMontree === 'apercu') return;
    const { plages } = trouverTout(zone.value, recherche.requete, recherche);
    const plage = plages[indexSelectionne(plages, zone.selectionStart, zone.selectionEnd)];
    if (plage === undefined) {
      allerAuResultat(1);
      return;
    }
    ecrireEnGardantLeFocus(editionRemplacer(plage, recherche.remplacement));
    allerAuResultat(1);
  }

  /** Remplace tous les résultats d'un coup : un seul Ctrl+Z les défait. */
  function toutRemplacer() {
    if (!zone || session.occupe || vueMontree === 'apercu') return;
    const { plages, tronque } = trouverTout(zone.value, recherche.requete, recherche, MAX_REMPLACEMENTS);
    if (tronque) {
      outils.signaler(
        `Plus de ${new Intl.NumberFormat('fr-FR').format(MAX_REMPLACEMENTS)} résultats : précise ta recherche avant de tout remplacer.`,
        true,
      );
      return;
    }
    const edition = editionRemplacerTout(zone.value, plages, recherche.remplacement);
    if (edition === null) return;
    ecrireEnGardantLeFocus(edition);
    outils.signaler(`${plages.length} ${plages.length > 1 ? 'remplacements faits' : 'remplacement fait'}.`);
  }

  // Le défilement lié : quand une vue défile, l'autre va à la même part du parcours. Un défilement fait par le code lui-même
  // ne doit pas rebondir sur l'autre vue : on ignore ses échos pendant un court moment.
  let silenceCode = 0;
  let silenceApercu = 0;

  // La copie qui surligne apparaît à l'ouverture de la barre : elle se cale aussitôt sur le défilement de la zone.
  $effect(() => {
    if (reflet && zone) reflet.scrollTop = zone.scrollTop;
  });

  /** La fenêtre détachée va à la même part du parcours que le code. */
  function suivreDefilement() {
    if (zone) void apercu.defiler(fractionDefilement(zone.scrollTop, zone.scrollHeight, zone.clientHeight));
  }

  function codeDefile() {
    if (zone && reflet) reflet.scrollTop = zone.scrollTop;
    if (zone) session.vueRetenue.defilement = zone.scrollTop;
    if (performance.now() < silenceCode) return;
    if (apercu.ouvert) suivreDefilement();
    if (vueMontree !== 'double' || !zone || !cadreApercu) return;
    const part = fractionDefilement(zone.scrollTop, zone.scrollHeight, zone.clientHeight);
    const cible = positionDeFraction(part, cadreApercu.scrollHeight, cadreApercu.clientHeight);
    if (Math.abs(cible - cadreApercu.scrollTop) < 2) return;
    silenceApercu = performance.now() + 120;
    cadreApercu.scrollTop = cible;
  }

  function apercuDefile() {
    if (vueMontree !== 'double' || !zone || !cadreApercu || performance.now() < silenceApercu) return;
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
    if (zone && vueMontree !== 'apercu') {
      zone.focus();
      zone.setSelectionRange(cible.debut, cible.debut);
      defilerVersPosition(zone, cible.debut);
    }
    void apercu.aller(cible.ligne);
    if (cadreApercu && vueMontree !== 'code') {
      const element = cadreApercu.querySelector(`:is(h1, h2, h3, h4, h5, h6)[data-ligne="${cible.ligne}"]`);
      if (element) {
        const decalage = element.getBoundingClientRect().top - cadreApercu.getBoundingClientRect().top;
        cadreApercu.scrollTop += decalage - 8;
      }
    }
    suivreCurseur();
  }

  // La poignée entre le texte et le Plan : on la glisse, ou on la bouge aux flèches ; le choix est gardé au lâcher.
  let enGlissement = false;

  function commencerGlissement(e: PointerEvent & { currentTarget: HTMLElement }) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    enGlissement = true;
  }

  function glisser(e: PointerEvent) {
    if (!enGlissement || !espace) return;
    const zone = espace.getBoundingClientRect();
    affichage.fixerLargeurPlan(largeurDepuisPointeur(zone.right, e.clientX, zone.width));
  }

  function finirGlissement() {
    if (!enGlissement) return;
    enGlissement = false;
    garderAffichage();
  }

  /** Flèche gauche : le Plan s'élargit ; flèche droite : il se rétrécit ; Maj : par grands pas. */
  function toucheSeparateur(e: KeyboardEvent) {
    if (!espace || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    const pas = (e.shiftKey ? 64 : 16) * (e.key === 'ArrowLeft' ? 1 : -1);
    affichage.fixerLargeurPlan(borner(largeurReelleDuPlan + pas, espace.clientWidth));
    garderAffichage();
  }

  function largeurDorigine() {
    affichage.fixerLargeurPlan(null);
    garderAffichage();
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

<div class="editeur" id="panneau-onglet" role="tabpanel" aria-labelledby={`onglet-${session.id}`}>
  {#if session.melange}
    <ASavoir>Ce fichier mélange des fins de ligne (LF et CRLF) : elles seront unifiées à l'enregistrement.</ASavoir>
  {/if}

  <ZoneDepot texte="Dépose tes fichiers Markdown pour les ouvrir" deposer={(chemins) => chemins.length > 0 && deposer(chemins)}>
    {#if affichage.raccourcis}
      <BarreOutils {appliquer} {blocCodeEn} desactive={vueMontree === 'apercu'} />
    {/if}

    <div
      class="espace"
      class:sans-plan={!affichage.plan}
      bind:this={espace}
      style:--largeur-plan={affichage.largeurPlan === null ? undefined : `${affichage.largeurPlan}px`}
    >
      <!-- L'onglet dit déjà le nom du document : le titre n'est lu que par les lecteurs d'écran. -->
      <Panneau {titre} accentue titreCache>
        <div class="corps">
        <div class="entete-vues" bind:offsetHeight={hauteurEntete}>
          <div class="vues-et-sens">
            <SousOnglets onglets={vues} bind:actif={() => vueMontree, choisirVue} />
            {#if vueMontree === 'double'}
              <!-- Discret, collé à l'onglet « Double » : l'icône montre la disposition que le clic donne. -->
              <button type="button" class="sens" aria-label={libelleSens} title={libelleSens} onclick={changerSens}>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  {#if sensVu === 'cote'}
                    <rect x="2" y="2" width="12" height="5" />
                    <rect x="2" y="9" width="12" height="5" />
                  {:else}
                    <rect x="2" y="2" width="5" height="12" />
                    <rect x="9" y="2" width="5" height="12" />
                  {/if}
                </svg>
              </button>
            {/if}
          </div>
          <div class="gestes-entete">
            <Bouton genre="discret" petit onclick={() => void (apercu.ouvert ? apercu.rattacher() : apercu.detacher())}>
              {apercu.ouvert ? "Rattacher l'aperçu" : "Détacher l'aperçu"}
            </Bouton>
            <Bouton genre="discret" petit onclick={() => ouvrirRecherche(false)}>Chercher</Bouton>
            <MenuExport html={() => void exporterEnHtml()} pdf={exporterEnPdf} />
          </div>
        </div>

        {#if recherche.ouverte}
          <div class="flottant" bind:offsetHeight={hauteurRecherche}>
          <BarreRecherche
            bind:etat={recherche}
            bind:champ={champRecherche}
            libelle={libelleRecherche}
            desactive={session.occupe || vueMontree === 'apercu'}
            total={resultats.plages.length}
            tronque={resultats.tronque}
            suivant={() => allerAuResultat(1)}
            precedent={() => allerAuResultat(-1)}
            remplacer={remplacerCourant}
            {toutRemplacer}
            fermer={fermerRecherche}
            surSaisie={chercherEnTapant}
          />
          </div>
        {/if}

        <div class="cadre-vues" bind:clientWidth={largeurVues}>
          <div class="vues" data-vue={vueMontree} data-sens={sensVu}>
            <div class="cadre-code" class:cache={vueMontree === 'apercu'} style:--degagement={`${degagement}px`}>
              {#if surligne}
                <div class="reflet code" aria-hidden="true" bind:this={reflet} style:--barre={`${barreDeDefilement}px`}>{#each segments as segment, i (i)}{#if segment.index === -1}{segment.texte}{:else}<mark class:courante={segment.index === resultatCourant}>{segment.texte}</mark>{/if}{/each}</div>
              {/if}
              <textarea
                class="code"
                class:sur-reflet={surligne}
                aria-label="Contenu du document"
                aria-describedby="aide-tab"
                spellcheck="false"
                readonly={session.occupe}
                value={session.contenu}
                bind:this={zone}
                bind:clientWidth={largeurUtileZone}
                oninput={saisie}
                onkeydown={touche}
                onblur={() => (tabSort = false)}
                onkeyup={suivreCurseur}
                onclick={suivreCurseur}
                onfocus={suivreCurseur}
                onscroll={codeDefile}
              ></textarea>
            </div>
            <div class="cadre-apercu" class:cache={vueMontree === 'code'} bind:this={cadreApercu} onscroll={apercuDefile}>
              <Apercu {blocs} {ouvrirLien} />
            </div>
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
            <Bouton genre="discret" petit desactive={session.occupe} onclick={nouveau}>Nouveau</Bouton>
            <Bouton petit desactive={session.occupe} onclick={ouvrir}>Ouvrir</Bouton>
            <Bouton petit desactive={session.occupe} onclick={() => void session.enregistrerSous()}>Enregistrer sous</Bouton>
            <Bouton genre="principal" petit desactive={session.occupe} onclick={() => void session.enregistrer()}>
              Enregistrer
            </Bouton>
          </div>
        </div>
      </Panneau>

      {#if affichage.plan}
        <aside class="plan" aria-label="Plan du document" bind:clientWidth={largeurReelleDuPlan}>
          <!-- Une poignée à la souris comme au clavier : un curseur ARIA (aria-valuenow), pour que les lecteurs d'écran disent la largeur. -->
          <div
            class="poignee"
            role="slider"
            tabindex="0"
            aria-label="Largeur du Plan"
            aria-valuemin={LARGEUR_PLAN_MIN}
            aria-valuemax={LARGEUR_PLAN_MAX}
            aria-valuenow={largeurReelleDuPlan}
            aria-valuetext={`${largeurReelleDuPlan} pixels`}
            title="Glisse pour élargir ou rétrécir le Plan (flèches du clavier ; double-clic : largeur d'origine)"
            onpointerdown={commencerGlissement}
            onpointermove={glisser}
            onpointerup={finirGlissement}
            onpointercancel={finirGlissement}
            ondblclick={largeurDorigine}
            onkeydown={toucheSeparateur}
          ></div>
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
  .hors-ecran {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /*
    Toute la hauteur libre. Aucun min-height: 0 sur la chaîne qui mène au texte : le plancher des vues (.cadre-vues)
    remonte jusqu'ici, et la page défile quand la fenêtre est trop basse, au lieu d'écraser le texte et de faire
    chevaucher les boutons.
  */
  .editeur {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    gap: 8px;
  }

  .editeur > :global(.zone) {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 10px;
  }

  .espace {
    display: grid;
    flex: 1;
    /* Réglée à la main (--largeur-plan), la largeur du Plan ne prend jamais plus de 60 % de la zone. */
    grid-template-columns: minmax(0, 1fr) min(var(--largeur-plan, clamp(230px, 20%, 340px)), 60%);
    grid-template-rows: auto;
    gap: 12px;
  }

  .espace.sans-plan {
    grid-template-columns: minmax(0, 1fr);
  }

  .plan {
    position: relative;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  /* La poignée occupe l'écart entre le texte et le Plan ; le liseré n'apparaît qu'au survol, au focus ou au glissement. */
  .poignee {
    position: absolute;
    top: 0;
    bottom: 0;
    left: -12px;
    z-index: 2;
    width: 12px;
    cursor: col-resize;
    touch-action: none;
  }

  .poignee::after {
    content: '';
    position: absolute;
    top: 12px;
    bottom: 12px;
    left: 5px;
    width: 2px;
    background: transparent;
  }

  .poignee:hover::after,
  .poignee:focus-visible::after,
  .poignee:active::after {
    background: var(--cyan);
  }

  .poignee:focus-visible {
    outline: none;
  }

  /* Les deux panneaux prennent toute la hauteur, et leur contenu se partage ce qui reste. */
  .espace > :global(.panneau),
  .plan > :global(.panneau) {
    display: flex;
    flex: 1;
    flex-direction: column;
  }

  .plan > :global(.panneau) {
    min-height: 0;
  }

  .espace :global(.panneau > .dedans) {
    display: flex;
    flex: 1;
    flex-direction: column;
    padding: 12px 14px;
  }

  .plan :global(.panneau > .dedans) {
    min-height: 0;
  }

  /* Sa hauteur ne compte pas dans celle de la page : un long plan défile dans son panneau. */
  .liste {
    flex: 1 1 0;
    min-height: 0;
    overflow: hidden auto;
    contain: size;
  }

  /* Faute de place, les trois boutons passent ensemble sous les onglets de vue. */
  .entete-vues {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 10px;
  }

  /* L'en-tête et les vues : la fenêtre de recherche se pose par-dessus, en haut à droite. */
  .corps {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
  }

  .flottant {
    position: absolute;
    top: 0;
    right: 0;
    z-index: 5;
    width: min(470px, 100%);
  }

  /* Les onglets de vue et, collé à « Double », le petit bouton du sens. Il ne passe pas à la ligne sans eux. */
  .vues-et-sens {
    display: flex;
    align-items: stretch;
    gap: 6px;
  }

  .sens {
    display: grid;
    flex: none;
    place-items: center;
    width: 36px;
    padding: 0;
    border: 1px solid var(--ligne);
    background: transparent;
    color: var(--texte-2);
    cursor: pointer;
  }

  .sens svg {
    width: 16px;
    height: 16px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1.5;
  }

  .sens:hover {
    border-color: var(--bleu);
    color: var(--texte);
  }

  .sens:focus-visible {
    outline: none;
    border-color: var(--ambre);
    color: var(--ambre);
  }

  .gestes-entete {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
    margin-left: auto;
  }

  /* Le plancher du texte. « size » : le contenu, même long, ne compte pas dans la hauteur de la page. */
  .cadre-vues {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    min-height: 220px;
    container-type: size;
  }

  /*
    Une vue seule remplit la place ; en vue Double, le code et l'aperçu sont l'un sous l'autre (data-sens="dessous") ou
    côte à côte (data-sens="cote"). La page choisit le sens : celui du bouton, sinon celui que la largeur de la zone permet.
  */
  .vues {
    display: grid;
    flex: 1;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 12px;
    min-height: 0;
  }

  .vues[data-vue='double'][data-sens='dessous'] {
    grid-template-rows: repeat(2, minmax(0, 1fr));
  }

  .vues[data-vue='double'][data-sens='cote'] {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    grid-template-rows: minmax(0, 1fr);
  }

  .cache {
    display: none;
  }

  .cadre-code {
    position: relative;
    height: 100%;
    min-height: 0;
    background: var(--fond);
  }

  textarea {
    display: block;
    width: 100%;
    height: 100%;
    padding: calc(12px + var(--degagement, 0px)) 14px 12px;
    border: 1px solid var(--ligne);
    background: var(--fond);
    color: var(--texte);
    font-size: 14px;
    line-height: 1.6;
    resize: none;
    tab-size: 4;
  }

  /* Les résultats sont surlignés sur la copie du texte posée derrière : la zone devient transparente par-dessus. */
  textarea.sur-reflet {
    position: relative;
    z-index: 1;
    background: transparent;
  }

  /*
    Même police, mêmes marges, même retour à la ligne que la zone ; le texte est invisible, seuls les surlignages se voient.
    `--barre` réserve la place de la barre de défilement de la zone.
  */
  .reflet {
    position: absolute;
    inset: 0;
    z-index: 0;
    padding: calc(12px + var(--degagement, 0px)) calc(14px + var(--barre, 0px)) 12px 14px;
    overflow: hidden;
    border: 1px solid transparent;
    color: transparent;
    font-size: 14px;
    font-weight: 400;
    line-height: 1.6;
    overflow-wrap: break-word;
    white-space: pre-wrap;
    pointer-events: none;
    tab-size: 4;
  }

  /* Une ligne vide au bout, pour que la copie ait la hauteur de la zone quand le texte finit par un saut de ligne. */
  .reflet::after {
    content: '\A';
  }

  .reflet mark {
    background: color-mix(in srgb, var(--ambre) 35%, transparent);
    color: transparent;
  }

  .reflet mark.courante {
    background: color-mix(in srgb, var(--orange) 70%, transparent);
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
    gap: 8px;
    margin-left: auto;
  }

  /* Resserrés pour tenir sur une rangée sous le texte. */
  .actions :global(.bouton) {
    padding: 0 14px;
  }
</style>
