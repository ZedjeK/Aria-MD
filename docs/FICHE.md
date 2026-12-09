# Fiche projet : Aria MD

Ce que cette appli a de propre. À relire avant toute modification, et à tenir à
jour quand l'appli change.

| | |
| --- | --- |
| Nom | Aria MD (dépôt et exe : `Aria-MD`) |
| Promesse | Éditeur et lecteur Markdown simple : code et aperçu, plan cliquable, raccourcis de mise en forme, 100 % local |
| Symbole de la cartouche | un M↓ (la marque Markdown), dans `docs/symbole.svg` |
| Fond animé | « Markdown qui se rend » (`interface/src/lib/motif.ts`, motif donné à la fenêtre du socle) : des lignes de Markdown fantômes (`# Titre`, `**gras**`, `==surligné==`, listes, citation, code, lien) s'écrivent, se rendent, restent, puis s'effacent, le temps d'un passage ; aléatoires : le départ, la place, le contenu et ce qui se rend ; nombre par défaut : celui du socle, 2 à 5 ; réglages `fond.actif`, `fond.vitesse`, `fond.minimum`, `fond.maximum` ; zone principale seulement, en pause fenêtre cachée, coupé si Windows demande moins d'animations |
| Stack | Rust, Tauri 2, Svelte 5 (TypeScript) |
| Socle | la version épinglée dans `appli/Cargo.toml` et `interface/package.json` |
| Mise en page | page « Éditeur » pleine (toute la largeur de la fenêtre), sans titre de page : barre d'outils en haut, texte et aperçu qui prennent la hauteur libre, Plan à droite ; le Plan et la barre d'outils se replient depuis le menu latéral (option « Affichage », gardée dans `reglages.json`, clé `appli.affichage`) ; la largeur du Plan se règle à la poignée (200 à 640 px, gardée aussi) ; le menu latéral liste les dix derniers fichiers (« Récents ») ; les documents sont ouverts dans des onglets (vingt au plus), chacun avec sa vue ; un dossier s'ouvre en arborescence (section « Dossier » : documents `.md` et `.markdown`, lecture à la demande, mille éléments au plus par dossier, ni éléments cachés ni liens ; Rust ne lit et n'ouvre que ce qui est dans le dossier choisi, `src/arbre.rs`) ; Ctrl+F et Ctrl+H ouvrent une barre Chercher / Remplacer au-dessus du texte (recherche littérale, casse et mot entier en option, résultats surlignés derrière la zone de texte, tout côté interface : `lib/recherche.ts`) ; dans l'aperçu, un lien relatif vers un autre document Markdown s'ouvre dans un onglet (Rust résout le lien depuis le fichier de l'onglet source et le garde dans le dossier du document, ou dans le dossier ouvert si le document y est : jamais de `..` qui en sort, de chemin absolu, de protocole, de `:` ni de lien sur le trajet ; `src/liens.rs`) ; « Exporter HTML » écrit une page autonome (sans script, image ni connexion : `lib/exportHtml.ts`, fichier `.html` ou `.htm` seulement, `src/export.rs`) et « Exporter PDF » (Ctrl+P) imprime le seul document sur fond clair (`lib/impression.ts`) |
| Modules en option | `fichiers` : fenêtres « Ouvrir » et « Enregistrer sous », glisser-déposer, fichiers ouverts depuis l'Explorateur, association des `.md` (case décochée d'office) |
| Moteurs et modèles | aucun |
| Droits administrateur | non |
| Démarrage automatique | non |
| Installation | dans `%USERPROFILE%\.Aria-MD\programme`, comme toute appli Aria (décision 0008) |
| Port local (interface web) | aucun |
| Données de l'utilisateur | `%USERPROFILE%\.Aria-MD` : réglages (`reglages.json`, dont le choix d'affichage du Plan et des raccourcis), les dix derniers fichiers ouverts ou enregistrés (`recents.json` : chemins complets, écrits seulement par l'appli, qui ne rouvre que ceux qui y figurent), journal des 500 dernières opérations (`journal.json`, avec le nom des documents ouverts ou enregistrés ; une restauration y note le chemin complet), `sauvegardes\` : avant chaque enregistrement qui remplace un document, une copie datée, dix au plus par document, restaurable depuis le Journal, avec le registre `index.json` (chemin complet d'origine) ; `sauvegardes\brouillon\` : le texte non enregistré de chaque onglet modifié (`<numéro>.json`, cinquante au plus ; l'ancien brouillon unique `brouillon.json` est lu comme les autres), effacé dès qu'il est enregistré, abandonné ou que l'onglet est fermé ; la version précédente de l'appli ; `programme\` ; `cache\` ; secrètes : aucune |
| Écritures hors du dossier de données | les documents que l'utilisateur enregistre, à l'endroit qu'il choisit, par un provisoire `.<nom>.aria-md.tmp` à côté, avec une copie préalable dans `sauvegardes\` ; les pages HTML que l'utilisateur exporte, dans le fichier `.html` ou `.htm` qu'il choisit (jamais dans un document, avec la même copie préalable ; le PDF passe par l'impression de Windows, qui écrit où l'utilisateur le dit) ; le raccourci du Bureau, si la case est cochée à l'installation ; l'association des `.md` dans `HKCU\Software\Classes`, seulement si la case est cochée ; ni démarrage automatique |
| Données reprises d'une ancienne version | aucune reprise à faire : la 0.1.0 utilisait le même dossier et le même `reglages.json`. Ses copies de `sauvegardes\documents\` restent en place, mais le Journal ne les liste pas |
| Connexions sortantes | `api.github.com`, `repos/ZedjeK/Aria-MD/releases/latest` : vérification des mises à jour, au lancement, désactivable ; sur clic de l'utilisateur : téléchargement du zip et de son empreinte depuis `github.com` et son hôte de téléchargement, SHA-256 vérifié avant installation. Aucune autre : l'aperçu ne charge ni image ni ressource distante |
| Composants tiers embarqués | socle des applis Aria (`aria-coeur`, `aria-interface`), Tauri 2, Svelte 5, highlight.js 11 (coloration du code, BSD-3-Clause), polices Space Grotesk et IBM Plex Mono ; le moteur Markdown de l'aperçu est écrit pour l'appli ; détail dans `LICENCES-TIERS.txt` |
| Réussite de la v0.1 | un `.md` de 2 000 lignes s'ouvre et se réenregistre sans différence d'octet hors des modifications de l'utilisateur ; un clic sur n'importe quel titre du plan amène l'éditeur et l'aperçu dessus |
| Prochaine version : objectif | passer sur le socle partagé sans perdre une fonction de la 0.1.0 |
| Non-objectifs | pas d'édition « WYSIWYG », pas de synchronisation en ligne, pas d'export vers d'autres formats que HTML et PDF |
| Plateformes | Windows 11 et Windows 10 22H2, en x64 |
| Budget | exe de 8 Mo au plus (relevé dans `BUILDINFO.txt`), mémoire au repos de 350 Mo au plus, processus WebView2 compris, ouverture en 3 s au plus (relevés dans la recette) |

Les lignes « à renseigner » se complètent avant la première ligne de code.
