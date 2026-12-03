import { describe, expect, it } from 'vitest';
import type { Tier, Tierereignis, TierereignisTyp } from '../../src/kern/typen';
import { heuteEintraege } from '../../src/module/stall/heute';

const H = '2026-12-02';
const kuh = (id: string, name: string, teil: Partial<Tier> = {}): Tier => ({
  id, betriebId: 'b', erstellt: 0, geaendert: 0, ohrmarke: `CH 120.0000.000${id}.1`, name, geschlecht: 'w', gruppe: 'laktierend', status: 'aktiv', rasse: 'BS', ...teil,
});
let n = 0;
const ev = (tierId: string, typ: TierereignisTyp, datum: string, teil: Partial<Tierereignis> = {}): Tierereignis => ({
  id: `e${++n}`, betriebId: 'b', erstellt: n, geaendert: 0, tierId, datum, typ, ...teil,
});
const stand = (tiere: Tier[], ereignisse: Tierereignis[]) => ({ tiere, ereignisse, milch: [] });

describe('heuteEintraege', () => {
  it('Wartefrist läuft: hohe Priorität; endet heute: «ab morgen wieder abliefern»', () => {
    const laufend = ev('1', 'behandlung', '2026-11-30', { behandlung: { diagnose: 'Mastitis', medikament: 'X', wartefristMilchBis: '2026-12-06' } });
    const endetHeute = ev('2', 'behandlung', '2026-11-28', { behandlung: { diagnose: 'Mastitis', medikament: 'X', wartefristMilchBis: '2026-12-02' } });
    const endetMorgen = ev('3', 'behandlung', '2026-11-28', { behandlung: { diagnose: 'Mastitis', medikament: 'X', wartefristMilchBis: '2026-12-03' } });
    const abgelaufen = ev('4', 'behandlung', '2026-11-20', { behandlung: { diagnose: 'D', medikament: 'X', wartefristMilchBis: '2026-12-01' } });
    const e = heuteEintraege(stand([kuh('1', 'Bella'), kuh('2', 'Lotte'), kuh('3', 'Fina'), kuh('4', 'Alt')], [laufend, endetHeute, endetMorgen, abgelaufen]), H);
    const bella = e.find((x) => x.id === 'stall:sperre-milch:1')!;
    expect(bella.prioritaet).toBe('hoch');
    expect(bella.link).toBe('#/tier/1');
    expect(e.find((x) => x.id === 'stall:frei-milch:2')!.titel).toBe('Milch von Lotte ab morgen wieder abliefern');
    expect(e.find((x) => x.id === 'stall:frei-milch:3')!.titel).toContain('ab übermorgen');
    expect(e.some((x) => x.id.endsWith(':4'))).toBe(false);
  });

  it('Fleisch-Wartefrist: laufend ja, «morgen frei» nicht', () => {
    const a = ev('1', 'behandlung', '2026-11-30', { behandlung: { diagnose: 'D', medikament: 'X', wartefristFleischBis: '2026-12-10' } });
    const b = ev('2', 'behandlung', '2026-11-30', { behandlung: { diagnose: 'D', medikament: 'X', wartefristFleischBis: '2026-12-03' } });
    const e = heuteEintraege(stand([kuh('1', 'A'), kuh('2', 'B')], [a, b]), H);
    expect(e.map((x) => x.id)).toEqual(['stall:sperre-fleisch:1']);
  });

  it('Brunst erwartet ± 3 Tage, Trächtigkeitsuntersuchung fällig', () => {
    const bes1 = ev('1', 'besamung', '2026-11-12', { besamung: { stier: 'A' } }); // +21 = 03.12.
    const bes2 = ev('2', 'besamung', '2026-10-28', { besamung: { stier: 'A' } }); // TU fällig 02.12.
    const e = heuteEintraege(stand([kuh('1', 'Bella'), kuh('2', 'Lotte')], [bes1, bes2]), H);
    expect(e.find((x) => x.id === 'stall:brunst:1')).toBeDefined();
    expect(e.find((x) => x.id === 'stall:tu:2')!.titel).toContain('Lotte');
    expect(e.find((x) => x.id === 'stall:tu:1')).toBeUndefined();
  });

  it('Trockenstellen und Abkalbung', () => {
    const bes = (tier: string, d: string) => [ev(tier, 'besamung', d, { besamung: { stier: 'A' } }), ev(tier, 'traechtigkeit', '2026-06-01', { traechtigkeit: { ergebnis: 'positiv' } })];
    const bald = bes('1', '2026-02-20'); // Abkalbung 07.12. (in 5 Tagen)
    const trocken = bes('2', '2026-03-24'); // Abkalbung 08.01.2027, Trockenstellen 13.11. → fällig
    const spaet = bes('3', '2026-02-05'); // Abkalbung 22.11.: 10 Tage überfällig
    const e = heuteEintraege(stand([kuh('1', 'Bella'), kuh('2', 'Lotte'), kuh('3', 'Fina')], [...bald, ...trocken, ...spaet]), H);
    expect(e.find((x) => x.id === 'stall:abkalbung:1')!.prioritaet).toBe('mittel');
    expect(e.find((x) => x.id === 'stall:trocken:2')).toBeDefined();
    expect(e.find((x) => x.id === 'stall:trocken:1')).toBeDefined();
    expect(e.find((x) => x.id === 'stall:abkalbung:3')!.titel).toContain('überfällig');
    expect(e.find((x) => x.id === 'stall:abkalbung:2')).toBeUndefined();
  });

  it('ignoriert Abgänge und Kälber', () => {
    const e = heuteEintraege(stand([kuh('1', 'Weg', { status: 'abgang' }), kuh('2', 'Kalb', { gruppe: 'kalb' })], [
      ev('1', 'behandlung', '2026-11-30', { behandlung: { diagnose: 'D', medikament: 'X', wartefristMilchBis: '2026-12-10' } }),
    ]), H);
    expect(e).toEqual([]);
  });
});
