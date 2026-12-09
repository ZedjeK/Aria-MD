// L'éditeur : ce qui se calcule sans toucher à Rust (nom affiché, document modifié ou non, taille du texte).
import type { Ton } from 'aria-interface';
import type { FinsDeLigne } from './api';

/** Les sortes de fichiers des fenêtres de Windows ; la première extension est celle ajoutée à l'enregistrement. */
export const FILTRES = [
  { nom: 'Markdown', extensions: ['md', 'markdown'] },
  { nom: 'Texte', extensions: ['txt'] },
];

/** Le nom d'un document qui n'a pas encore de fichier. */
export const SANS_TITRE = 'Sans titre';

/** Le nom à afficher : celui du fichier, ou « Sans titre ». */
export function nomAffiche(nom: string | null): string {
  return nom === null || nom === '' ? SANS_TITRE : nom;
}

/** Le texte a-t-il changé depuis la dernière ouverture ou le dernier enregistrement ? */
export function estModifie(contenu: string, original: string): boolean {
  return contenu !== original;
}

/** Un brouillon vaut d'être proposé s'il contient quelque chose : un texte tout effacé ne se récupère pas. */
export function brouillonUtile(contenu: string): boolean {
  return contenu.trim() !== '';
}

/** La phrase qui dit d'où vient un brouillon : « notes.md, écrit le 2026-11-25 à 10:02 », ou sans nom pour un document sans fichier. */
export function origineBrouillon(nom: string | null, date: string): string {
  const [jour, heure] = date.split(' ');
  const quand = jour !== undefined && heure !== undefined ? `le ${jour} à ${heure.slice(0, 5)}` : date;
  return nom === null || nom === '' ? `Document sans fichier, écrit ${quand}` : `${nom}, écrit ${quand}`;
}

/** Le nombre de lignes d'un texte : un saut de ligne en ajoute une, et un texte vide en compte une. */
export function nombreDeLignes(contenu: string): number {
  let lignes = 1;
  let position = contenu.indexOf('\n');
  while (position !== -1) {
    lignes += 1;
    position = contenu.indexOf('\n', position + 1);
  }
  return lignes;
}

/** Le nombre de mots : des lettres ou des chiffres ; « l’appli » ou « peut-être » n'en font qu'un, un `#` ou une puce aucun. */
export function nombreDeMots(contenu: string): number {
  return contenu.match(/[\p{L}\p{N}]+(?:['’._-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

/** Les fins de ligne, comme on les écrit : LF ou CRLF. */
export function libelleFins(fins: FinsDeLigne): string {
  return fins === 'crlf' ? 'CRLF' : 'LF';
}

/** Le détail de la pastille « Document » : le nom du fichier, et s'il a des modifications. */
export function detailDocument(nom: string | null, modifie: boolean): string {
  if (nom === null && !modifie) return 'aucun';
  return modifie ? `${nomAffiche(nom)} · modifié` : nomAffiche(nom);
}

/** Le dernier dossier d'un chemin : « Travail » pour « D:\Travail\README.md ». Vide si le chemin n'en a pas. */
export function dernierDossier(chemin: string): string {
  const niveaux = chemin.split(/[\\/]+/).filter((niveau) => niveau !== '');
  return niveaux.length >= 2 ? (niveaux[niveaux.length - 2] ?? '') : '';
}

/** Le dossier d'un fichier récent, pour le menu étroit : ses deux derniers niveaux, précédés de « … » s'il y en a plus. */
export function lieuCourt(dossier: string): string {
  const niveaux = dossier.split(/[\\/]+/).filter((niveau) => niveau !== '');
  if (niveaux.length <= 2) return dossier;
  return `…\\${niveaux.slice(-2).join('\\')}`;
}

/** La couleur de la pastille « Document » : à regarder s'il y a des modifications, active si un fichier est ouvert. */
export function tonDocument(nom: string | null, modifie: boolean): Ton {
  if (modifie) return 'attention';
  return nom === null ? 'repos' : 'actif';
}

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/**
 * La date d'un fichier récent (« AAAA-MM-JJ HH:MM:SS »), comme on la dit : « aujourd'hui 14:32 », « hier 09:00 »,
 * « 7 déc. 17:48 », et l'année en plus quand ce n'est pas la nôtre. Vide si la date manque ou n'est pas lisible.
 */
export function quandRecent(date: string, maintenant: Date): string {
  const lu = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/.exec(date);
  const [, annee, mois, jour, heure] = lu ?? [];
  if (annee === undefined || mois === undefined || jour === undefined || heure === undefined) return '';
  const nom = MOIS[Number(mois) - 1];
  if (nom === undefined) return '';
  const jourDit = new Date(Number(annee), Number(mois) - 1, Number(jour));
  const aujourdhui = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate());
  const ecart = Math.round((aujourdhui.getTime() - jourDit.getTime()) / 86_400_000);
  if (ecart === 0) return `aujourd'hui ${heure}`;
  if (ecart === 1) return `hier ${heure}`;
  if (Number(annee) === maintenant.getFullYear()) return `${Number(jour)} ${nom} ${heure}`;
  return `${Number(jour)} ${nom} ${annee}`;
}
