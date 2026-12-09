// Point d'entrée de l'interface d'Aria MD : le socle (aria-interface) charge les polices et le thème, puis montre
// la vue de la fenêtre : celle de l'appli (App.svelte) dans la fenêtre principale, la sienne dans les autres.
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { demarrer } from 'aria-interface';
import App from './App.svelte';
import FenetreApercu from './pages/FenetreApercu.svelte';

// La fenêtre de l'aperçu détaché (Rust, apercu.rs) a sa propre vue ; les autres sont celles du socle.
export default demarrer(getCurrentWebview().label === 'apercu' ? FenetreApercu : App);
