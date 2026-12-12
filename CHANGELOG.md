# Journal des versions

Un bloc par version, le plus récent en haut. Les notes complètes d'une version
sont dans `docs/releases/`.

## Non publié

## 0.4.0 - 2026-12-12

### Ajouté

- Un petit bouton, collé à l’onglet « Double », change le sens de cette vue : le code et l’aperçu côte à côte, ou l’un sous l’autre. Sans choix de ta part, le sens suit la largeur de la fenêtre comme avant.
- La dernière vue choisie (Code, Aperçu ou Double) et le sens de la vue Double sont gardés d’un lancement à l’autre, et un onglet neuf s’ouvre dans cette vue.

### Modifié

- La barre d’outils est plus fine et mieux rangée : une seule rangée de petits boutons plats, par groupes séparés d’un trait (titres, mise en forme, listes, blocs, insertions), avec des dessins pour les listes, les blocs et les insertions. La liste des langages se pose juste après le bloc de code. Le nom de chaque bouton et son raccourci restent dans l’infobulle ; dans une fenêtre étroite, les groupes passent à la ligne.
- Le README dit que WebView2, le moteur d’affichage de l’appli, peut ouvrir ses propres connexions vers des serveurs de Microsoft, et pourquoi l’appli n’a pas de correcteur orthographique.

## 0.3.2 - 2026-12-11

### Modifié

- Socle des applis Aria 2.9.0 : les chemins longs passent à la ligne dans le Journal et les Paramètres, les pastilles
  de la barre du haut se resserrent dans une petite fenêtre, un message reste en vue quand la page défile, et une
  recherche de mise à jour qui échoue se note au journal.
- La plus petite fenêtre avec le Plan seul passe à 900 × 630, le nouveau socle ayant des marges un peu plus larges.

### Corrigé

- Rouvrir un panneau près du bord de l’écran ne fait plus dépasser la fenêtre de quelques pixels.

## 0.3.1 - 2026-12-10

### Corrigé

- Dans une petite fenêtre, les boutons ne se chevauchent plus : la page défile quand la place manque, et le code comme l’aperçu gardent une hauteur lisible. Les boutons sous le texte tiennent sur moins de rangées, et le nom du document n’est plus répété au-dessus de lui.
- La fenêtre a une taille minimale qui suit les panneaux affichés : 1100 × 750 avec la barre d’outils, 900 × 620 avec le Plan seul, 900 × 600 sans les deux, jamais plus que l’écran. Elle s’agrandit d’elle-même quand un panneau se rouvre. Les boutons « Plan » et « Outils » du menu sont côte à côte.

## 0.3.0 - 2026-12-10

### Ajouté

- Dans la zone de texte, Entrée continue une liste (et l’arrête sur un élément vide), Tab indente et Maj+Tab retire l’indentation ; Échap puis Tab quitte la zone au clavier. Le nombre de mots s’affiche sous le texte.
- L’aperçu se détache dans sa propre fenêtre (bouton « Détacher l’aperçu »), à poser sur un second écran ou à côté de l’éditeur : la fenêtre principale ne montre alors que le code. L’aperçu détaché suit la frappe, l’onglet affiché, le défilement du code et les clics dans le Plan ; un lien vers un autre document l’ouvre dans un onglet. Sa fenêtre est une fenêtre de Windows ordinaire (réduire, agrandir, redimensionner) ; sa place est gardée dans `fenetre-apercu.json`, dans le dossier de données. Elle se rattache par sa croix, par « Rattacher l’aperçu » ou en choisissant « Aperçu » ou « Double », se ferme avec l’appli et ne se rouvre pas seule au lancement.
- Le menu latéral a une option « Affichage » : deux boutons, Plan et Outils, qui se colorient quand ils sont actifs, pour replier le Plan et la barre d’outils de mise en forme et laisser toute la place au texte. Le choix est gardé d’un lancement à l’autre.
- Le Plan s’élargit ou se rétrécit à la souris (poignée entre le texte et lui) ou au clavier (flèches gauche et droite, Maj pour de grands pas) ; un double-clic lui rend sa largeur d’origine. La largeur est gardée d’un lancement à l’autre.
- Le Plan est redessiné : des lignes verticales montrent la hiérarchie, une flèche plie et déplie chaque titre qui a des sous-titres, deux boutons replient ou déplient tout, une étiquette dit le niveau (H1 à H6), et six boutons « Afficher jusqu’à » (H1 à H6) montrent d’un geste les titres jusqu’à ce niveau. Les raccourcis clavier (Ctrl+B…) marchent barre repliée.
- Les vingt derniers fichiers ouverts ou enregistrés sont proposés par « Récents » (menu latéral, section « Fichiers ») : une fenêtre les liste avec leur dossier et leur date, avec un filtre par nom ou dossier ; un clic en rouvre un dans un onglet. Un fichier qui n’existe plus en est retiré ; « Vider la liste » l’efface. La liste est gardée dans `recents.json`, dans le dossier de données.
- Plusieurs documents s’ouvrent en même temps, dans des onglets : un fichier s’ouvre dans un onglet (« Ouvrir » en accepte plusieurs, le dépôt et l’Explorateur aussi), un fichier déjà ouvert redonne la main à son onglet, et un document neuf et vide reçoit le premier fichier. Un point signale les modifications non enregistrées ; fermer un onglet modifié demande quoi en faire ; à la fermeture de la fenêtre, la question revient pour chaque onglet modifié. Chaque onglet retrouve sa vue, son Plan, son défilement et sa sélection. Raccourcis : Ctrl+N (nouvel onglet), Ctrl+W (fermer), Ctrl+Tab et Ctrl+Maj+Tab ou Ctrl+PageSuivante et Ctrl+PagePrécédente (changer d’onglet) ; vingt onglets au plus.
- Un dossier s’ouvre en arborescence (menu latéral, section « Fichiers ») : le sélecteur propose les huit derniers dossiers ouverts, sans repasser par la fenêtre de Windows, et « Parcourir… » en choisit un autre. Les sous-dossiers se déplient un à un, les documents Markdown (`.md`, `.markdown`) s’ouvrent dans un onglet, et celui de l’onglet affiché est repéré dans l’arbre. « ↻ » relit le dossier, « Fermer le dossier » le quitte sans toucher aux onglets. Les éléments cachés, `node_modules` et les liens (symboliques ou jonctions) ne sont pas montrés ; mille éléments au plus par dossier. La liste des dossiers est gardée dans `dossiers.json` ; aucun n’est rouvert tout seul au lancement.
- Chercher et remplacer dans le texte : Ctrl+F (ou le bouton « Chercher ») ouvre une fenêtre posée en haut à droite du texte, Ctrl+H l’ouvre sur « Remplacer ». Les résultats sont surlignés dans le texte, celui en cours en orange, avec le compte (« 3 sur 12 ») ; le texte s’écarte pour qu’aucun résultat ne reste sous la fenêtre. Entrée ou F3 va au suivant, Maj+Entrée ou Maj+F3 au précédent, Échap ferme. La recherche est littérale (un point ou une parenthèse ne sont pas des motifs), ignore la casse sauf si « Aa » est allumé, et ne trouve que des mots entiers si « Mot » l’est. « Remplacer celui-ci seulement » change le résultat en cours puis passe au suivant ; « Tout remplacer dans le document » les change tous d’un coup (un seul Ctrl+Z les défait ; refusé au-delà de 100 000 résultats). Chaque onglet garde sa recherche.
- Dans l’aperçu, un lien relatif vers un autre document Markdown (`[voir](autre.md)`, `[guide](docs/guide.md#debut)`) s’ouvre d’un clic dans un onglet ; un document déjà ouvert redonne la main à son onglet. Le lien part du dossier du document, qui doit donc avoir un fichier (enregistre d’abord un document neuf). Il ne peut pas sortir du dossier du document, ni du dossier ouvert en arborescence si le document y est : `../` n’est suivi que jusque-là. Les adresses du web, les chemins absolus ou réseau, les liens (symboliques ou jonctions) et tout ce qui n’est pas du Markdown sont refusés avec un message. La section après `#` est ignorée.
- Export en HTML et en PDF, par le bouton « Exporter ▾ » au-dessus du texte. « Page HTML » écrit une page autonome dans le fichier `.html` ou `.htm` choisi : un seul fichier, avec son style (clair, sombre si le système le demande, clair à l’impression) et le code coloré, sans script, sans image ni connexion ; un lien vers un autre document Markdown mène à sa page `.html`, une image est remplacée par son texte alternatif. L’export ne s’écrit jamais dans un document `.md` ; un fichier qu’il remplace est d’abord copié dans les sauvegardes. « PDF » (ou Ctrl+P) ouvre la fenêtre d’impression de Windows avec le seul document, sur fond clair : « Enregistrer au format PDF » y fait le fichier.

### Modifié

- Le brouillon n’est plus unique : chaque onglet modifié a le sien (`sauvegardes\brouillon\<numéro>.json`, cinquante au plus). Après un arrêt, ils sont proposés un par un au lancement. Le brouillon unique des versions précédentes (`brouillon.json`) est lu et proposé comme les autres : rien n’est perdu à la mise à jour.

## 0.2.1 - 2026-12-08

### Modifié

- Les outils de mise en forme sont dans une barre en haut de l’éditeur ; les langages de bloc de code sont dans une liste. Seul le Plan reste à droite, repliable.
- L’éditeur remplit la fenêtre, en largeur et en hauteur.
- Socle partagé des applis Aria 2.6.0 et Tauri 2.13.
- Nouveau logo : la cartouche de la famille Aria, avec le M↓.

## 0.2.0 - non publiée (contenue dans la 0.2.1)

### Modifié

- Aria MD repose sur le socle partagé des applis Aria 2.4.0 : fenêtre, menu, Journal, Paramètres, installation, mises à jour et fenêtres « Ouvrir » et « Enregistrer sous » viennent de lui.
- L’installation est obligatoire : « Annuler » ferme l’appli ; « Lancer sans installer » disparaît.
- La page « Éditeur » va jusqu’à 1760 px : le code et l’aperçu sont côte à côte quand la fenêtre est large.
- Les copies d’avant enregistrement (dix par document) se restaurent depuis la page Journal. Celles de la 0.1.0, dans sauvegardesdocuments, restent en place mais n’y sont pas listées.
- Le fond « Markdown qui se rend » est donné au socle ; par défaut 2 à 5 lignes.
- La mise à jour attend que les modifications soient enregistrées.

### Ajouté

- Assistant de premier lancement, désinstallation, export du diagnostic.
- Glisser-déposer d’un fichier, ouverture depuis l’Explorateur, association des .md dans les Paramètres (décochée d’office).

## 0.1.0 - 2026-11-26

### Ajouté

- Première version d'Aria MD.
- Brouillon : le texte modifié est gardé en brouillon (au plus toutes les deux secondes, dans sauvegardes\brouillon\), effacé dès que le document est enregistré, abandonné ou remplacé. Si l'appli s'arrête avant l'enregistrement, le lancement suivant propose de récupérer le texte (comme un document sans fichier, à enregistrer sous un nom) ou de supprimer le brouillon. Le fichier d'origine n'est jamais touché.
- Éditeur : ouvrir, modifier et enregistrer un fichier Markdown (UTF-8, fins de ligne conservées), avec copie datée de l'ancien contenu avant chaque remplacement et confirmation avant de fermer avec des modifications non enregistrées.
- Barre latérale de l'éditeur : onglet Raccourcis (titres, gras, italique, barré, surligné, souligné, code, listes, citation, bloc de code, lien, image, tableau, séparateur, avec leurs raccourcis clavier) et onglet Plan (les titres du document, cliquables).
- Plan : recherche d'un titre (sans tenir compte des majuscules ni des accents), repli et dépli des sous-titres (un titre, ou tout d'un geste), numéros (1, 1.1, 1.2…) ; l'état reste quand on change d'onglet.
- Aperçu Markdown et double vue : trois vues (Code, Aperçu, Double), aperçu mis à jour pendant la frappe, défilement lié, clic dans le Plan qui amène le code et l'aperçu sur le titre, barre latérale repliable. L'aperçu ne charge ni image ni adresse et n'affiche pas de HTML.
- Aperçu : chaque bloc de code porte une étiquette avec son langage (« Code » s'il n'en a pas) et un bouton Copier ; un clic sur un code en ligne le copie.
- Fond animé « Markdown qui se rend » : des lignes de Markdown fantômes (# Titre, **gras**, ==surligné==, listes, citation, code, lien…) s'écrivent, se rendent, restent, puis s'effacent ; le moment, la durée, le contenu et ce qui se rend sont aléatoires ; 3 à 8 lignes à l'écran par défaut (réglages fond.actif, fond.vitesse, fond.minimum, fond.maximum).
- Barre latérale : une liste de langages (JavaScript, Python, Rust, PowerShell, Bash, HTML…, ou « sans langage ») pour poser un bloc de code dans le langage choisi ; dans un bloc, un clic change son langage sans toucher au code.
- Aperçu : coloration du code par highlight.js (32 langages : JavaScript, TypeScript, Python, Rust, PowerShell, Bash, HTML, CSS, JSON, YAML, SQL, C#, C++, Java, Go, PHP…), aux couleurs du thème GitHub sombre. Un bloc sans langage est reconnu quand highlight.js en est assez sûr (étiquette « (détecté) »), sinon il reste sans couleur ; un code en ligne n'est coloré que s'il est très sûr.
