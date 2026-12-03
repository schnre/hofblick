import { beforeEach, describe, expect, it } from 'vitest';
import { sammlung, speicherZuruecksetzen } from '../../src/kern/speicher';
import { naehrstoffeBerechnen } from '../../src/module/agronomie';
import { testdatenAnlegen } from '../../src/module/felder/testdaten';

describe('Beispielhof: Daten widerspruchsfrei (Z2, Z3, O2)', () => {
  beforeEach(async () => {
    await speicherZuruecksetzen();
  });

  it('Höhenzone Tal, Raps-Saat gehört zum Anbau Winterraps 2027, Nutzung der Wiesen gesetzt', async () => {
    const { betriebId } = await testdatenAnlegen();
    expect((await sammlung('betriebe').holen(betriebId))?.hoehenzone).toBe('tal');
    const felder = await sammlung('felder').alle();
    const gross = felder.find((f) => f.name === 'Grossacker')!;
    const anbau = (await sammlung('anbau').alle()).filter((a) => a.feldId === gross.id);
    const raps = anbau.find((a) => a.kultur === 'winterraps')!;
    expect(raps.jahr).toBe(2027);
    expect(raps.saat).toBe('2026-08-28');
    expect(anbau.some((a) => a.art === 'zwischenfutter' && a.jahr === 2026)).toBe(false);
    const saat = (await sammlung('massnahmen').alle()).find((m) => m.feldId === gross.id && m.typ === 'saat')!;
    expect(saat.anbauId).toBe(raps.id);

    const moos = felder.find((f) => f.name === 'Im Moos')!;
    expect([moos.nutzungsart, moos.nutzungsintensitaet, moos.nutzungenProJahr]).toEqual(['schnitt', 'wenig_intensiv', 2]);
    expect(felder.find((f) => f.name === 'Bachwiese')?.nutzungsart).toBe('weide');
  });

  it('Gülle-Nährstoffe sind berechnet, nicht fest gesetzt (25 m³ Vollgülle = 97,5 kg N total)', async () => {
    await testdatenAnlegen();
    const duengungen = (await sammlung('massnahmen').alle()).filter((m) => m.typ === 'duengung' && (m.details as { produkt: string }).produkt === 'rindvieh_vollguelle');
    expect(duengungen.length).toBeGreaterThan(0);
    for (const m of duengungen) {
      expect((m.details as { naehrstoffe?: unknown }).naehrstoffe).toEqual(naehrstoffeBerechnen('rindvieh_vollguelle', 25, 0));
      expect((m.details as { naehrstoffe: { n: number } }).naehrstoffe.n).toBeCloseTo(97.5, 1);
    }
  });
});
