import { describe, expect, it } from 'vitest';
import { bioDuenger, duengerHolen, naehrstoffeBerechnen } from '../../src/module/agronomie';

describe('Dünger: Nährstoffe berechnen', () => {
  // GRUD 2017 Modul 4 Tab. 6: Rindvieh-Vollgülle unverdünnt Ntot 3,9; P2O5 1,7; K2O 7,5; Mg 0,61 kg/m³.
  // Tab. 7: N-Verfügbarkeit im Anwendungsjahr Vollgülle: Ackerbau 45 %, Futterbau 55 %.
  // 30 m³ ausgebrachte Gülle 1:1 verdünnt = 15 m³ unverdünnt-Äquivalent (Fussnote 1: Gehalt / (1 + Verdünnung)).
  it('30 m³ Rindvieh-Vollgülle 1:1 verdünnt (Ackerbau)', () => {
    const n = naehrstoffeBerechnen('rindvieh_vollguelle', 30, 1);
    expect(n.n).toBeCloseTo(58.5, 1); // 3,9 × 15
    expect(n.nVerfuegbar).toBeCloseTo(26.3, 1); // 58,5 × 0,45
    expect(n.p2o5).toBeCloseTo(25.5, 1); // 1,7 × 15
    expect(n.k2o).toBeCloseTo(112.5, 1); // 7,5 × 15
    expect(n.mg).toBeCloseTo(9.2, 0); // 0,61 × 15
  });
  it('gleiche Gülle im Futterbau: mehr verfügbarer N (55 %)', () => {
    const n = naehrstoffeBerechnen('rindvieh_vollguelle', 30, 1, 'futterbau');
    expect(n.nVerfuegbar).toBeCloseTo(32.2, 1); // 58,5 × 0,55
  });
  it('Verdünnung 1:1,5 teilt durch 2,5 (Tab. 6 Fussnote 1)', () => {
    const n = naehrstoffeBerechnen('rindvieh_vollguelle', 25, 1.5);
    expect(n.n).toBeCloseTo(39, 1); // 3,9 × 25 / 2,5
  });
  it('Rindviehmist pro Tonne, kotarme Gülle mit höherer Ausnutzung', () => {
    expect(naehrstoffeBerechnen('rindvieh_mist', 20).p2o5).toBeCloseTo(60, 1); // 3,0 × 20
    const kotarm = naehrstoffeBerechnen('rindvieh_guelle_kotarm', 10, 0);
    expect(kotarm.nVerfuegbar).toBeCloseTo(27, 1); // 4,5 × 10 × 0,60
  });
  it('Handelsdünger: Gehalt in Prozent', () => {
    expect(naehrstoffeBerechnen('ammonsalpeter', 200)).toMatchObject({ n: 54, nVerfuegbar: 54 }); // 27 % von 200 kg
    expect(naehrstoffeBerechnen('superphosphat', 300).p2o5).toBe(54); // 18 %
  });
  it('unbekannter Code liefert leeres Ergebnis', () => {
    expect(naehrstoffeBerechnen('gibtsnicht', 10)).toEqual({});
  });
  it('Bio-Zulassung: Ammonsalpeter und Kalisalz nicht, Hofdünger ja', () => {
    expect(duengerHolen('ammonsalpeter')?.bio).toBe(false);
    expect(duengerHolen('kaliumchlorid')?.bio).toBe(false);
    expect(duengerHolen('rindvieh_vollguelle')?.bio).toBe(true);
    expect(bioDuenger().some((d) => d.code === 'ammonsalpeter')).toBe(false);
  });
});
