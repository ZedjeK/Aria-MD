# Journal des versions

Un bloc par version, le plus récent en haut. Les notes complètes d'une version
sont dans `docs/releases/`.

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
