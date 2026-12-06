// Le motif du fond animé d'Aria MD, « Markdown qui se rend », donné à la fenêtre du socle. Les règles du fond (coupé, en
// pause, vitesse, nombre d'éléments) sont celles du socle ; ce motif dessine un élément à un instant donné, sans rien
// garder d'un appel à l'autre : tout se déduit de ce que le socle a tiré pour l'élément et de son avancée.
import type { ElementFond, HasardElement, MotifFond } from 'aria-interface';
import { caracteresEcrits, etape, opacite, partRendu, partSource, tirerModele, type Style } from './fondMarkdown';

/**
 * Une suite de nombres de 0 à 1 tirée de ce que le socle a tiré pour l'élément : la même à chaque image du passage, pour
 * que la ligne garde son modèle et ses mots.
 */
export function suiteDe(hasard: Pick<HasardElement, 'valeurs' | 'angle'>): () => number {
  const graines = [hasard.valeurs[1], hasard.valeurs[2], (hasard.angle / (Math.PI * 2)) % 1];
  let rang = 0;
  return () => {
    const graine = graines[rang % graines.length] ?? 0;
    const valeur = (graine + rang * 0.618_033_988_75) % 1;
    rang += 1;
    return valeur;
  };
}

/**
 * Où poser la ligne, en parts de la zone : de gauche à droite d'après le hasard, et en hauteur d'après la ligne tirée par le
 * socle (de 0,08 à 0,92), resserrée entre 0,2 et 0,84 pour ne passer ni sous le titre de la page ni sur la ligne d'état.
 */
export function placeDeLaLigne(valeur: number, ligne: number): { x: number; y: number } {
  const part = Math.min(1, Math.max(0, (ligne - 0.08) / 0.84));
  return { x: 0.03 + valeur * 0.5, y: 0.2 + part * 0.64 };
}

interface Teintes {
  texte: string;
  discret: string;
  cyan: string;
  bleu: string;
  orange: string;
  fond: string;
  panneau: string;
  ligne: string;
  policeCode: string;
  policeTexte: string;
}

/** Les couleurs et les polices du thème, lues une fois par canvas. */
const memoire = new WeakMap<HTMLCanvasElement, Teintes>();

function teintesDe(canvas: HTMLCanvasElement): Teintes {
  const connues = memoire.get(canvas);
  if (connues) return connues;
  const style = getComputedStyle(canvas);
  const lire = (nom: string) => style.getPropertyValue(nom).trim();
  const teintes: Teintes = {
    texte: lire('--texte'),
    discret: lire('--texte-2'),
    cyan: lire('--cyan'),
    bleu: lire('--bleu'),
    orange: lire('--orange'),
    fond: lire('--fond'),
    panneau: lire('--panneau'),
    ligne: lire('--ligne'),
    policeCode: lire('--police-code') || 'monospace',
    policeTexte: lire('--police') || 'sans-serif',
  };
  memoire.set(canvas, teintes);
  return teintes;
}

/** La police d'un morceau de texte rendu, et sa couleur. */
function mise(style: Style, taille: number, t: Teintes): { police: string; teinte: string } {
  switch (style) {
    case 'titre1':
      return { police: `700 ${taille * 1.6}px ${t.policeTexte}`, teinte: t.cyan };
    case 'titre2':
      return { police: `700 ${taille * 1.3}px ${t.policeTexte}`, teinte: t.cyan };
    case 'gras':
      return { police: `700 ${taille}px ${t.policeTexte}`, teinte: t.texte };
    case 'italique':
      return { police: `italic 500 ${taille}px ${t.policeTexte}`, teinte: t.discret };
    case 'surligne':
      return { police: `600 ${taille}px ${t.policeTexte}`, teinte: t.fond };
    case 'code':
      return { police: `500 ${taille * 0.95}px ${t.policeCode}`, teinte: t.cyan };
    case 'lien':
      return { police: `500 ${taille}px ${t.policeTexte}`, teinte: t.cyan };
    case 'puce':
      return { police: `700 ${taille}px ${t.policeTexte}`, teinte: t.bleu };
    default:
      return { police: `500 ${taille}px ${t.policeTexte}`, teinte: t.discret };
  }
}

export const motifMarkdown: MotifFond = ({ contexte, y, avance, ratio, largeur, hauteur, hasard }: ElementFond) => {
  const e = etape(avance);
  const base = 0.4 * opacite(e);
  if (base <= 0) return;
  const teintes = teintesDe(contexte.canvas);
  const modele = tirerModele(suiteDe(hasard));
  const place = placeDeLaLigne(hasard.valeurs[0], hauteur > 0 ? y / hauteur : 0);
  const gauche = place.x * largeur;
  const bas = place.y * hauteur;
  const taille = 14 * ratio * (0.9 + hasard.retard);
  contexte.textBaseline = 'alphabetic';

  const source = partSource(e);
  if (source > 0) {
    const caracteres = e.phase === 'ecriture' ? caracteresEcrits(e.progression, modele.source.length) : modele.source.length;
    const texte = modele.source.slice(0, caracteres);
    contexte.font = `500 ${taille}px ${teintes.policeCode}`;
    contexte.globalAlpha = base * source;
    contexte.fillStyle = teintes.bleu;
    contexte.fillText(texte, gauche, bas);
    // Le curseur d'écriture clignote au bout du texte, tant que la ligne s'écrit.
    if (e.phase === 'ecriture' && Math.floor(e.progression * 8) % 2 === 0) {
      contexte.fillStyle = teintes.cyan;
      contexte.fillRect(gauche + contexte.measureText(texte).width + 2 * ratio, bas - taille * 0.85, 1.5 * ratio, taille);
    }
  }

  const rendu = partRendu(e);
  if (rendu <= 0) return;
  contexte.globalAlpha = base * rendu;
  let x = gauche;
  for (const segment of modele.rendu) {
    const { police, teinte } = mise(segment.style, taille, teintes);
    contexte.font = police;
    const large = contexte.measureText(segment.texte).width;
    if (segment.style === 'surligne') {
      // Le surligné passe à l'orange : une pastille derrière, le texte sombre dessus.
      contexte.fillStyle = teintes.orange;
      contexte.fillRect(x - 3 * ratio, bas - taille * 0.95, large + 6 * ratio, taille * 1.3);
    } else if (segment.style === 'code') {
      contexte.fillStyle = teintes.panneau;
      contexte.fillRect(x - 4 * ratio, bas - taille * 0.95, large + 8 * ratio, taille * 1.3);
      contexte.strokeStyle = teintes.ligne;
      contexte.lineWidth = ratio;
      contexte.strokeRect(x - 4 * ratio, bas - taille * 0.95, large + 8 * ratio, taille * 1.3);
    } else if (segment.style === 'citation') {
      contexte.fillStyle = teintes.bleu;
      contexte.fillRect(x - 10 * ratio, bas - taille * 0.95, 3 * ratio, taille * 1.3);
    }
    contexte.fillStyle = teinte;
    contexte.fillText(segment.texte, x, bas);
    if (segment.style === 'barre' || segment.style === 'lien') {
      const trait = segment.style === 'barre' ? bas - taille * 0.3 : bas + 3 * ratio;
      contexte.fillRect(x, trait, large, Math.max(1, ratio));
    }
    x += large;
  }
};
