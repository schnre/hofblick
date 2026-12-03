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

// ------------------------------------------------------------------ Flächen vereinigen

/** Eckpunkte gelten als gleich, wenn sie weniger als ca. 1 mm auseinander liegen. */
const PUNKT_GENAU = 1e-8;
/** Ein Eckpunkt liegt auf einer fremden Kante, wenn er weniger als ca. 1 cm daneben liegt. */
const KANTE_GENAU = 1e-7;

/**
 * Fasst Flächen zu einer zusammen. Grenzen, die zwei Flächen gemeinsam haben, verschwinden
 * (auch wenn die eine Fläche dort mehr Eckpunkte hat als die andere). Getrennt liegende Teile
 * ergeben ein MultiPolygon. Überlappen sich Flächen oder lässt sich der Umriss nicht sauber
 * bilden, werden die Teile unverändert als MultiPolygon zusammengelegt – es geht nie Fläche verloren.
 */
export function flaechenVereinigen(liste: GeoPolygon[]): GeoPolygon | undefined {
  if (liste.length === 0) return undefined;
  const teile = liste.flatMap((g) => polygone(g));
  const nebeneinander = (): GeoPolygon =>
    teile.length === 1 ? { type: 'Polygon', coordinates: teile[0] } : { type: 'MultiPolygon', coordinates: teile };
  if (liste.length === 1) return liste[0];
  try {
    const ergebnis = umrissAufloesen(teile);
    if (!ergebnis) return nebeneinander();
    // Kontrolle: Ohne Überlappung bleibt die Fläche gleich. Sonst lieber nicht auflösen.
    const vorher = liste.reduce((s, g) => s + flaecheM2(g), 0);
    const nachher = flaecheM2(ergebnis);
    if (vorher <= 0 || Math.abs(nachher - vorher) / vorher > 0.005) return nebeneinander();
    return ergebnis;
  } catch {
    return nebeneinander();
  }
}

function umrissAufloesen(teile: Ringe[]): GeoPolygon | undefined {
  // 1. Gleiche Eckpunkte auf einen gemeinsamen Schlüssel bringen.
  const punkte = new Map<string, Position>();
  const schluessel = (p: number[]): string => {
    const k = `${Math.round(p[0] / PUNKT_GENAU)},${Math.round(p[1] / PUNKT_GENAU)}`;
    if (!punkte.has(k)) punkte.set(k, [p[0], p[1]]);
    return k;
  };
  // Ringe einheitlich ausrichten: aussen im Gegenuhrzeigersinn, Löcher im Uhrzeigersinn.
  const ringe: string[][] = [];
  const ringTeil: number[] = [];
  teile.forEach((poly, teilNr) => {
    poly.forEach((ring, i) => {
      const keys: string[] = [];
      for (const p of ring) {
        const k = schluessel(p);
        if (keys[keys.length - 1] !== k) keys.push(k);
      }
      if (keys.length > 1 && keys[0] === keys[keys.length - 1]) keys.pop();
      if (keys.length < 3) return;
      const flaeche = vorzeichenFlaeche([...keys, keys[0]].map((k) => punkte.get(k)!));
      const sollPositiv = i === 0;
      if (flaeche > 0 !== sollPositiv) keys.reverse();
      ringe.push(keys);
      ringTeil.push(teilNr);
    });
  });

  // Überlappung erkennen: Eckpunkt einer Fläche liegt im Innern einer anderen.
  for (let i = 0; i < teile.length; i++) {
    for (let j = 0; j < teile.length; j++) {
      if (i === j) continue;
      const andere: GeoPolygon = { type: 'Polygon', coordinates: teile[j] };
      for (const p of teile[i][0]) if (punktInFlaeche(p as Position, andere) && !aufRand(p as Position, teile[j])) return undefined;
    }
  }

  // 2. Kanten an Eckpunkten der Nachbarn teilen (T-Stösse), damit gemeinsame Grenzen deckungsgleich sind.
  const allePunkte = [...punkte.entries()];
  const kanten: [string, string][] = [];
  const kantenTeil: number[] = [];
  ringe.forEach((ring, ringNr) => {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const pa = punkte.get(a)!;
      const pb = punkte.get(b)!;
      const dx = pb[0] - pa[0];
      const dy = pb[1] - pa[1];
      const laenge2 = dx * dx + dy * dy;
      const dazwischen: { t: number; k: string }[] = [];
      if (laenge2 > 0) {
        const minX = Math.min(pa[0], pb[0]) - KANTE_GENAU, maxX = Math.max(pa[0], pb[0]) + KANTE_GENAU;
        const minY = Math.min(pa[1], pb[1]) - KANTE_GENAU, maxY = Math.max(pa[1], pb[1]) + KANTE_GENAU;
        for (const [k, p] of allePunkte) {
          if (k === a || k === b || p[0] < minX || p[0] > maxX || p[1] < minY || p[1] > maxY) continue;
          const t = ((p[0] - pa[0]) * dx + (p[1] - pa[1]) * dy) / laenge2;
          if (t <= 0 || t >= 1) continue;
          const abstand = Math.abs((p[0] - pa[0]) * dy - (p[1] - pa[1]) * dx) / Math.sqrt(laenge2);
          if (abstand < KANTE_GENAU) dazwischen.push({ t, k });
        }
      }
      dazwischen.sort((x, y) => x.t - y.t);
      let von = a;
      for (const { k } of dazwischen) { if (k !== von) { kanten.push([von, k]); kantenTeil.push(ringTeil[ringNr]); } von = k; }
      if (von !== b) { kanten.push([von, b]); kantenTeil.push(ringTeil[ringNr]); }
    }
  });

  // Kanten verschiedener Flächen dürfen sich nicht kreuzen (sonst überlappen sie).
  for (let i = 0; i < kanten.length; i++) {
    for (let j = i + 1; j < kanten.length; j++) {
      if (kantenTeil[i] === kantenTeil[j]) continue;
      if (kreuzen(punkte.get(kanten[i][0])!, punkte.get(kanten[i][1])!, punkte.get(kanten[j][0])!, punkte.get(kanten[j][1])!)) return undefined;
    }
  }

  // 3. Gemeinsame Kanten (einmal hin, einmal zurück) heben sich auf.
  const zaehler = new Map<string, number>();
  const kk = (a: string, b: string) => `${a}|${b}`;
  for (const [a, b] of kanten) zaehler.set(kk(a, b), (zaehler.get(kk(a, b)) ?? 0) + 1);
  // Dieselbe Kante zweimal in gleicher Richtung: zwei Flächen liegen übereinander.
  for (const n of zaehler.values()) if (n > 1) return undefined;
  const ausgehend = new Map<string, string[]>();
  let rest = 0;
  for (const [schl, n] of zaehler) {
    const [a, b] = schl.split('|');
    const behalten = n - Math.min(n, zaehler.get(kk(b, a)) ?? 0);
    for (let i = 0; i < behalten; i++) {
      const liste = ausgehend.get(a) ?? [];
      liste.push(b);
      ausgehend.set(a, liste);
      rest++;
    }
  }
  if (rest === 0) return undefined;

  // 4. Übrige Kanten zu Ringen verketten. An Knoten mit mehreren Wegen die schärfste Linkskurve nehmen,
  //    so bleiben Flächen, die sich nur in einem Punkt berühren, getrennte Ringe.
  const neueRinge: Position[][] = [];
  const naechste = (von: string, bei: string): string | undefined => {
    const moeglich = ausgehend.get(bei);
    if (!moeglich?.length) return undefined;
    let wahl = 0;
    if (moeglich.length > 1) {
      const p0 = punkte.get(von)!, p1 = punkte.get(bei)!;
      const ein = [p1[0] - p0[0], p1[1] - p0[1]];
      let besterWinkel = -Infinity;
      moeglich.forEach((ziel, i) => {
        const p2 = punkte.get(ziel)!;
        const aus = [p2[0] - p1[0], p2[1] - p1[1]];
        const winkel = Math.atan2(ein[0] * aus[1] - ein[1] * aus[0], ein[0] * aus[0] + ein[1] * aus[1]);
        if (winkel > besterWinkel) { besterWinkel = winkel; wahl = i; }
      });
    }
    return moeglich.splice(wahl, 1)[0];
  };
  for (const [start, ziele] of ausgehend) {
    while (ziele.length) {
      const ring = [start];
      let von = start;
      let bei = ziele.shift()!;
      let schritte = 0;
      while (bei !== start) {
        ring.push(bei);
        const weiter = naechste(von, bei);
        if (!weiter || ++schritte > rest) return undefined;
        von = bei;
        bei = weiter;
      }
      if (ring.length < 3) return undefined;
      neueRinge.push([...ring, start].map((k) => punkte.get(k)!));
    }
  }

  // 5. Aussenringe und Löcher wieder zuordnen.
  const aussen: Ringe[] = [];
  const loecher: Position[][] = [];
  for (const r of neueRinge) {
    const f = vorzeichenFlaeche(r);
    if (f > 0) aussen.push([r]);
    else if (f < 0) loecher.push(r);
  }
  if (aussen.length === 0) return undefined;
  for (const l of loecher) {
    // Mitte der ersten Kante prüfen: Eckpunkte können auf dem Aussenring liegen.
    const probe: Position = [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2];
    const ziel = aussen
      .filter((p) => punktInRing(probe, p[0]))
      .sort((x, y) => Math.abs(vorzeichenFlaeche(x[0])) - Math.abs(vorzeichenFlaeche(y[0])))[0];
    if (!ziel) return undefined;
    ziel.push(l);
  }
  return aussen.length === 1 ? { type: 'Polygon', coordinates: aussen[0] } : { type: 'MultiPolygon', coordinates: aussen };
}

/** Liegt der Punkt (fast) auf dem Rand eines der Ringe? */
function aufRand(p: Position, ringe: number[][][]): boolean {
  for (const r of ringe) {
    for (let i = 0; i < r.length - 1; i++) {
      const [ax, ay] = r[i], [bx, by] = r[i + 1];
      const dx = bx - ax, dy = by - ay;
      const l2 = dx * dx + dy * dy;
      const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / l2)) : 0;
      if (Math.hypot(p[0] - (ax + t * dx), p[1] - (ay + t * dy)) < KANTE_GENAU) return true;
    }
  }
  return false;
}

/** Echte Kreuzung zweier Strecken (Berühren an Endpunkten und Aufeinanderliegen zählen nicht). */
function kreuzen(a: Position, b: Position, c: Position, d: Position): boolean {
  if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) || Math.max(c[0], d[0]) < Math.min(a[0], b[0])) return false;
  if (Math.max(a[1], b[1]) < Math.min(c[1], d[1]) || Math.max(c[1], d[1]) < Math.min(a[1], b[1])) return false;
  const seite = (p: Position, q: Position, r: Position) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = seite(c, d, a), d2 = seite(c, d, b), d3 = seite(a, b, c), d4 = seite(a, b, d);
  const genau = 1e-20;
  return ((d1 > genau && d2 < -genau) || (d1 < -genau && d2 > genau)) && ((d3 > genau && d4 < -genau) || (d3 < -genau && d4 > genau));
}
