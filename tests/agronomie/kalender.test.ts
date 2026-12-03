import { describe, expect, it } from 'vitest';
import { faelligeArbeiten, fensterAlsDatum, KALENDER } from '../../src/module/agronomie';
import type { Massnahme } from '../../src/kern/typen';
import { anbau, feld } from '../fixtures/agronomie/hof';

const felder = [feld('f1', 200, { name: 'Hinter dem Stall' })];

describe('Kalender', () => {
  it('Winterkultur: Saatfenster im Vorjahr, Herbstsaat in höheren Lagen früher', () => {
    const tal = fensterAlsDatum(KALENDER.winterweizen.saat, 2026, 'tal', true);
    expect(tal).toEqual({ von: '2026-10-01', bis: '2026-11-10' });
    const berg = fensterAlsDatum(KALENDER.winterweizen.saat, 2026, 'berg1', true);
    expect(berg.von).toBe('2026-09-19');
    expect(fensterAlsDatum(KALENDER.silomais.saat, 2027, 'huegel').von).toBe('2027-04-27');
  });
});

describe('faelligeArbeiten', () => {
  const eingabe = (a = [anbau('f1', 2027, 'winterweizen')], m: Massnahme[] = []) => ({ betrieb: { hoehenzone: 'tal' as const }, felder, anbau: a, massnahmen: m });
  it('Anfang März: erste N-Gabe Winterweizen fällig', () => {
    const e = faelligeArbeiten(eingabe(), '2027-03-01');
    const g = e.find((x) => x.id.endsWith(':duengung:g1'))!;
    expect(g.modul).toBe('agronomie');
    expect(g.titel).toBe('Düngen Winterweizen: Hinter dem Stall');
    expect(g.prioritaet).toBe('mittel');
    expect(g.link).toBe('#/feld/f1');
    expect(g.faellig).toBe('2027-03-15');
  });
  it('Fenster vorbei und nichts erfasst → überfällig (hoch)', () => {
    const e = faelligeArbeiten(eingabe(), '2027-03-25');
    expect(e.find((x) => x.id.endsWith(':duengung:g1'))!.prioritaet).toBe('hoch');
  });
  it('erfasste Düngung im Fenster erledigt die Gabe', () => {
    const m = { id: 'm', betriebId: 'b', erstellt: 0, geaendert: 0, feldId: 'f1', datum: '2027-03-02', typ: 'duengung', details: { typ: 'duengung', produkt: 'ammonsalpeter', menge: 200, einheit: 'kg_ha' } } as Massnahme;
    expect(faelligeArbeiten(eingabe(undefined, [m]), '2027-03-05').some((x) => x.id.endsWith(':duengung:g1'))).toBe(false);
  });
  it('Saat im Herbst für Ernte im Folgejahr; mit erfasstem Saatdatum nicht mehr', () => {
    expect(faelligeArbeiten(eingabe(), '2026-10-15').some((x) => x.id.endsWith(':saat:saat'))).toBe(true);
    expect(faelligeArbeiten(eingabe([anbau('f1', 2027, 'winterweizen', { saat: '2026-10-12' })]), '2026-10-15').some((x) => x.id.endsWith(':saat:saat'))).toBe(false);
  });
  it('Ernte: Juli, nur ohne Erntedatum', () => {
    expect(faelligeArbeiten(eingabe(), '2027-07-12').some((x) => x.id.endsWith(':ernte:ernte'))).toBe(true);
    expect(faelligeArbeiten(eingabe([anbau('f1', 2027, 'winterweizen', { ernte: '2027-07-11' })]), '2027-07-12').some((x) => x.id.endsWith(':ernte:ernte'))).toBe(false);
  });
  it('mitten im Winter nichts fällig', () => {
    expect(faelligeArbeiten(eingabe(), '2027-01-10')).toEqual([]);
  });
});
