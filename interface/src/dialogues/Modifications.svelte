<!--
  Le dialogue « Enregistrer les modifications ? », posé sur la page quand on ferme un onglet, ou la fenêtre, alors que le
  texte d'un onglet a des modifications non enregistrées. À la fermeture de la fenêtre, il revient pour chaque onglet modifié.
-->
<script lang="ts">
  import { ASavoir, Bouton, Dialogue, Panneau } from 'aria-interface';

  interface Props {
    nom: string;
    /** Un enregistrement est en cours : rien ne se ferme ni ne se choisit avant la fin. */
    occupe: boolean;
    enregistrer: () => void;
    abandonner: () => void;
    annuler: () => void;
  }

  let { nom, occupe, enregistrer, abandonner, annuler }: Props = $props();
</script>

<Dialogue titre="Enregistrer les modifications ?" fermer={() => !occupe && annuler()}>
  <ASavoir>Rien n'est écrit tant que tu n'as pas choisi. « Annuler » te laisse sur le document, et rien ne se ferme.</ASavoir>

  <Panneau titre="Modifications non enregistrées" accentue>
    <p>
      « <strong>{nom}</strong> » a des modifications qui ne sont pas enregistrées. Si tu ne les enregistres pas,
      elles sont perdues.
    </p>
  </Panneau>

  {#snippet pied()}
    <Bouton genre="discret" desactive={occupe} onclick={annuler}>Annuler</Bouton>
    <Bouton desactive={occupe} onclick={abandonner}>Ne pas enregistrer</Bouton>
    <Bouton genre="principal" desactive={occupe} onclick={enregistrer}>Enregistrer</Bouton>
  {/snippet}
</Dialogue>

<style>
  p {
    margin: 0;
  }
</style>
