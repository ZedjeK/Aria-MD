// Les outils de la barre d'outils de l'éditeur : leurs symboles et leurs raccourcis clavier, rangés par groupe.
// Les raccourcis écrits ici sont ceux que reconnaît `raccourciVersAction` (formatage.ts) : un test vérifie qu'ils
// concordent.
import type { Action } from './formatage';

/** Comment le bouton montre son symbole : la mise en forme qu'il applique. */
export type Apparence = 'gras' | 'italique' | 'barre' | 'souligne' | 'surligne' | 'code';

export interface Outil {
  action: Action;
  /** Le nom de l'outil, comme on le dirait à voix haute. */
  libelle: string;
  /**
   * Ce qui est écrit sur le bouton : une lettre ou deux (« H2 », « G »). Vide quand l'outil a un dessin à la place
   * (`ACTIONS_AVEC_ICONE`).
   */
  symbole: string;
  /** Ce que dit l'infobulle, avant le raccourci. */
  description: string;
  /** Le raccourci clavier, écrit « Ctrl+Maj+X ». */
  raccourci: string;
  apparence?: Apparence;
}

export interface GroupeOutils {
  titre: string;
  /** La liste des langages de bloc de code suit les boutons de ce groupe. */
  avecLangages?: boolean;
  outils: Outil[];
}

/** Les outils qui se montrent par un dessin (`IconeOutil.svelte`) et non par un symbole écrit. */
export const ACTIONS_AVEC_ICONE: ReadonlySet<Action> = new Set<Action>([
  'puces',
  'numerotee',
  'taches',
  'citation',
  'blocCode',
  'lien',
  'image',
  'tableau',
  'separateur',
]);

/**
 * Les outils, rangés du plus petit au plus grand : les titres, la mise en forme d'un mot, les listes, les blocs, puis ce
 * qu'on insère. Chaque groupe se lit d'un coup d'œil, séparé du suivant par un trait fin.
 */
export const GROUPES: GroupeOutils[] = [
  {
    titre: 'Titres',
    outils: [
      { action: 'titre1', libelle: 'H1', symbole: 'H1', description: 'Titre 1', raccourci: 'Ctrl+1' },
      { action: 'titre2', libelle: 'H2', symbole: 'H2', description: 'Titre 2', raccourci: 'Ctrl+2' },
      { action: 'titre3', libelle: 'H3', symbole: 'H3', description: 'Titre 3', raccourci: 'Ctrl+3' },
      { action: 'titre4', libelle: 'H4', symbole: 'H4', description: 'Titre 4', raccourci: 'Ctrl+4' },
      { action: 'titre5', libelle: 'H5', symbole: 'H5', description: 'Titre 5', raccourci: 'Ctrl+5' },
      { action: 'titre6', libelle: 'H6', symbole: 'H6', description: 'Titre 6', raccourci: 'Ctrl+6' },
      { action: 'titre0', libelle: 'Texte', symbole: '¶', description: 'Retirer le titre', raccourci: 'Ctrl+0' },
    ],
  },
  {
    titre: 'Mise en forme',
    outils: [
      { action: 'gras', libelle: 'Gras', symbole: 'G', description: 'Gras', raccourci: 'Ctrl+B', apparence: 'gras' },
      { action: 'italique', libelle: 'Italique', symbole: 'I', description: 'Italique', raccourci: 'Ctrl+I', apparence: 'italique' },
      { action: 'souligne', libelle: 'Souligné', symbole: 'S', description: 'Souligné', raccourci: 'Ctrl+U', apparence: 'souligne' },
      { action: 'barre', libelle: 'Barré', symbole: 'ab', description: 'Barré', raccourci: 'Ctrl+Maj+X', apparence: 'barre' },
      { action: 'surligne', libelle: 'Surligné', symbole: 'ab', description: 'Surligné', raccourci: 'Ctrl+Maj+H', apparence: 'surligne' },
      { action: 'code', libelle: 'Code', symbole: '</>', description: 'Code en ligne', raccourci: 'Ctrl+E', apparence: 'code' },
    ],
  },
  {
    titre: 'Listes',
    outils: [
      { action: 'puces', libelle: 'Puces', symbole: '', description: 'Liste à puces', raccourci: 'Ctrl+Maj+8' },
      { action: 'numerotee', libelle: 'Numérotée', symbole: '', description: 'Liste numérotée', raccourci: 'Ctrl+Maj+7' },
      { action: 'taches', libelle: 'Tâches', symbole: '', description: 'Liste de tâches', raccourci: 'Ctrl+Maj+9' },
    ],
  },
  {
    titre: 'Blocs',
    avecLangages: true,
    outils: [
      { action: 'citation', libelle: 'Citation', symbole: '', description: 'Citation', raccourci: 'Ctrl+Maj+Q' },
      { action: 'blocCode', libelle: 'Bloc de code', symbole: '', description: 'Bloc de code', raccourci: 'Ctrl+Maj+E' },
    ],
  },
  {
    titre: 'Insérer',
    outils: [
      { action: 'lien', libelle: 'Lien', symbole: '', description: 'Lien', raccourci: 'Ctrl+K' },
      { action: 'image', libelle: 'Image', symbole: '', description: 'Image', raccourci: '' },
      { action: 'tableau', libelle: 'Tableau', symbole: '', description: 'Tableau', raccourci: '' },
      { action: 'separateur', libelle: 'Séparateur', symbole: '', description: 'Ligne de séparation', raccourci: '' },
    ],
  },
];

/** Un langage proposé pour un bloc de code : ce qui est écrit sur le bouton, et ce qui s'écrit après les trois guillemets. */
export interface LangageDeBloc {
  libelle: string;
  langage: string;
}

/**
 * Les langages les plus courants, un clic chacun. Le premier retire le langage. Ce qui est écrit après les guillemets est
 * un nom que l'aperçu sait afficher (langages.ts) ; n'importe quel autre langage se tape à la main.
 */
export const LANGAGES_DE_BLOC: LangageDeBloc[] = [
  { libelle: 'Sans langage', langage: '' },
  { libelle: 'JavaScript', langage: 'js' },
  { libelle: 'TypeScript', langage: 'ts' },
  { libelle: 'Python', langage: 'python' },
  { libelle: 'Rust', langage: 'rust' },
  { libelle: 'PowerShell', langage: 'powershell' },
  { libelle: 'Bash', langage: 'bash' },
  { libelle: 'HTML', langage: 'html' },
  { libelle: 'CSS', langage: 'css' },
  { libelle: 'JSON', langage: 'json' },
  { libelle: 'YAML', langage: 'yaml' },
  { libelle: 'SQL', langage: 'sql' },
  { libelle: 'C#', langage: 'csharp' },
  { libelle: 'C++', langage: 'cpp' },
  { libelle: 'Java', langage: 'java' },
  { libelle: 'Go', langage: 'go' },
  { libelle: 'PHP', langage: 'php' },
  { libelle: 'Markdown', langage: 'md' },
  { libelle: 'Diff', langage: 'diff' },
];

/** L'infobulle d'un outil : sa description, puis son raccourci s'il en a un. */
export function infobulle(outil: Outil): string {
  return outil.raccourci === '' ? outil.description : `${outil.description} (${outil.raccourci})`;
}
