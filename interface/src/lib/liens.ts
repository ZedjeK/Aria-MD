// Les liens d'un document Markdown qui mènent à un autre document : lesquels se suivent, sans toucher à Rust.
//
// Ici on ne fait que reconnaître un lien relatif vers un fichier Markdown (`[voir](autre.md)`, `[guide](docs/guide.md#debut)`).
// Rust résout et vérifie ensuite le chemin (il reste dans le dossier du document ou dans le dossier ouvert) : cette
// reconnaissance sert à choisir ce qui se montre comme un lien qu'on peut ouvrir, rien de plus.

/** Un protocole (`https:`, `mailto:`, `file:`) ou une lettre de disque (`C:`) en tête d'adresse. */
const PROTOCOLE = /^[a-z][a-z0-9+.-]*:/i;

/** Les fichiers que l'appli ouvre. */
const EXTENSION_MARKDOWN = /\.(?:md|markdown)$/i;

/**
 * Le chemin relatif d'un lien vers un autre document Markdown, tel que Rust le résoudra (sans `#section`, sans `?requête`,
 * `%20` redevenu un espace) ; `null` si le lien ne mène pas à un document (adresse du web, lien dans la page, chemin
 * absolu, autre type de fichier).
 */
export function lienVersDocument(adresse: string): string | null {
  let reste = adresse.trim();
  const ancre = reste.indexOf('#');
  if (ancre !== -1) reste = reste.slice(0, ancre);
  const requete = reste.indexOf('?');
  if (requete !== -1) reste = reste.slice(0, requete);
  if (reste === '' || PROTOCOLE.test(reste) || reste.startsWith('/') || reste.startsWith('\\')) return null;
  let chemin: string;
  try {
    chemin = decodeURIComponent(reste);
  } catch {
    // Un « % » mal formé : ce n'est pas un chemin qu'on saura retrouver.
    return null;
  }
  return EXTENSION_MARKDOWN.test(chemin) ? chemin : null;
}
