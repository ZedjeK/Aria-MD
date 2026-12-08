<p align="center">
  <img src="docs/logo.png" width="160"
    alt="Logo d'Aria MD : le A néon de la famille Aria dans sa cartouche, avec le M↓ orange de Markdown">
</p>

<h1 align="center">Aria MD</h1>

<p align="center">
  <strong>
    Éditeur et lecteur Markdown simple : code et aperçu, plan cliquable, raccourcis de mise en forme, 100 % local
  </strong>
</p>

<p align="center">
  <a href="https://github.com/ZedjeK/Aria-MD/releases/latest">
    <img src="https://img.shields.io/github/v/release/ZedjeK/Aria-MD?label=version&color=f28c28" alt="Dernière version">
  </a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011%20x64-0078d4" alt="Windows 10 ou 11, 64 bits">
  <img src="https://img.shields.io/badge/t%C3%A9l%C3%A9m%C3%A9trie-aucune-2ea44f" alt="Aucune télémétrie">
  <a href="LICENSE">
    <img src="https://img.shields.io/github/license/ZedjeK/Aria-MD?label=licence&color=5b7cfa" alt="Licence MIT">
  </a>
</p>

<p align="center">
  <a href="https://github.com/ZedjeK/Aria-MD/releases/latest"><strong>⬇️ Télécharger la dernière version</strong></a>
  · <a href="#installation">Installation</a>
  · <a href="#limites-à-connaître">Limites à connaître</a>
</p>

<p align="center">
  <img src="docs/capture.png" width="900"
    alt="Aria MD en double vue : le code Markdown à gauche, l'aperçu rendu à droite avec un bloc PowerShell coloré
    et son bouton Copier, et le plan du document, cliquable, sur le côté">
</p>

## Ce qu'il fait

Tu écris ton Markdown d'un côté, tu vois le rendu de l'autre, et le plan de ton document reste à un clic. Pas de compte,
pas de cloud, aucune télémétrie : tes fichiers ne quittent pas ton PC.

- **Code, aperçu ou les deux** : côte à côte quand la fenêtre est large, l'un sous l'autre sinon. L'aperçu suit ta
  frappe et défile avec le code.
- **La mise en forme d'un clic ou au clavier** : titres, gras, italique, barré, surligné, listes, tâches, citation,
  tableau, lien, séparateur, et blocs de code dans le langage choisi.
- **Du code lisible** : l'aperçu colore 32 langages (PowerShell, Bash, Python, Rust, JavaScript, SQL, YAML…), avec un
  bouton « Copier » sur chaque bloc.
- **Un plan cliquable** : chaque titre amène le code et l'aperçu dessus. Le plan se cherche, se replie par niveau et se
  numérote (1, 1.1, 1.2…).
- **Rien ne se perd** : avant chaque enregistrement qui remplace un fichier, l'appli garde une copie de l'ancien
  contenu, à restaurer depuis la page « Journal ». Le texte non enregistré est gardé en brouillon, à récupérer si
  l'appli s'est arrêtée avant l'enregistrement.
- **Tes fichiers, à ta façon** : ouvre-les par la fenêtre « Ouvrir », par glisser-déposer, ou depuis l'Explorateur si
  tu associes les `.md` à Aria MD (dans les Paramètres, case décochée d'office).
- **Sobre** : un exe de 6 Mo, 235 Mo de mémoire au repos (WebView2 compris), une fenêtre affichée en moins d'une
  seconde. Mesuré sur un seul poste Windows 11, avec la version 0.2.1.

Ce qu'il ne fait pas, par choix : pas d'édition « WYSIWYG », pas de synchronisation en ligne, pas d'export vers
d'autres formats.

## Avant de commencer

Windows 11, ou Windows 10 22H2, en 64 bits. L'appli ne demande rien d'autre à installer : WebView2, le moteur
d'affichage de Windows, y est déjà présent (s'il manque, voir « Si ça ne marche pas »). Aucun droit administrateur,
aucun port ouvert.

## Installation

1. Télécharge `Aria-MD-<version>.zip` depuis la page des versions.
2. Décompresse d'abord le zip en entier : clic droit, « Extraire tout ».
   Lancé depuis l'aperçu du zip dans l'Explorateur, l'exe ne s'installe pas : il te demande de décompresser d'abord.
3. Lance `Aria-MD.exe` depuis le dossier obtenu. L'appli s'installe avant de s'ouvrir :
   - **Installer** range l'exe et ses fichiers dans `%USERPROFILE%\.Aria-MD\programme`, garde la version précédente,
     puis relance l'appli depuis là. La case « Créer un raccourci sur le Bureau », décochée d'office, ajoute un
     raccourci sur ton Bureau seulement ; un raccourci du même nom qui pointe vers un autre programme reste tel quel.
   - **Annuler** ferme l'appli sans rien installer.

   Le dossier décompressé ne sert plus ensuite : tu peux le supprimer.

L'exe n'est pas signé : si Windows ou ton antivirus le bloque, voir « Si ça ne marche pas ».

## Si ça ne marche pas

- **« WebView2 n'est pas installé »** : il ne manque que rarement, sur certains Windows 10. L'appli propose d'ouvrir la
  page de Microsoft : installe « Microsoft Edge WebView2 Runtime », puis relance l'appli. La page :
  https://developer.microsoft.com/microsoft-edge/webview2/consumer/
- **« Windows a protégé votre ordinateur »** (SmartScreen) : clique sur « Informations complémentaires », puis sur
  « Exécuter quand même ».
- **L'antivirus met l'exe en quarantaine** : un exe récent et non signé est parfois pris pour suspect. Vérifie d'abord
  qu'il vient de la page des versions de ce dépôt : l'empreinte du zip (`Get-FileHash`) doit être celle du fichier
  `.sha256` publié avec la version, et `gh attestation verify` confirme sa provenance (voir les notes de version).
  Restaure-le ensuite depuis la quarantaine.
- **« Aria MD doit d'abord être décompressé »** : l'exe a été lancé depuis l'aperçu du zip. Décompresse le zip en
  entier, puis lance l'exe du dossier obtenu.

Pour signaler un problème : dans l'appli, page « Journal », bouton « Exporter le diagnostic ». Le texte copié (version,
Windows, réglages, dernières lignes du journal) ne contient aucun secret, et le chemin de ton profil Windows y devient
`%USERPROFILE%`. Relis-le avant de le coller dans le formulaire de bug : des noms de fichiers peuvent y figurer.
L'appli n'envoie rien elle-même.

## Premiers pas

Au premier lancement, un assistant présente l'appli et règle l'essentiel ; il se rouvre depuis les Paramètres. Ouvre
ensuite un fichier, ou commence à écrire : l'aperçu suit, et le Plan, à droite, liste tes titres. Les outils de mise
en forme sont dans la barre du haut.

## Au quotidien

| Geste | Clavier |
| --- | --- |
| Enregistrer, enregistrer sous | Ctrl+S, Ctrl+Maj+S |
| Ouvrir, nouveau document | Ctrl+O, Ctrl+N |
| Gras, italique, souligné, code, lien | Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+E, Ctrl+K |
| Titre 1 à 6, retirer le titre | Ctrl+1 à Ctrl+6, Ctrl+0 |

Les autres raccourcis sont dans l'infobulle de chaque bouton.

À partir de la version qui suivra la 0.2.1 : dans la zone de texte, Entrée continue une liste (et l'arrête sur un
élément vide), Tab indente et Maj+Tab retire l'indentation. Pour quitter la zone au clavier : Échap, puis Tab.

## Où sont tes données

Tout est dans `%USERPROFILE%\.Aria-MD` :

- `reglages.json` : tes réglages ;
- `journal.json` : les 500 dernières opérations, avec le nom des documents ouverts ou enregistrés ;
- `sauvegardes\` : avant chaque enregistrement qui remplace un fichier, une copie de l'ancien contenu (les dix
  dernières par document), à restaurer depuis la page « Journal » ; son registre `index.json` note le chemin complet
  d'où vient chaque copie. Aussi le brouillon du texte non enregistré (`brouillon\`) et la version précédente de
  l'appli ;
- `cache\` : données de l'interface, recréées au besoin ;
- `programme\` : l'appli installée.

Supprimer ce dossier efface tes réglages, tes copies et ton brouillon. Tes fichiers `.md`, eux, restent où tu les as
mis. Pour retirer l'appli, passe d'abord par « Désinstaller ».

## Désinstaller

Dans les Paramètres, le panneau « Installation » a un bouton « Désinstaller ». Il retire le raccourci du Bureau s'il
pointe vers l'appli, l'association des `.md` si tu l'avais cochée, et les fichiers de `programme\` une fois l'appli
fermée. Tes données restent dans `%USERPROFILE%\.Aria-MD`, sauf si tu coches « Supprimer aussi mes données ».

## Mises à jour

Au lancement, l'appli regarde s'il existe une nouvelle version : une seule requête, vers la page des versions de ce
dépôt sur GitHub, sans rien qui t'identifie. Une case des Paramètres coupe cette recherche. Quand une version plus
récente existe, un bandeau le dit ; rien ne se télécharge ni ne s'installe sans ton clic. L'appli vérifie la taille et
l'empreinte du zip, garde ta version actuelle dans `sauvegardes\versions\`, met la nouvelle à sa place et se relance.
Elle attend que tu aies enregistré tes modifications.

## Sécurité

- **Droits** : l'appli se lance sans droits administrateur.
- **Connexions sortantes** : `api.github.com` pour chercher une mise à jour (si la case est cochée), puis `github.com`
  et son serveur de fichiers pour la télécharger, sur ton clic. Rien d'autre : l'aperçu ne charge ni image ni adresse
  d'un document, et n'affiche pas de HTML.
- **Fichiers** : l'appli ne lit et n'écrit que les fichiers que tu désignes (fenêtre, dépôt, Explorateur).

Pour signaler une faille : voir [SECURITY.md](SECURITY.md).

## Limites à connaître

- Fichiers en UTF-8 de moins de 10 Mo seulement : un autre encodage est refusé plutôt que converti en silence.
- Un fichier qui mélange les fins de ligne LF et CRLF est signalé, puis unifié à l'enregistrement.
- La coloration d'un bloc sans langage est une supposition, marquée « détecté » ; un code dans une phrase n'est presque
  jamais coloré.
- Mises à jour : l'empreinte SHA-256 vérifie que le téléchargement est intact, pas d'où il vient. La provenance repose
  sur le compte GitHub de l'auteur, sur les releases immuables et sur l'attestation jointe à chaque zip
  (`gh attestation verify`).
- Projet personnel, sans audit de sécurité indépendant. En x64 seulement ; sur un PC ARM, l'émulation de Windows peut
  le faire tourner, sans garantie.

## Provenance des composants

Aria MD embarque Tauri, Svelte, highlight.js et les polices Space Grotesk et IBM Plex Mono. Le détail, avec les
licences, est dans [LICENCES-TIERS.txt](LICENCES-TIERS.txt).

## Compiler soi-même

Il faut Rust, installé par [rustup](https://rustup.rs) avec les outils de compilation MSVC, et Node.js 24 (version
exacte dans `.node-version`). Puis, dans le dossier du dépôt :

```powershell
rustup toolchain install
.\tools\tester.ps1
.\build.ps1
```

`tester.ps1` lance les contrôles et les tests de l'interface et du Rust ; `build.ps1` construit l'exe dans
`.work\sortie\`.

## Structure

```text
appli/        l'exe Tauri : les commandes de l'éditeur, les documents et le brouillon
interface/    la page « Éditeur » en Svelte et TypeScript : code, aperçu, plan, coloration
tools/        contrôles, version, zip de release
docs/         contrat des applis, fiche du projet, notes de version
build.ps1     construction de l'exe
```

Le reste (fenêtre, journal, paramètres, installation, mises à jour) vient du socle partagé des applis Aria, dans le
dépôt [Aria-Modele](https://github.com/ZedjeK/Aria-Modele).

## Licence

MIT : voir [LICENSE](LICENSE). Les composants embarqués gardent leur propre licence : voir
[LICENCES-TIERS.txt](LICENCES-TIERS.txt).
