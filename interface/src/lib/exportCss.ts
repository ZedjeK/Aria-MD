// La feuille de style des pages HTML exportées : elle est écrite dans la page elle-même (rien n'est chargé d'ailleurs). Clair
// par défaut ; sombre à l'écran si le système le demande ; toujours clair à l'impression. Les couleurs de la coloration du
// code sont des variables, pour tenir dans les deux thèmes avec les mêmes règles.

/** Le thème clair, aussi celui de l'impression. */
const CLAIR = `--fond:#ffffff;--texte:#1f2328;--texte-2:#59636e;--ligne:#d1d9e0;--panneau:#f6f8fa;--lien:#0969da;--marque:#fff1a8;--citation:#8c959f;--mc:#cf222e;--ti:#8250df;--no:#0550ae;--ch:#0a3069;--bu:#953800;--co:#59636e;--na:#116329;--se:#0550ae;--pu:#7d4e00;--ad:#116329;--de:#82071e;--ad-fond:#dafbe1;--de-fond:#ffebe9;`;

/** Le thème sombre, celui des systèmes réglés ainsi, à l'écran seulement. */
const SOMBRE = `--fond:#0d1117;--texte:#e6edf3;--texte-2:#9198a1;--ligne:#3d444d;--panneau:#151b23;--lien:#4493f8;--marque:#5a4a00;--citation:#3d444d;--mc:#ff7b72;--ti:#d2a8ff;--no:#79c0ff;--ch:#a5d6ff;--bu:#ffa657;--co:#8b949e;--na:#7ee787;--se:#58a6ff;--pu:#f2cc60;--ad:#aff5b4;--de:#ffdcd7;--ad-fond:#033a16;--de-fond:#67060c;`;

export const CSS_EXPORT = `
:root{color-scheme:light dark;${CLAIR}}
@media screen and (prefers-color-scheme:dark){:root{${SOMBRE}}}
*{box-sizing:border-box}
body{margin:0;background:var(--fond);color:var(--texte);font:16px/1.65 system-ui,"Segoe UI",Roboto,sans-serif}
.document{max-width:820px;margin:0 auto;padding:32px 24px 64px;overflow-wrap:anywhere}
h1,h2,h3,h4,h5,h6{margin:1.4em 0 .5em;line-height:1.25;font-weight:600}
h1{padding-bottom:.3em;border-bottom:1px solid var(--ligne);font-size:2em}
h2{padding-bottom:.3em;border-bottom:1px solid var(--ligne);font-size:1.5em}
h3{font-size:1.25em}h4{font-size:1em}h5{font-size:.875em}
h6{color:var(--texte-2);font-size:.85em}
.document>:first-child{margin-top:0}
p{margin:0 0 1em}
a{color:var(--lien)}
del{color:var(--texte-2)}
mark{padding:0 3px;background:var(--marque);color:inherit}
code{padding:.15em .35em;border-radius:4px;background:var(--panneau);font:.9em ui-monospace,"Cascadia Mono",Consolas,monospace}
pre{margin:0 0 1em;padding:14px 16px;overflow-x:auto;border:1px solid var(--ligne);border-radius:6px;background:var(--panneau);line-height:1.5}
pre code{padding:0;background:none;font-size:.88em;white-space:pre}
blockquote{margin:0 0 1em;padding:0 1em;border-left:4px solid var(--citation);color:var(--texte-2)}
ul,ol{margin:0 0 1em;padding-left:2em}
li{margin:.25em 0}
.serree p{margin:0}
li.tache{display:flex;gap:.5em;margin-left:-1.4em;list-style:none}
li.tache>div{flex:1;min-width:0}
li.tache input{flex:none;margin:.45em 0 0}
hr{margin:1.5em 0;border:0;border-top:1px solid var(--ligne)}
.tableau{margin:0 0 1em;overflow-x:auto}
table{border-collapse:collapse}
th,td{padding:6px 13px;border:1px solid var(--ligne)}
th{background:var(--panneau);font-weight:700}
.gauche{text-align:left}.centre{text-align:center}.droite{text-align:right}
.image{display:inline-block;padding:1px 8px;border:1px dashed var(--ligne);color:var(--texte-2);font-size:.85em}
.hljs-doctag,.hljs-keyword,.hljs-template-tag,.hljs-template-variable,.hljs-type,.hljs-variable.language_{color:var(--mc)}
.hljs-title,.hljs-title.class_,.hljs-title.function_{color:var(--ti)}
.hljs-attr,.hljs-attribute,.hljs-literal,.hljs-meta,.hljs-number,.hljs-operator,.hljs-variable,.hljs-selector-attr,.hljs-selector-class,.hljs-selector-id{color:var(--no)}
.hljs-regexp,.hljs-string{color:var(--ch)}
.hljs-built_in,.hljs-symbol{color:var(--bu)}
.hljs-comment,.hljs-code,.hljs-formula{color:var(--co)}
.hljs-name,.hljs-quote,.hljs-selector-tag,.hljs-selector-pseudo{color:var(--na)}
.hljs-section{color:var(--se);font-weight:700}
.hljs-bullet{color:var(--pu)}
.hljs-emphasis{font-style:italic}
.hljs-strong{font-weight:700}
.hljs-addition{background:var(--ad-fond);color:var(--ad)}
.hljs-deletion{background:var(--de-fond);color:var(--de)}
@media print{body{font-size:11pt}.document{max-width:none;padding:0}pre{white-space:pre-wrap;overflow:visible}pre,table,blockquote,img{break-inside:avoid}h1,h2,h3,h4,h5,h6{break-after:avoid}a{color:inherit}}
`
  .trim()
  .replace(/\n+/g, '\n');
