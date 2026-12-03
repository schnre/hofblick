// Reine Geometriefunktionen für GeoJSON-Flächen in WGS84 (Längengrad, Breitengrad).
// Keine Abhängigkeit von Cesium oder dem DOM – alles ist einzeln testbar.
import type { GeoPolygon } from '../../kern/typen';

export type Position = [number, number];
/** [minLon, minLat, maxLon, maxLat] */
export type Rahmen = [number, number, number, number];

const ERDRADIUS_M = 6371008.8;
const GRAD = Math.PI / 180;

/** Ein Polygon als Liste von Ringen: erster Ring = aussen, weitere = Löcher. */
type Ringe = number[][][];

export function polygone(g: GeoPolygon): Ringe[] {
  return g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
}

/** Entfernt Höhenwerte und doppelte Folgepunkte, damit gespeicherte Geometrien klein und einheitlich sind. */
export function bereinigen(g: GeoPolygon): GeoPolygon {
  const ring = (r: number[][]): number[][] => {
    const aus: number[][] = [];
    for (const p of r) {
      const q = [p[0], p[1]];
      const l = aus[aus.length - 1];
      if (!l || l[0] !== q[0] || l[1] !== q[1]) aus.push(q);
    }
    return aus;
  };
  if (g.type === 'Polygon') return { type: 'Polygon', coordinates: g.coordinates.map(ring) };
  return { type: 'MultiPolygon', coordinates: g.coordinates.map((p) => p.map(ring)) };
}

/** Prüft grob, ob ein Objekt eine brauchbare Polygon-/MultiPolygon-Geometrie ist. */
export function istFlaeche(g: unknown): g is GeoPolygon {
  if (!g || typeof g !== 'object') return false;
  const o = g as { type?: unknown; coordinates?: unknown };
  if (o.type !== 'Polygon' && o.type !== 'MultiPolygon') return false;
  if (!Array.isArray(o.coordinates) || o.coordinates.length === 0) return false;
  const erster = o.type === 'Polygon' ? (o.coordinates as unknown[][])[0] : (o.coordinates as unknown[][][])[0]?.[0];
  return Array.isArray(erster) && erster.length >= 4 && Array.isArray(erster[0]) && typeof (erster[0] as unknown[])[0] === 'number';
}

/** Esri-JSON (`rings`) in GeoJSON umwandeln. Löcher werden dem Polygon zugeordnet, das sie enthält. */
export function esriRingeZuGeometrie(rings: number[][][]): GeoPolygon | undefined {
  if (!Array.isArray(rings) || rings.length === 0) return undefined;
  // Esri: Aussenringe im Uhrzeigersinn (negative Fläche nach Shoelace in x/y), Löcher dagegen.
  const aussen: number[][][] = [];
  const loecher: number[][][] = [];
  for (const r of rings) (vorzeichenFlaeche(r) <= 0 ? aussen : loecher).push(r);
  if (aussen.length === 0) return undefined;
  const polys: Ringe[] = aussen.map((a) => [a]);
  for (const l of loecher) {
    const ziel = polys.find((p) => punktInRing(l[0] as Position, p[0])) ?? polys[0];
    ziel.push(l);
  }
  return polys.length === 1 ? { type: 'Polygon', coordinates: polys[0] } : { type: 'MultiPolygon', coordinates: polys };
}

function vorzeichenFlaeche(ring: number[][]): number {
  let s = 0;
  for (let i = 0; i < ring.length - 1; i++) s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  return s / 2;
}

// ------------------------------------------------------------------ Rahmen

export function rahmen(g: GeoPolygon): Rahmen {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of polygone(g)) {
    for (const [x, y] of p[0]) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return [minX, minY, maxX, maxY];
}

export function rahmenVereinen(liste: Rahmen[]): Rahmen | undefined {
  if (liste.length === 0) return undefined;
  return liste.reduce<Rahmen>(
    (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])],
    [Infinity, Infinity, -Infinity, -Infinity],
  );
}

export function rahmenMitte(r: Rahmen): Position {
  return [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
}

/** Quadratischer Rahmen mit dem Radius `radiusM` (Meter) um einen Punkt. */
export function rahmenUmPunkt(lon: number, lat: number, radiusM: number): Rahmen {
  const dLat = radiusM / (ERDRADIUS_M * GRAD);
  const dLon = dLat / Math.max(0.01, Math.cos(lat * GRAD));
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat];
}

/** Ungefähre Ausdehnung des Rahmens in Metern (Breite, Höhe). */
export function rahmenGroesseM(r: Rahmen): [number, number] {
  const lat0 = (r[1] + r[3]) / 2;
  return [(r[2] - r[0]) * GRAD * ERDRADIUS_M * Math.cos(lat0 * GRAD), (r[3] - r[1]) * GRAD * ERDRADIUS_M];
}

/** Entfernung in Metern (Näherung für kurze Strecken). */
export function entfernungM(a: Position, b: Position): number {
  const lat0 = ((a[1] + b[1]) / 2) * GRAD;
  const dx = (b[0] - a[0]) * GRAD * Math.cos(lat0) * ERDRADIUS_M;
  const dy = (b[1] - a[1]) * GRAD * ERDRADIUS_M;
  return Math.hypot(dx, dy);
}

// ------------------------------------------------------------------ Fläche und Schwerpunkt

/** Lokale Projektion (Meter) um einen Bezugspunkt – für Flächen unter ein paar km mehr als genau genug. */
function projektion(lon0: number, lat0: number) {
  const kx = GRAD * ERDRADIUS_M * Math.cos(lat0 * GRAD);
  const ky = GRAD * ERDRADIUS_M;
  return (p: number[]): Position => [(p[0] - lon0) * kx, (p[1] - lat0) * ky];
}

function ringFlaeche(ring: Position[]): { a: number; cx: number; cy: number } {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[i + 1];
    const k = x0 * y1 - x1 * y0;
    a += k;
    cx += (x0 + x1) * k;
    cy += (y0 + y1) * k;
  }
  a /= 2;
  if (a === 0) return { a: 0, cx: 0, cy: 0 };
  return { a, cx: cx / (6 * a), cy: cy / (6 * a) };
}

/** Fläche in m² (Löcher abgezogen). */
export function flaecheM2(g: GeoPolygon): number {
  const [lon0, lat0] = rahmenMitte(rahmen(g));
  const proj = projektion(lon0, lat0);
  let summe = 0;
  for (const p of polygone(g)) {
    p.forEach((ring, i) => {
      const f = Math.abs(ringFlaeche(ring.map(proj)).a);
      summe += i === 0 ? f : -f;
    });
  }
  return Math.max(0, summe);
}

/** Flächenschwerpunkt [lon, lat] (bei MultiPolygon über alle Teile gewichtet). */
export function schwerpunkt(g: GeoPolygon): Position {
  const [lon0, lat0] = rahmenMitte(rahmen(g));
  const proj = projektion(lon0, lat0);
  let summeA = 0, sx = 0, sy = 0;
  for (const p of polygone(g)) {
    p.forEach((ring, i) => {
      const r = ringFlaeche(ring.map(proj));
      const gewicht = Math.abs(r.a) * (i === 0 ? 1 : -1);
      summeA += gewicht;
      sx += r.cx * gewicht;
      sy += r.cy * gewicht;
    });
  }
  if (summeA === 0) return rahmenMitte(rahmen(g));
  const kx = GRAD * ERDRADIUS_M * Math.cos(lat0 * GRAD);
  const ky = GRAD * ERDRADIUS_M;
  return [lon0 + sx / summeA / kx, lat0 + sy / summeA / ky];
}

// ------------------------------------------------------------------ Punkt in Fläche

function punktInRing(p: Position, ring: number[][]): boolean {
  let innen = false;
  const [x, y] = p;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) innen = !innen;
  }
  return innen;
}

export function punktInFlaeche(p: Position, g: GeoPolygon): boolean {
  for (const ringe of polygone(g)) {
    if (!punktInRing(p, ringe[0])) continue;
    if (ringe.slice(1).some((loch) => punktInRing(p, loch))) continue;
    return true;
  }
  return false;
}

/** Punkt für eine Beschriftung: der Schwerpunkt, wenn er in der Fläche liegt, sonst der innere Punkt nächst dem Schwerpunkt. */
export function beschriftungspunkt(g: GeoPolygon): Position {
  const s = schwerpunkt(g);
  if (punktInFlaeche(s, g)) return s;
  const r = rahmen(g);
  const n = 24;
  let best: Position | undefined;
  let bestD = Infinity;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n; j++) {
      const p: Position = [r[0] + ((r[2] - r[0]) * i) / n, r[1] + ((r[3] - r[1]) * j) / n];
      if (!punktInFlaeche(p, g)) continue;
      const d = entfernungM(p, s);
      if (d < bestD) { bestD = d; best = p; }
    }
  }
  return best ?? s;
}
