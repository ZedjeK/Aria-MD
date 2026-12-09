import { describe, expect, it } from 'vitest';
import { lienVersDocument } from './liens';

describe('lienVersDocument', () => {
  it('reconnaît un document voisin', () => {
    expect(lienVersDocument('autre.md')).toBe('autre.md');
    expect(lienVersDocument('./autre.md')).toBe('./autre.md');
    expect(lienVersDocument('docs/guide.md')).toBe('docs/guide.md');
    expect(lienVersDocument('../README.md')).toBe('../README.md');
  });

  it('accepte .markdown et ne tient pas compte de la casse', () => {
    expect(lienVersDocument('notes.markdown')).toBe('notes.markdown');
    expect(lienVersDocument('NOTES.MD')).toBe('NOTES.MD');
  });

  it('retire la section et la requête, qui ne servent pas à trouver le fichier', () => {
    expect(lienVersDocument('guide.md#installation')).toBe('guide.md');
    expect(lienVersDocument('guide.md?v=2')).toBe('guide.md');
    expect(lienVersDocument('guide.md?v=2#debut')).toBe('guide.md');
  });

  it('remet les caractères encodés, comme « %20 » pour une espace', () => {
    expect(lienVersDocument('mon%20guide.md')).toBe('mon guide.md');
    expect(lienVersDocument('%C3%A9t%C3%A9.md')).toBe('été.md');
  });

  it('accepte les barres de Windows et les espaces autour', () => {
    expect(lienVersDocument('docs\\guide.md')).toBe('docs\\guide.md');
    expect(lienVersDocument('  autre.md  ')).toBe('autre.md');
  });

  it('ne prend pas une adresse du web, un courriel ou un fichier pour un document voisin', () => {
    expect(lienVersDocument('https://exemple.fr/guide.md')).toBeNull();
    expect(lienVersDocument('http://exemple.fr/guide.md')).toBeNull();
    expect(lienVersDocument('mailto:moi@exemple.fr')).toBeNull();
    expect(lienVersDocument('file:///C:/guide.md')).toBeNull();
    expect(lienVersDocument('javascript:alert(1)//.md')).toBeNull();
  });

  it('ne prend pas un chemin absolu ou réseau', () => {
    expect(lienVersDocument('C:\\docs\\guide.md')).toBeNull();
    expect(lienVersDocument('C:/docs/guide.md')).toBeNull();
    expect(lienVersDocument('/etc/guide.md')).toBeNull();
    expect(lienVersDocument('\\\\serveur\\partage\\guide.md')).toBeNull();
    expect(lienVersDocument('//serveur/partage/guide.md')).toBeNull();
  });

  it('ne prend pas un lien dans la page, vide ou sans fichier Markdown', () => {
    expect(lienVersDocument('#titre')).toBeNull();
    expect(lienVersDocument('')).toBeNull();
    expect(lienVersDocument('   ')).toBeNull();
    expect(lienVersDocument('notes.txt')).toBeNull();
    expect(lienVersDocument('dossier/')).toBeNull();
    expect(lienVersDocument('guide.md.bak')).toBeNull();
    expect(lienVersDocument('image.png')).toBeNull();
  });

  it('ne plante pas sur un « % » mal formé', () => {
    expect(lienVersDocument('%zz.md')).toBeNull();
    expect(lienVersDocument('100%.md')).toBeNull();
  });
});
