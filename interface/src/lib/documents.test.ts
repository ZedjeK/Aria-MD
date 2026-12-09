import { describe, expect, it } from 'vitest';
import {
  SANS_TITRE,
  brouillonUtile,
  dernierDossier,
  detailDocument,
  estModifie,
  libelleFins,
  lieuCourt,
  nomAffiche,
  nombreDeLignes,
  origineBrouillon,
  tonDocument,
  nombreDeMots,
  quandRecent,
} from './documents';

describe('documents', () => {
  it('affiche « Sans titre » pour un document sans fichier', () => {
    expect(nomAffiche(null)).toBe(SANS_TITRE);
    expect(nomAffiche('')).toBe(SANS_TITRE);
    expect(nomAffiche('notes.md')).toBe('notes.md');
  });

  it('voit qu’un texte a changé, et qu’il est revenu à l’identique', () => {
    expect(estModifie('a', 'a')).toBe(false);
    expect(estModifie('ab', 'a')).toBe(true);
    expect(estModifie('', '')).toBe(false);
  });

  it('compte les lignes : un texte vide en a une, chaque saut de ligne en ajoute une', () => {
    expect(nombreDeLignes('')).toBe(1);
    expect(nombreDeLignes('une')).toBe(1);
    expect(nombreDeLignes('a\nb')).toBe(2);
    expect(nombreDeLignes('a\nb\n')).toBe(3);
    expect(nombreDeLignes('\n\n')).toBe(3);
  });

  it('écrit les fins de ligne', () => {
    expect(libelleFins('lf')).toBe('LF');
    expect(libelleFins('crlf')).toBe('CRLF');
  });

  it('résume le document pour la pastille', () => {
    expect(detailDocument(null, false)).toBe('aucun');
    expect(detailDocument('notes.md', false)).toBe('notes.md');
    expect(detailDocument('notes.md', true)).toBe('notes.md · modifié');
    expect(detailDocument(null, true)).toBe('Sans titre · modifié');
  });

  it('colore la pastille selon l’état du document', () => {
    expect(tonDocument(null, false)).toBe('repos');
    expect(tonDocument('notes.md', false)).toBe('actif');
    expect(tonDocument('notes.md', true)).toBe('attention');
    expect(tonDocument(null, true)).toBe('attention');
  });
});

describe('brouillon', () => {
  it('ne propose pas un texte vide ou fait d’espaces', () => {
    expect(brouillonUtile('')).toBe(false);
    expect(brouillonUtile(' \n\t ')).toBe(false);
    expect(brouillonUtile('a')).toBe(true);
  });

  it('dit d’où vient le brouillon et quand il a été écrit', () => {
    expect(origineBrouillon('notes.md', '2026-11-25 10:02:41')).toBe('notes.md, écrit le 2026-11-25 à 10:02');
    expect(origineBrouillon(null, '2026-11-25 10:02:41')).toBe('Document sans fichier, écrit le 2026-11-25 à 10:02');
    expect(origineBrouillon('', '2026-11-25 10:02:41')).toBe('Document sans fichier, écrit le 2026-11-25 à 10:02');
  });

  it('garde la date telle quelle si elle n’a pas la forme attendue', () => {
    expect(origineBrouillon('a.md', 'hier')).toBe('a.md, écrit hier');
  });
});

describe('nombre de mots', () => {
  it('compte les mots et pas la mise en forme', () => {
    expect(nombreDeMots('')).toBe(0);
    expect(nombreDeMots('# Titre\n\n- [ ] l’appli **peut-être** 2.5')).toBe(4);
  });
});

describe('dernier dossier d’un chemin', () => {
  it('donne le dossier qui contient le fichier', () => {
    expect(dernierDossier('D:\\Travail\\README.md')).toBe('Travail');
    expect(dernierDossier('C:\\Users\\utilisateur\\Notes\\idees.md')).toBe('Notes');
    expect(dernierDossier('/home/utilisateur/notes.md')).toBe('utilisateur');
  });

  it('donne la lettre du lecteur pour un fichier à la racine, et rien sans dossier', () => {
    expect(dernierDossier('C:\\a.md')).toBe('C:');
    expect(dernierDossier('a.md')).toBe('');
    expect(dernierDossier('')).toBe('');
  });
});

describe('lieu d’un fichier récent', () => {
  it('raccourcit le dossier à ses deux derniers niveaux', () => {
    expect(lieuCourt('C:\\Users\\utilisateur\\Documents\\Projets')).toBe('…\\Documents\\Projets');
    expect(lieuCourt('C:\\Users\\utilisateur')).toBe('…\\Users\\utilisateur');
  });

  it('garde tel quel un dossier court', () => {
    expect(lieuCourt('C:\\Notes')).toBe('C:\\Notes');
    expect(lieuCourt('C:\\')).toBe('C:\\');
    expect(lieuCourt('')).toBe('');
  });

  it('comprend aussi les barres obliques', () => {
    expect(lieuCourt('D:/travail/clients/acme')).toBe('…\\clients\\acme');
  });
});

describe('quandRecent', () => {
  const maintenant = new Date(2026, 11, 9, 22, 0);

  it('dit « aujourd’hui » et « hier »', () => {
    expect(quandRecent('2026-12-09 14:32:10', maintenant)).toBe("aujourd'hui 14:32");
    expect(quandRecent('2026-12-08 23:59:59', maintenant)).toBe('hier 23:59');
  });

  it('donne le jour et le mois dans l’année, l’année en plus sinon', () => {
    expect(quandRecent('2026-12-07 17:48:00', maintenant)).toBe('7 déc. 17:48');
    expect(quandRecent('2026-01-02 08:00:00', maintenant)).toBe('2 janv. 08:00');
    expect(quandRecent('2025-12-31 08:00:00', maintenant)).toBe('31 déc. 2025');
  });

  it('compte les jours du calendrier, pas des tranches de 24 heures', () => {
    expect(quandRecent('2026-12-08 00:01:00', new Date(2026, 11, 9, 0, 5))).toBe('hier 00:01');
  });

  it('ne dit rien d’une date absente ou illisible', () => {
    expect(quandRecent('', maintenant)).toBe('');
    expect(quandRecent('hier', maintenant)).toBe('');
    expect(quandRecent('2026-13-01 10:00:00', maintenant)).toBe('');
  });
});
