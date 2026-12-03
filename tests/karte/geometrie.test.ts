import { describe, expect, it } from 'vitest';
import type { GeoPolygon } from '../../src/kern/typen';
import {
  beschriftungspunkt, bereinigen, entfernungM, esriRingeZuGeometrie, flaecheM2, istFlaeche, punktInFlaeche,
  rahmen, rahmenGroesseM, rahmenMitte, rahmenUmPunkt, rahmenVereinen, schwerpunkt,
} from '../../src/module/karte/geometrie';

const LON = 8.90708;
const LAT = 47.62919;
const KX = 111320 * Math.cos((LAT * Math.PI) / 180);
const KY = 110574;

/** Rechteck in Metern um den Hof. */
function rechteck(dx: number, dy: number, w: number, h: number): number[][] {
  return [[dx, dy], [dx + w, dy], [dx + w, dy + h], [dx, dy + h], [dx, dy]].map(([x, y]) => [LON + x / KX, LAT + y / KY]);
}

describe('flaecheM2', () => {
  it('rechnet ein 100 m x 150 m Rechteck auf ca. 15 000 m² (Toleranz 1 %)', () => {
    const g: GeoPolygon = { type: 'Polygon', coordinates: [rechteck(0, 0, 100, 150)] };
    expect(flaecheM2(g)).toBeGreaterThan(14850);
    expect(flaecheM2(g)).toBeLessThan(15150);
  });
  it('zieht Löcher ab', () => {
    const g: GeoPolygon = { type: 'Polygon', coordinates: [rechteck(0, 0, 100, 100), rechteck(40, 40, 20, 20)] };
    expect(flaecheM2(g)).toBeGreaterThan(9500);
    expect(flaecheM2(g)).toBeLessThan(9700);
  });
  it('summiert MultiPolygon-Teile', () => {
    const g: GeoPolygon = { type: 'MultiPolygon', coordinates: [[rechteck(0, 0, 100, 100)], [rechteck(200, 0, 50, 100)]] };
    expect(flaecheM2(g)).toBeGreaterThan(14850);
    expect(flaecheM2(g)).toBeLessThan(15150);
  });
  it('ist unabhängig von der Umlaufrichtung', () => {
    const r = rechteck(0, 0, 100, 100);
    const a = flaecheM2({ type: 'Polygon', coordinates: [r] });
    const b = flaecheM2({ type: 'Polygon', coordinates: [[...r].reverse()] });
    expect(a).toBeCloseTo(b, 6);
  });
});

describe('schwerpunkt, rahmen, punktInFlaeche', () => {
  const g: GeoPolygon = { type: 'Polygon', coordinates: [rechteck(0, 0, 100, 200)] };
  it('Schwerpunkt eines Rechtecks liegt in der Mitte', () => {
    const [lon, lat] = schwerpunkt(g);
    expect(lon).toBeCloseTo(LON + 50 / KX, 6);
    expect(lat).toBeCloseTo(LAT + 100 / KY, 6);
  });
  it('Rahmen und Mitte', () => {
    const r = rahmen(g);
    expect(r[0]).toBeLessThan(r[2]);
    const [mx, my] = rahmenMitte(r);
    expect(mx).toBeCloseTo(LON + 50 / KX, 6);
    expect(my).toBeCloseTo(LAT + 100 / KY, 6);
    const [b, hoehe] = rahmenGroesseM(r);
    expect(b).toBeGreaterThan(99);
    expect(b).toBeLessThan(101);
    expect(hoehe).toBeGreaterThan(199);
  });
  it('Punkt in Fläche mit Loch', () => {
    const mitLoch: GeoPolygon = { type: 'Polygon', coordinates: [rechteck(0, 0, 100, 100), rechteck(40, 40, 20, 20)] };
    expect(punktInFlaeche([LON + 10 / KX, LAT + 10 / KY], mitLoch)).toBe(true);
    expect(punktInFlaeche([LON + 50 / KX, LAT + 50 / KY], mitLoch)).toBe(false);
    expect(punktInFlaeche([LON + 150 / KX, LAT + 50 / KY], mitLoch)).toBe(false);
  });
  it('Punkt in MultiPolygon', () => {
    const m: GeoPolygon = { type: 'MultiPolygon', coordinates: [[rechteck(0, 0, 10, 10)], [rechteck(100, 0, 10, 10)]] };
    expect(punktInFlaeche([LON + 105 / KX, LAT + 5 / KY], m)).toBe(true);
    expect(punktInFlaeche([LON + 50 / KX, LAT + 5 / KY], m)).toBe(false);
  });
  it('Beschriftungspunkt liegt auch bei einer L-Form in der Fläche', () => {
    const l: GeoPolygon = {
      type: 'Polygon',
      coordinates: [[[0, 0], [100, 0], [100, 10], [10, 10], [10, 100], [0, 100], [0, 0]].map(([x, y]) => [LON + x / KX, LAT + y / KY])],
    };
    expect(punktInFlaeche(schwerpunkt(l), l)).toBe(false);
    expect(punktInFlaeche(beschriftungspunkt(l), l)).toBe(true);
  });
  it('Rahmen vereinen', () => {
    expect(rahmenVereinen([])).toBeUndefined();
    expect(rahmenVereinen([[0, 0, 1, 1], [2, -1, 3, 0.5]])).toEqual([0, -1, 3, 1]);
  });
});

describe('Rahmen und Entfernung', () => {
  it('rahmenUmPunkt hat die gewünschte Grösse (1.5 km Radius → 3 km breit)', () => {
    const r = rahmenUmPunkt(LON, LAT, 1500);
    const [b, h] = rahmenGroesseM(r);
    expect(b).toBeGreaterThan(2980);
    expect(b).toBeLessThan(3020);
    expect(h).toBeGreaterThan(2980);
    expect(h).toBeLessThan(3020);
  });
  it('entfernungM: 100 m nach Osten', () => {
    expect(entfernungM([LON, LAT], [LON + 100 / KX, LAT])).toBeGreaterThan(99);
    expect(entfernungM([LON, LAT], [LON + 100 / KX, LAT])).toBeLessThan(101);
  });
});

describe('bereinigen, istFlaeche, Esri-Ringe', () => {
  it('entfernt Höhen und doppelte Punkte', () => {
    const g = bereinigen({ type: 'Polygon', coordinates: [[[1, 1, 400], [2, 1, 401], [2, 1, 401], [2, 2, 402], [1, 1, 400]]] });
    expect(g).toEqual({ type: 'Polygon', coordinates: [[[1, 1], [2, 1], [2, 2], [1, 1]]] });
  });
  it('istFlaeche', () => {
    expect(istFlaeche({ type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] })).toBe(true);
    expect(istFlaeche({ type: 'Point', coordinates: [0, 0] })).toBe(false);
    expect(istFlaeche(null)).toBe(false);
    expect(istFlaeche({ type: 'Polygon', coordinates: [] })).toBe(false);
  });
  it('Esri-Ringe: Aussenring im Uhrzeigersinn, Loch dagegen', () => {
    const aussen = [[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]]; // im Uhrzeigersinn
    const loch = [[2, 2], [8, 2], [8, 8], [2, 8], [2, 2]]; // gegen den Uhrzeigersinn
    const g = esriRingeZuGeometrie([aussen, loch]);
    expect(g?.type).toBe('Polygon');
    expect((g as { coordinates: number[][][] }).coordinates).toHaveLength(2);
    expect(esriRingeZuGeometrie([])).toBeUndefined();
  });
});
