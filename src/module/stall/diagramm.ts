// Kleine Verlaufsgrafik als SVG (ohne Bibliothek). Farben kommen aus CSS-Variablen (siehe stall.css).
import { tageZwischen } from '../../kern/datum';
import type { Datum } from '../../kern/typen';

export interface Messwert {
  datum: Datum;
  wert: number;
}
export interface BerechneterVerlauf {
  punkte: { x: number; y: number; wert: number; datum: Datum }[];
  /** Linie als SVG-Pfad. */
  pfad: string;
  min: number;
  max: number;
}

export const GRAFIK = { breite: 320, hoehe: 130, links: 34, rechts: 12, oben: 14, unten: 24 } as const;

/** Rechnet Messwerte (nach Datum sortiert) in Bildpunkte um; die x-Achse ist proportional zur Zeit. */
export function verlaufBerechnen(werte: Messwert[], g: typeof GRAFIK = GRAFIK): BerechneterVerlauf {
  if (!werte.length) return { punkte: [], pfad: '', min: 0, max: 0 };
  const sortiert = [...werte].sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));
  const zahlen = sortiert.map((w) => w.wert);
  let min = Math.min(...zahlen);
  let max = Math.max(...zahlen);
  if (max - min < 1) {
    // flache Linie: etwas Platz geben
    min -= 0.5;
    max += 0.5;
  }
  const spanne = max - min;
  const unter = min - spanne * 0.1;
  const ueber = max + spanne * 0.1;
  const tage = Math.max(1, tageZwischen(sortiert[0].datum, sortiert[sortiert.length - 1].datum));
  const nutzB = g.breite - g.links - g.rechts;
  const nutzH = g.hoehe - g.oben - g.unten;
  const punkte = sortiert.map((w) => ({
    wert: w.wert,
    datum: w.datum,
    x: sortiert.length === 1 ? g.links + nutzB / 2 : g.links + (tageZwischen(sortiert[0].datum, w.datum) / tage) * nutzB,
    y: g.oben + (1 - (w.wert - unter) / (ueber - unter)) * nutzH,
  }));
  const pfad = punkte.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  return { punkte, pfad, min: Math.min(...zahlen), max: Math.max(...zahlen) };
}

const NS = 'http://www.w3.org/2000/svg';
function el<K extends keyof SVGElementTagNameMap>(tag: K, attr: Record<string, string | number> = {}, text?: string): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attr)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Baut die Grafik. `format` formatiert Zahlen, `datumText` Datumsangaben für die Achse. */
export function verlaufSvg(werte: Messwert[], opt: { format: (n: number) => string; datumText: (d: Datum) => string; beschreibung: string }): SVGSVGElement {
  const g = GRAFIK;
  const v = verlaufBerechnen(werte);
  const svg = el('svg', { viewBox: `0 0 ${g.breite} ${g.hoehe}`, class: 'st-grafik', role: 'img', 'aria-label': opt.beschreibung, preserveAspectRatio: 'xMidYMid meet' });
  // Hilfslinien bei Min und Max
  for (const wert of [v.max, v.min]) {
    const y = v.punkte.length ? v.punkte.reduce((a, p) => (Math.abs(p.wert - wert) < Math.abs(a.wert - wert) ? p : a)).y : 0;
    svg.append(el('line', { x1: g.links, x2: g.breite - g.rechts, y1: y, y2: y, class: 'st-raster' }));
    svg.append(el('text', { x: g.links - 4, y: y + 4, 'text-anchor': 'end', class: 'st-achse' }, opt.format(wert)));
  }
  if (v.punkte.length > 1) svg.append(el('path', { d: v.pfad, class: 'st-linie', fill: 'none' }));
  v.punkte.forEach((p, i) => {
    const letzter = i === v.punkte.length - 1;
    svg.append(el('circle', { cx: p.x, cy: p.y, r: letzter ? 4.5 : 2.5, class: letzter ? 'st-punkt-letzt' : 'st-punkt' }));
  });
  if (v.punkte.length) {
    const erster = v.punkte[0];
    const letzter = v.punkte[v.punkte.length - 1];
    svg.append(el('text', { x: g.links, y: g.hoehe - 6, 'text-anchor': 'start', class: 'st-achse' }, opt.datumText(erster.datum)));
    if (v.punkte.length > 1) svg.append(el('text', { x: g.breite - g.rechts, y: g.hoehe - 6, 'text-anchor': 'end', class: 'st-achse' }, opt.datumText(letzter.datum)));
  }
  return svg;
}
