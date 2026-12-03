import { describe, expect, it } from 'vitest';
import { einstellungenAendern } from '../../src/kern/betrieb';
import { sammlung, speicherZuruecksetzen } from '../../src/kern/speicher';
import type { Tier, Tierereignis } from '../../src/kern/typen';
import { standLaden } from '../../src/module/stall/daten';
import { FRISTEN, tierStatus } from '../../src/module/stall/fristen';
import { behandlungsjournalZeilen, journalAbDatum, tierLoeschbar } from '../../src/module/stall/tierereignis';

const tier = (teil: Partial<Tier> = {}): Tier => ({
  id: 'k1', betriebId: 'b1', erstellt: 0, geaendert: 0, ohrmarke: 'CH 120.0000.0001.1', name: 'Zora', geschlecht: 'w', gruppe: 'laktierend', status: 'aktiv', ...teil,
});
let n = 0;
const ev = (teil: Partial<Tierereignis>): Tierereignis => ({ id: `e${++n}`, betriebId: 'b1', erstellt: n, geaendert: 0, tierId: 'k1', datum: '2026-05-01', typ: 'behandlung', ...teil });
const behandlung = (datum: string, teil: Partial<Tierereignis> = {}) =>
  ev({ datum, behandlung: { diagnose: 'Mastitis', medikament: 'Mastijet', menge: '10 ml', anwendung: 'intramammaer', wartefristMilchBis: datum, tierarzt: 'Dr. Meier' }, ...teil });

describe('Behandlungsjournal und gelöschte Tiere (O5)', () => {
  it('Journalfrist: 3 Jahre', () => {
    expect(journalAbDatum('2026-12-02')).toBe('2023-12-02');
  });

  it('Tier mit Behandlung der letzten 3 Jahre ist nicht löschbar', () => {
    expect(tierLoeschbar('k1', [behandlung('2026-11-20')], '2026-12-02')).toBe(false);
    expect(tierLoeschbar('k1', [behandlung('2024-01-01')], '2026-12-02')).toBe(false);
  });

  it('ältere Behandlungen, andere Tiere, andere Ereignisse und gelöschte Einträge sperren nicht', () => {
    expect(tierLoeschbar('k1', [behandlung('2023-12-01')], '2026-12-02')).toBe(true);
    expect(tierLoeschbar('k1', [behandlung('2026-11-20', { tierId: 'k2' })], '2026-12-02')).toBe(true);
    expect(tierLoeschbar('k1', [ev({ typ: 'brunst', datum: '2026-11-20' })], '2026-12-02')).toBe(true);
    expect(tierLoeschbar('k1', [behandlung('2026-11-20', { geloescht: true })], '2026-12-02')).toBe(true);
  });

  it('mehrtägige Behandlung zählt ab der letzten Gabe', () => {
    const e = behandlung('2023-11-30', { behandlung: { diagnose: 'x', medikament: 'y', behandlungEnde: '2023-12-05' } });
    expect(tierLoeschbar('k1', [e], '2026-12-02')).toBe(false);
  });

  it('Journal löst gelöschte Tiere aus den Grabsteinen auf', async () => {
    await speicherZuruecksetzen();
    einstellungenAendern({ aktiverBetriebId: 'b1' });
    const t = await sammlung('tiere').speichern({ ohrmarke: 'CH 120.0000.0001.1', name: 'Zora', geschlecht: 'w', gruppe: 'laktierend', status: 'aktiv' });
    await sammlung('tierereignisse').speichern({
      tierId: t.id, datum: '2026-11-20', typ: 'behandlung', behandlung: { diagnose: 'Mastitis', medikament: 'Mastijet', tierarzt: 'Dr. Meier' },
    });
    await sammlung('tiere').loeschen(t.id);
    const stand = await standLaden();
    expect(stand.tiere).toHaveLength(0);
    expect(stand.geloeschteTiere?.map((x) => x.id)).toEqual([t.id]);
    const text = { datumVon: 'von', datumBis: 'bis', tierNr: 'Ohrmarke', tierName: 'Name', grund: 'Grund', praeparat: 'Präparat', menge: 'Menge', anwendung: 'Anwendung', fristMilchTage: 'Milch', freigabeMilch: 'frei', fristFleischTage: 'Fleisch', freigabeFleisch: 'frei', tierarzt: 'TA', herkunft: 'Herkunft' };
    const ohne = behandlungsjournalZeilen(stand.tiere, stand.ereignisse, text);
    expect(ohne[1][2]).toBe(''); // so war es vorher: leere Ohrmarke
    const mit = behandlungsjournalZeilen([...stand.tiere, ...(stand.geloeschteTiere ?? [])], stand.ereignisse, text);
    expect(mit[1][2]).toBe('CH 120.0000.0001.1');
    expect(mit[1][3]).toBe('Zora');
  });

  it('Grabsteine anderer Betriebe werden nicht aufgelöst', async () => {
    await speicherZuruecksetzen();
    einstellungenAendern({ aktiverBetriebId: 'b1' });
    const t = await sammlung('tiere').speichern({ ohrmarke: 'CH 120.0000.0009.9', geschlecht: 'w', gruppe: 'laktierend', status: 'aktiv' });
    await sammlung('tiere').loeschen(t.id);
    einstellungenAendern({ aktiverBetriebId: 'b2' });
    expect((await standLaden()).geloeschteTiere).toEqual([]);
  });
});

describe('Lange Güstzeit (Z8)', () => {
  const abk = (datum: string) => ev({ typ: 'abkalbung', datum, abkalbung: { verlauf: 'leicht' } });
  it('über 130 Tage nach der Abkalbung ohne Trächtigkeit', () => {
    const st = tierStatus(tier(), [abk('2025-07-20')], '2026-12-02');
    expect(st.langeGuestzeitTage).toBe(500);
    expect(FRISTEN.guestzeitMaxTage).toBe(130);
  });
  it('genau 130 Tage sind noch in Ordnung, 131 nicht', () => {
    expect(tierStatus(tier(), [abk('2026-07-25')], '2026-12-02').langeGuestzeitTage).toBeUndefined(); // 130 Tage
    expect(tierStatus(tier(), [abk('2026-07-24')], '2026-12-02').langeGuestzeitTage).toBe(131);
  });
  it('kein Hinweis, wenn trächtig bestätigt', () => {
    const evs = [abk('2026-01-01'), ev({ typ: 'besamung', datum: '2026-03-01', besamung: { stier: 'X' } }), ev({ typ: 'traechtigkeit', datum: '2026-04-10', traechtigkeit: { ergebnis: 'positiv' } })];
    expect(tierStatus(tier(), evs, '2026-12-02').langeGuestzeitTage).toBeUndefined();
  });
  it('unbestätigte späte Besamung zählt (Abkalbung bis Besamung)', () => {
    const evs = [abk('2026-01-01'), ev({ typ: 'besamung', datum: '2026-07-01', besamung: { stier: 'X' } })];
    expect(tierStatus(tier(), evs, '2026-07-20').langeGuestzeitTage).toBe(181);
    const frueh = [abk('2026-01-01'), ev({ typ: 'besamung', datum: '2026-03-01', besamung: { stier: 'X' } })];
    expect(tierStatus(tier(), frueh, '2026-07-20').langeGuestzeitTage).toBeUndefined();
  });
  it('Tiere ohne Abkalbung (Rinder, Kälber) und Männchen bekommen keinen Hinweis', () => {
    expect(tierStatus(tier({ gruppe: 'rind' }), [], '2026-12-02').langeGuestzeitTage).toBeUndefined();
    expect(tierStatus(tier({ geschlecht: 'm', gruppe: 'stier' }), [abk('2025-01-01')], '2026-12-02').langeGuestzeitTage).toBeUndefined();
  });
});
