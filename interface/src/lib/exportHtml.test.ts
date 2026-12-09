import { describe, expect, it } from 'vitest';
import { echapper, nomDeLExport, versHtml } from './exportHtml';
import { analyser } from './markdown';

/** La page exportée pour ce texte Markdown. */
const page = (texte: string, titre = 'essai'): string => versHtml(analyser(texte), titre);

/** Le corps seul de la page : ce qui est dans `<main>`. */
function corps(texte: string): string {
  const html = page(texte);
  const debut = html.indexOf('<main class="document">') + '<main class="document">'.length;
  return html.slice(debut, html.indexOf('</main>'));
}

describe('la page exportée', () => {
  it('est une page complète, en français, en UTF-8', () => {
    const html = page('# Titre');
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain('<title>essai</title>');
  });

  it('interdit à la page tout ce qui n’est pas son propre style : ni script, ni image, ni réseau', () => {
    const html = page('# Titre\n\n```js\nconst x = 1;\n```\n\n[web](https://exemple.fr) ![image](https://exemple.fr/x.png)');
    expect(html).toContain(`http-equiv="Content-Security-Policy"`);
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<link\b/i);
    expect(html).not.toMatch(/<img\b/i);
    expect(html).not.toMatch(/<iframe|<object|<embed|<form/i);
    expect(html).not.toMatch(/\burl\(|@import/i);
    expect(html).not.toMatch(/\son[a-z]+=/i);
    expect(html).not.toMatch(/\sstyle=/i);
  });

  it('ne contient aucun chemin de l’utilisateur', () => {
    const html = page('# Titre', 'notes');
    expect(html).not.toMatch(/[A-Z]:\\/);
    expect(html).not.toMatch(/Users/);
  });

  it('échappe le titre : il ne peut pas fermer la balise ni ouvrir un script', () => {
    const html = page('# a', '</title><script>alert(1)</script>');
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('<title>&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;</title>');
  });
});

describe('le texte', () => {
  it('échappe tout ce qui pourrait devenir une balise', () => {
    const html = corps('Du <script>alert(1)</script> & des "guillemets" et <b>gras</b>');
    // Quelle que soit la casse : le navigateur lit `<SCRIPT>` comme `<script>`.
    expect(html.toLowerCase()).not.toContain('<script');
    expect(html.toLowerCase()).not.toContain('<b>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; des &quot;guillemets&quot;');
  });

  it('rend les titres, paragraphes et mises en forme', () => {
    const html = corps('# Un\n\n###### Six\n\nUn **gras**, un *italique*, un ~~barré~~, un ==surligné==, un <u>souligné</u> et `du code`.');
    expect(html).toContain('<h1>Un</h1>');
    expect(html).toContain('<h6>Six</h6>');
    expect(html).toContain('<strong>gras</strong>');
    expect(html).toContain('<em>italique</em>');
    expect(html).toContain('<del>barré</del>');
    expect(html).toContain('<mark>surligné</mark>');
    expect(html).toContain('<u>souligné</u>');
    expect(html).toContain('<code>du code</code>');
  });

  it('garde les sauts de ligne forcés', () => {
    expect(corps('ligne un\\\nligne deux')).toContain('<br>');
  });
});

describe('les liens', () => {
  it('garde les adresses du web et les courriels, sans suivre le référent', () => {
    const html = corps('[web](https://exemple.fr/a?b=1&c=2) et [mail](mailto:moi@exemple.fr)');
    expect(html).toContain('<a href="https://exemple.fr/a?b=1&amp;c=2" rel="noopener noreferrer">web</a>');
    expect(html).toContain('<a href="mailto:moi@exemple.fr" rel="noopener noreferrer">mail</a>');
  });

  it('ne fabrique jamais un lien dangereux : il reste du texte', () => {
    for (const adresse of ['javascript:alert(1)', 'data:text/html,<b>x</b>', 'file:///C:/secret.txt', 'vbscript:x', 'JaVaScRiPt:alert(1)']) {
      const html = corps(`[clic](${adresse})`);
      expect(html, adresse).not.toMatch(/<a\b/);
      expect(html, adresse).toContain('clic');
    }
  });

  it('ne laisse pas une adresse sortir de son attribut', () => {
    const html = corps('[x](https://exemple.fr/"onmouseover="alert(1))');
    // Les guillemets sont échappés : tout reste dans la valeur de `href`, et la balise n'a que ses deux attributs.
    expect(html).toMatch(/^<p><a href="[^"]*" rel="noopener noreferrer">x<\/a><\/p>$/);
    expect(html).toContain('&quot;onmouseover=&quot;');
  });

  it('transforme un lien vers un document Markdown en lien vers sa page HTML', () => {
    const html = corps('[beta](beta.md) [guide](docs/mon%20guide.md#debut) [notes](notes.markdown) [haut](../README.MD)');
    expect(html).toContain('<a href="beta.html">beta</a>');
    expect(html).toContain('<a href="docs/mon%20guide.html">guide</a>');
    expect(html).toContain('<a href="notes.html">notes</a>');
    expect(html).toContain('<a href="../README.html">haut</a>');
  });

  it('laisse en texte un lien relatif qui ne mène pas à un document', () => {
    const html = corps('[autre](notes.txt) [section](#titre) [abs](C:\\x.md)');
    expect(html).not.toMatch(/<a\b/);
  });
});

describe('les images', () => {
  it('ne sont jamais chargées : on montre leur texte alternatif', () => {
    const html = corps('![un chat](https://exemple.fr/chat.png) ![](x.png)');
    expect(html).not.toMatch(/<img/i);
    expect(html).toContain('<span class="image">Image : un chat</span>');
    expect(html).toContain('<span class="image">Image : sans texte</span>');
  });
});

describe('le code', () => {
  it('colore un bloc dont le langage est écrit, avec des classes seulement', () => {
    const html = corps('```powershell\nGet-ChildItem -Path C:\\ | Where-Object { $_.Length -gt 5 }\n```');
    expect(html).toContain('<pre><code class="language-powershell">');
    expect(html).toMatch(/<span class="hljs-[a-z_ -]+">/);
  });

  it('échappe le code, coloré ou non', () => {
    const html = corps('```\n<script>alert("x")</script>\n```');
    expect(html).not.toMatch(/<script>alert/);
    expect(html).toContain('&lt;');
    const colore = corps('```html\n<script>alert("x")</script>\n```');
    expect(colore).not.toMatch(/<script>alert/);
  });

  it('n’écrit pas dans l’attribut de classe un langage étrange', () => {
    const html = corps('```a"onclick="x\ncode\n```');
    expect(html).not.toMatch(/onclick=/);
  });
});

describe('les blocs', () => {
  it('rend les listes, ordonnées avec leur départ, et les tâches avec des cases', () => {
    const html = corps('- un\n- deux\n\n3. trois\n4. quatre\n\n- [x] fait\n- [ ] à faire');
    expect(html).toContain('<ul');
    expect(html).toContain('<ol start="3"');
    expect(html).toContain('<input type="checkbox" disabled checked>');
    expect(html).toContain('<input type="checkbox" disabled>');
  });

  it('rend une citation et un séparateur', () => {
    const html = corps('> cité\n\n---\n\nsuite');
    expect(html).toContain('<blockquote>');
    expect(html).toContain('<hr>');
  });

  it('rend un tableau avec ses alignements, par classes', () => {
    const html = corps('| a | b | c |\n| :-- | :-: | --: |\n| 1 | 2 | 3 |');
    expect(html).toContain('<table>');
    expect(html).toContain('<th class="gauche">a</th>');
    expect(html).toContain('<th class="centre">b</th>');
    expect(html).toContain('<td class="droite">3</td>');
  });

  it('rend une page même pour un texte vide', () => {
    const html = page('');
    expect(html).toContain('<main class="document"></main>');
  });
});

describe('echapper', () => {
  it('remplace les cinq caractères dangereux', () => {
    expect(echapper(`<a href="x" title='y'>&</a>`)).toBe('&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  });
});

describe('nomDeLExport', () => {
  it('propose le nom du document avec l’extension .html', () => {
    expect(nomDeLExport('notes.md')).toBe('notes.html');
    expect(nomDeLExport('Guide.MARKDOWN')).toBe('Guide.html');
    expect(nomDeLExport('lisez-moi.txt')).toBe('lisez-moi.html');
  });

  it('propose « Sans titre.html » pour un document sans fichier', () => {
    expect(nomDeLExport(null)).toBe('Sans titre.html');
    expect(nomDeLExport('')).toBe('Sans titre.html');
  });
});
