import { describe, expect, it } from 'vitest';
import { GRAFIK, verlaufBerechnen } from '../../src/module/stall/diagramm';

describe('Verlaufsgrafik', () => {
  it('leer', () => {
    expect(verlaufBerechnen([]).punkte).toEqual([]);
  });
  it('einzelner Wert in der Mitte', () => {
    const v = verlaufBerechnen([{ datum: '2026-12-01', wert: 20 }]);
    expect(v.punkte).toHaveLength(1);
    expect(v.punkte[0].x).toBeCloseTo(GRAFIK.links + (GRAFIK.breite - GRAFIK.links - GRAFIK.rechts) / 2);
  });
  it('Zeit proportional, höherer Wert weiter oben, innerhalb der Fläche', () => {
    const v = verlaufBerechnen([
      { datum: '2026-12-10', wert: 30 }, { datum: '2026-12-01', wert: 20 }, { datum: '2026-12-02', wert: 25 },
    ]);
    expect(v.punkte.map((p) => p.datum)).toEqual(['2026-12-01', '2026-12-02', '2026-12-10']);
    expect(v.punkte[0].x).toBeCloseTo(GRAFIK.links);
    expect(v.punkte[2].x).toBeCloseTo(GRAFIK.breite - GRAFIK.rechts);
    expect(v.punkte[1].x).toBeCloseTo(GRAFIK.links + (GRAFIK.breite - GRAFIK.links - GRAFIK.rechts) / 9);
    expect(v.punkte[2].y).toBeLessThan(v.punkte[0].y);
    for (const p of v.punkte) {
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(GRAFIK.hoehe - GRAFIK.unten);
    }
    expect(v.min).toBe(20);
    expect(v.max).toBe(30);
    expect(v.pfad.startsWith('M')).toBe(true);
  });
  it('gleichbleibende Werte ergeben keine Division durch null', () => {
    const v = verlaufBerechnen([{ datum: '2026-12-01', wert: 20 }, { datum: '2026-12-02', wert: 20 }]);
    expect(Number.isFinite(v.punkte[0].y)).toBe(true);
    expect(v.punkte[0].y).toBe(v.punkte[1].y);
  });
});
