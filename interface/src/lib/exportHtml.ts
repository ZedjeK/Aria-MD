// L'export d'un document en page HTML autonome : un seul fichier, avec son style, qui s'ouvre dans n'importe quel navigateur.
//
// La page est fabriquée à partir de l'arbre du moteur Markdown (markdown.ts), comme l'aperçu, et jamais à partir de HTML
// que le document contiendrait : chaque morceau de texte est échappé. La page elle-même se défend : sa politique de
// sécurité (`default-src 'none'`) lui interdit tout script, toute image et toute connexion ; elle ne contient ni script,
// ni image, ni police, ni attribut `style` ni gestionnaire d'événement.
//
// Les liens : une adresse `http(s):` ou `mailto:` reste un lien ; un lien relatif vers un document Markdown devient un lien
// vers sa page HTML (`autre.md` → `autre.html`) ; tout le reste (`javascript:`, `data:`, `file:`, chemin absolu…) n'est
// plus qu'un texte. Une image n'est pas chargée : on montre son texte alternatif, comme l'aperçu.
import { colorer, type NoeudCode } from './coloration';
import { CSS_EXPORT } from './exportCss';
import { lienVersDocument } from './liens';
import type { Alignement, Bloc, EnLigne } from './markdown';

/** Le texte, sûr dans une page ou dans la valeur d'un attribut entre guillemets. */
export function echapper(texte: string): string {
  return texte
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Les adresses qu'une page exportée garde comme liens : le web et le courrier. */
const ADRESSE_SURE = /^(?:https?:|mailto:)/i;

/** Une classe de coloration qu'on accepte d'écrire : des lettres, chiffres, tirets, soulignements et espaces. */
const CLASSE_SURE = /^[\w -]{1,80}$/;

/** Un langage qu'on accepte d'écrire dans `class="language-…"`. */
const LANGAGE_SUR = /^[\w+#.-]{1,30}$/;

/** Le chemin d'un lien vers un document Markdown, devenu celui de sa page HTML. */
function versLaPage(chemin: string): string {
  return encodeURI(chemin.replaceAll('\\', '/').replace(/\.(?:md|markdown)$/i, '.html'));
}

function lien(noeud: Extract<EnLigne, { type: 'lien' }>): string {
  const dedans = enLigne(noeud.enfants);
  const adresse = noeud.adresse.trim();
  if (ADRESSE_SURE.test(adresse)) {
    return `<a href="${echapper(adresse)}" rel="noopener noreferrer">${dedans}</a>`;
  }
  const document = lienVersDocument(adresse);
  return document === null ? dedans : `<a href="${echapper(versLaPage(document))}">${dedans}</a>`;
}

function enLigneUn(noeud: EnLigne): string {
  switch (noeud.type) {
    case 'texte':
      return echapper(noeud.texte);
    case 'gras':
      return `<strong>${enLigne(noeud.enfants)}</strong>`;
    case 'italique':
      return `<em>${enLigne(noeud.enfants)}</em>`;
    case 'barre':
      return `<del>${enLigne(noeud.enfants)}</del>`;
    case 'surligne':
      return `<mark>${enLigne(noeud.enfants)}</mark>`;
    case 'souligne':
      return `<u>${enLigne(noeud.enfants)}</u>`;
    case 'code':
      return `<code>${echapper(noeud.texte)}</code>`;
    case 'lien':
      return lien(noeud);
    case 'image':
      return `<span class="image">Image : ${echapper(noeud.alt === '' ? 'sans texte' : noeud.alt)}</span>`;
    case 'saut':
      return '<br>';
  }
}

function enLigne(noeuds: readonly EnLigne[]): string {
  return noeuds.map(enLigneUn).join('');
}

/** Le code coloré, en `<span class="hljs-…">` : seules les classes de highlight.js sont écrites. */
function codeColore(noeuds: readonly NoeudCode[]): string {
  return noeuds
    .map((noeud) => {
      if ('texte' in noeud) return echapper(noeud.texte);
      const dedans = codeColore(noeud.enfants);
      return CLASSE_SURE.test(noeud.classe) ? `<span class="${noeud.classe}">${dedans}</span>` : dedans;
    })
    .join('');
}

/** La classe d'alignement d'une cellule ; rien pour l'alignement par défaut. */
function alignement(valeur: Alignement | undefined): string {
  return valeur === 'gauche' || valeur === 'centre' || valeur === 'droite' ? ` class="${valeur}"` : '';
}

function bloc(b: Bloc): string {
  switch (b.type) {
    case 'titre':
      return `<h${b.niveau}>${enLigne(b.enfants)}</h${b.niveau}>`;
    case 'paragraphe':
      return `<p>${enLigne(b.enfants)}</p>`;
    case 'citation':
      return `<blockquote>${blocs(b.enfants)}</blockquote>`;
    case 'liste': {
      const balise = b.ordonnee ? 'ol' : 'ul';
      const debut = b.ordonnee && b.debut !== 1 ? ` start="${b.debut}"` : '';
      const classe = b.serree ? ' class="serree"' : '';
      const items = b.items
        .map((item) => {
          const case_ = item.tache === null ? '' : `<input type="checkbox" disabled${item.tache ? ' checked' : ''}> `;
          return `<li${item.tache === null ? '' : ' class="tache"'}>${case_}<div>${blocs(item.enfants)}</div></li>`;
        })
        .join('');
      return `<${balise}${debut}${classe}>${items}</${balise}>`;
    }
    case 'code': {
      const langage = b.langage.trim();
      const classe = LANGAGE_SUR.test(langage) ? ` class="language-${echapper(langage.toLowerCase())}"` : '';
      const coloration = colorer(b.texte, b.langage);
      const contenu = coloration === null ? echapper(b.texte) : codeColore(coloration.noeuds);
      return `<pre><code${classe}>${contenu}</code></pre>`;
    }
    case 'separateur':
      return '<hr>';
    case 'tableau': {
      const entete = b.entete.map((c, k) => `<th${alignement(b.alignements[k])}>${enLigne(c)}</th>`).join('');
      const lignes = b.lignes
        .map(
          (r) =>
            `<tr>${r.map((c, k) => `<td${alignement(b.alignements[k])}>${enLigne(c)}</td>`).join('')}</tr>`,
        )
        .join('');
      return `<div class="tableau"><table><thead><tr>${entete}</tr></thead><tbody>${lignes}</tbody></table></div>`;
    }
  }
}

function blocs(liste: readonly Bloc[]): string {
  return liste.map(bloc).join('\n');
}

/** La page HTML complète d'un document. `titre` est le nom du document, sans son extension. */
export function versHtml(arbre: readonly Bloc[], titre: string): string {
  return [
    '<!doctype html>',
    '<html lang="fr">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`,
    `<title>${echapper(titre)}</title>`,
    `<style>\n${CSS_EXPORT}\n</style>`,
    '</head>',
    '<body>',
    `<main class="document">${blocs(arbre)}</main>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

/** Le nom proposé pour la page exportée : celui du document, avec `.html` ; « Sans titre.html » sans fichier. */
export function nomDeLExport(nom: string | null): string {
  const sansExtension = (nom ?? '').replace(/\.[^./\\]+$/, '');
  return `${sansExtension === '' ? 'Sans titre' : sansExtension}.html`;
}
