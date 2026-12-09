<!--
  La fenêtre de l'aperçu détaché : le rendu du document de l'onglet actif, seul, pour le poser sur un autre écran. Elle
  ne tient rien : la fenêtre principale envoie le texte, le défilement et le titre visé par le Plan ; un clic sur un lien
  lui est renvoyé. Son cadre (réduire, agrandir, fermer) est celui de Windows.
-->
<script lang="ts">
  import { messageErreur } from 'aria-interface';
  import { onMount, tick } from 'svelte';
  import {
    ecouterApercuAller,
    ecouterApercuContenu,
    ecouterApercuDefile,
    lireApercu,
    suivreLienApercu,
    type ApercuMontre,
  } from '../lib/api';
  import Apercu from '../lib/composants/Apercu.svelte';
  import { positionDeFraction } from '../lib/defilement';
  import { analyser } from '../lib/markdown';

  let montre = $state.raw<ApercuMontre | null>(null);
  let erreur = $state('');
  let cadre = $state<HTMLElement | null>(null);

  const blocs = $derived(montre === null ? [] : analyser(montre.contenu));

  /** Montre ce document ; le même onglet garde son défilement, un autre prend celui qu'on lui donne. */
  async function recevoir(nouveau: ApercuMontre) {
    const autre = montre?.onglet !== nouveau.onglet;
    montre = nouveau;
    erreur = '';
    if (!autre) return;
    await tick();
    defiler(nouveau.part);
  }

  function defiler(part: number) {
    if (cadre) cadre.scrollTop = positionDeFraction(part, cadre.scrollHeight, cadre.clientHeight);
  }

  function aller(ligne: number) {
    const titre = cadre?.querySelector(`:is(h1, h2, h3, h4, h5, h6)[data-ligne="${ligne}"]`);
    if (cadre && titre) cadre.scrollTop += titre.getBoundingClientRect().top - cadre.getBoundingClientRect().top - 8;
  }

  async function ouvrirLien(lien: string) {
    if (montre === null) return;
    try {
      await suivreLienApercu(montre.onglet, lien);
    } catch (e) {
      erreur = messageErreur(e);
    }
  }

  /** Ctrl+P imprimerait la fenêtre telle quelle : l'export se fait depuis la fenêtre principale. */
  function raccourci(e: KeyboardEvent) {
    if (e.ctrlKey && e.key.toLowerCase() === 'p') e.preventDefault();
  }

  onMount(() => {
    const arrets = [ecouterApercuContenu((m) => void recevoir(m)), ecouterApercuDefile(defiler), ecouterApercuAller(aller)];
    void (async () => {
      try {
        // L'écoute d'abord : un envoi arrivé pendant la lecture est plus récent qu'elle.
        await Promise.all(arrets);
        const retenu = await lireApercu();
        if (retenu !== null && montre === null) await recevoir(retenu);
      } catch (e) {
        erreur = `L'aperçu n'a pas pu se charger : ${messageErreur(e)}`;
      }
    })();
    return () => {
      for (const arret of arrets) void arret.then((f) => f());
    };
  });
</script>

<svelte:window onkeydown={raccourci} />

<main class="fenetre" bind:this={cadre}>
  {#if erreur !== ''}
    <p class="erreur" role="alert">{erreur}</p>
  {/if}
  <Apercu {blocs} ouvrirLien={(lien) => void ouvrirLien(lien)} />
</main>

<style>
  .fenetre {
    height: 100%;
    padding: 20px 28px;
    overflow-y: auto;
    background: var(--fond);
  }

  .erreur {
    margin: 0 0 12px;
    color: var(--orange);
  }
</style>
