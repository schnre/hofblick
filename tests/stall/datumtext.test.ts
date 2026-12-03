import { afterEach, describe, expect, it } from 'vitest';
import { spracheFuerTestsSetzen } from '../../src/i18n';
import { datumText as datumFelder, italienischeArtikel as artikelFelder } from '../../src/module/felder/datumtext';
import { datumText, deName, italienischeArtikel } from '../../src/module/stall/datumtext';
import { t } from '../../src/module/stall/texte';
import { heuteEintraege } from '../../src/module/stall/heute';
import type { Tier, Tierereignis } from '../../src/kern/typen';

afterEach(() => spracheFuerTestsSetzen(undefined));

describe('Datum und Artikel in FR/IT (Z12)', () => {
  it('Französisch: «1er» für den ersten Tag', () => {
    expect(datumText('2026-07-01', 'fr', { day: 'numeric', month: 'long' })).toBe('1er juillet');
    expect(datumText('2026-07-11', 'fr', { day: 'numeric', month: 'long' })).toBe('11 juillet');
    expect(datumFelder('2026-07-01', 'fr', { day: 'numeric', month: 'long' })).toBe('1er juillet');
    expect(datumText('2026-07-01', 'de', { day: 'numeric', month: 'long' })).toBe('1. Juli');
  });
  it('Italienisch: Elision vor 8 und 11', () => {
    expect(italienischeArtikel('probabilmente il 8 dic.', 'it')).toBe('probabilmente l’8 dic.');
    expect(italienischeArtikel('fino al 11 dic. incluso', 'it')).toBe('fino all’11 dic. incluso');
    expect(italienischeArtikel('dal 8 al 18', 'it')).toBe('dall’8 al 18');
    expect(italienischeArtikel('Il 8 dicembre', 'it')).toBe('L’8 dicembre');
    expect(italienischeArtikel('atteso il 5 dic.', 'it')).toBe('atteso il 5 dic.');
    expect(italienischeArtikel('il 80 %', 'it')).toBe('il 80 %');
    expect(italienischeArtikel('il 8 dic.', 'fr')).toBe('il 8 dic.');
    expect(artikelFelder('fine il 8 dic.', 'it')).toBe('fine l’8 dic.');
  });
  it('Texte des Moduls wenden die Elision an', () => {
    spracheFuerTestsSetzen('it');
    expect(t('heuteAbkalbungText', { datum: '8 dic.' })).toBe('probabilmente l’8 dic.');
    expect(t('sperreBis', { datum: '11 dic.', tage: '3 giorni' })).toBe('fino all’11 dic. incluso (ancora 3 giorni)');
  });
  it('Französisch: «d’Alma» statt «de Alma»', () => {
    expect(deName('Alma')).toBe('d’Alma');
    expect(deName('Bella')).toBe('de Bella');
    expect(deName('Heidi')).toBe('de Heidi');
    spracheFuerTestsSetzen('fr');
    expect(t('heuteFreiMilch', { name: 'Alma', deName: deName('Alma') })).toBe('Lait d’Alma de nouveau livrable dès demain');
  });
});

describe('Heute (Stall): lange Güstzeit mit tiefer Priorität (Z8)', () => {
  const tier: Tier = { id: 'k1', betriebId: 'b', erstellt: 0, geaendert: 0, ohrmarke: 'CH 120.0000.0001.1', name: 'Frieda', geschlecht: 'w', gruppe: 'laktierend', status: 'aktiv' };
  const abk: Tierereignis = { id: 'e1', betriebId: 'b', erstellt: 1, geaendert: 0, tierId: 'k1', datum: '2025-07-20', typ: 'abkalbung' };
  it('erzeugt einen Hinweis ohne Fälligkeit', () => {
    const l = heuteEintraege({ tiere: [tier], ereignisse: [abk], milch: [] }, '2026-12-02').filter((e) => e.id.startsWith('stall:guestzeit'));
    expect(l).toHaveLength(1);
    expect(l[0].prioritaet).toBe('tief');
    expect(l[0].faellig).toBeUndefined();
    expect(l[0].titel).toContain('Frieda');
    expect(l[0].text).toContain('500');
  });
});
