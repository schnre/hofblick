import { describe, expect, it } from 'vitest';
import type { GeoPolygon } from '../../src/kern/typen';
import { flaecheM2, flaechenVereinigen, polygone, punktInFlaeche } from '../../src/module/karte/geometrie';

const LON = 8.90708;
const LAT = 47.62919;
const KX = 111320 * Math.cos((LAT * Math.PI) / 180);
const KY = 110574;
const P = (x: number, y: number) => [LON + x / KX, LAT + y / KY];
const ring = (...pts: [number, number][]) => [...pts, pts[0]].map(([x, y]) => P(x, y));
const poly = (...pts: [number, number][]): GeoPolygon => ({ type: 'Polygon', coordinates: [ring(...pts)] });
const rechteck = (x: number, y: number, w: number, h: number) => poly([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
/** Flächen auf 1 % genau (die Testpunkte nutzen eine einfachere Umrechnung als flaecheM2). */
const etwa = (ist: number, soll: number) => expect(Math.abs(ist - soll) / soll).toBeLessThan(0.01);
const aussenPunkte = (g: GeoPolygon) => polygone(g).map((p) => p[0].length - 1);

describe('flaechenVereinigen', () => {
  it('lässt die gemeinsame Grenze zweier Nachbarn verschwinden', () => {
    const g = flaechenVereinigen([rechteck(0, 0, 100, 100), rechteck(100, 0, 50, 100)])!;
    expect(g.type).toBe('Polygon');
    etwa(flaecheM2(g), 15000);
    // 6 Eckpunkte: die beiden Punkte bei x=100 bleiben als gerade Zwischenpunkte, die Kante dazwischen ist weg.
    expect(aussenPunkte(g)).toEqual([6]);
    expect(punktInFlaeche(P(100, 50) as [number, number], g)).toBe(true);
  });

  it('löst auch T-Stösse auf (Nachbar hat auf der Grenze einen Eckpunkt mehr)', () => {
    const links = rechteck(0, 0, 100, 100);
    const rechts = poly([100, 0], [200, 0], [200, 100], [100, 100], [100, 40]);
    const g = flaechenVereinigen([links, rechts])!;
    expect(g.type).toBe('Polygon');
    expect(polygone(g)[0]).toHaveLength(1);
    etwa(flaecheM2(g), 20000);
  });

  it('fügt drei Felder in einer Reihe zu einem zusammen, Reihenfolge egal', () => {
    const g = flaechenVereinigen([rechteck(100, 0, 100, 80), rechteck(0, 0, 100, 80), rechteck(200, 0, 60, 80)])!;
    expect(g.type).toBe('Polygon');
    etwa(flaecheM2(g), 260 * 80);
  });

  it('macht aus getrennt liegenden Feldern ein MultiPolygon', () => {
    const g = flaechenVereinigen([rechteck(0, 0, 100, 100), rechteck(500, 0, 50, 50)])!;
    expect(g.type).toBe('MultiPolygon');
    expect(polygone(g)).toHaveLength(2);
    etwa(flaecheM2(g), 12500);
  });

  it('bildet ein Loch, wenn Felder eine Lücke umschliessen', () => {
    const teile = [
      rechteck(0, 0, 300, 100), rechteck(0, 200, 300, 100),
      rechteck(0, 100, 100, 100), rechteck(200, 100, 100, 100),
    ];
    const g = flaechenVereinigen(teile)!;
    expect(g.type).toBe('Polygon');
    expect(polygone(g)[0]).toHaveLength(2);
    expect(punktInFlaeche(P(150, 150) as [number, number], g)).toBe(false);
    etwa(flaecheM2(g), 80000);
  });

  it('legt überlappende Felder unverändert zusammen, statt Fläche zu verlieren', () => {
    const a = rechteck(0, 0, 100, 100);
    const b = rechteck(50, 0, 100, 100);
    const g = flaechenVereinigen([a, b])!;
    expect(g.type).toBe('MultiPolygon');
    expect(polygone(g)).toHaveLength(2);
  });

  it('legt sich kreuzende Felder (ohne gemeinsame Eckpunkte) unverändert zusammen', () => {
    const g = flaechenVereinigen([rechteck(0, 40, 200, 20), rechteck(90, 0, 20, 100)])!;
    expect(g.type).toBe('MultiPolygon');
  });

  it('behält bestehende Löcher', () => {
    const mitLoch: GeoPolygon = { type: 'Polygon', coordinates: [ring([0, 0], [100, 0], [100, 100], [0, 100]), ring([40, 40], [60, 40], [60, 60], [40, 60])] };
    const g = flaechenVereinigen([mitLoch, rechteck(100, 0, 100, 100)])!;
    expect(g.type).toBe('Polygon');
    expect(polygone(g)[0]).toHaveLength(2);
    etwa(flaecheM2(g), 20000 - 400);
  });

  it('gibt eine einzelne Fläche unverändert zurück und nichts bei leerer Liste', () => {
    const a = rechteck(0, 0, 10, 10);
    expect(flaechenVereinigen([a])).toBe(a);
    expect(flaechenVereinigen([])).toBeUndefined();
  });
});
