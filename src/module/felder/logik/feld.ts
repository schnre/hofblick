// Reine Logik rund um Felder: Flächen, Zusammenfassung, Gruppen, Sortierung, Suche, Umriss-Skizze.
// Keine Oberfläche, keine Datenbank – vollständig testbar.
import type { Anbau, Feld, GeoPolygon } from '../../../kern/typen';
import { kulturHolen } from '../../agronomie';
import { t } from '../texte';

export type FlaechenEinheit = 'a' | 'ha';
export type Sortierung = 'name' | 'flaeche' | 'kultur';
export type FeldTyp = Feld['typ'];

/** Reihenfolge der Gruppen in der Liste. */
export const FELDTYP_REIHENFOLGE: FeldTyp[] = ['acker', 'dauergruen', 'spezial', 'bff', 'andere'];

/** Eingabe (Aren oder ha) → Aren, auf 0.1 a gerundet. */
export function eingabeZuAren(wert: number, einheit: FlaechenEinheit): number {
  const aren = einheit === 'ha' ? wert * 100 : wert;
  return Math.round(aren * 10) / 10;
}

/** Aren → Zahl für die Eingabe in der gewählten Einheit. */
export function arenZuEingabe(aren: number, einheit: FlaechenEinheit): number {
  const w = einheit === 'ha' ? aren / 100 : aren;
  return Math.round(w * 100) / 100;
}

/** Liest eine Zahl aus Text; akzeptiert Komma, Punkt und Hochkomma als Tausendertrenner. */
export function zahlLesen(text: string): number | undefined {
  const s = text.trim().replace(/['’\s]/g, '').replace(',', '.');
  if (s === '') return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

export function summeAren(felder: readonly Pick<Feld, 'flaecheAren'>[]): number {
  return felder.reduce((s, f) => s + (f.flaecheAren || 0), 0);
}

export interface FeldZusammenfassung {
  anzahl: number;
  totalAren: number;
  ackerAren: number;
  gruenlandAren: number;
}

/** Kennzahlen über aktive Felder. Grünland = Dauergrünland. */
export function feldZusammenfassung(felder: readonly Feld[]): FeldZusammenfassung {
  const aktiv = felder.filter((f) => f.aktiv);
  return {
    anzahl: aktiv.length,
    totalAren: summeAren(aktiv),
    ackerAren: summeAren(aktiv.filter((f) => f.typ === 'acker')),
    gruenlandAren: summeAren(aktiv.filter((f) => f.typ === 'dauergruen')),
  };
}

const kollator = new Intl.Collator('de-CH', { numeric: true, sensitivity: 'base' });

/** Sortiert eine Kopie. `kulturName` liefert den Kulturnamen des Jahres ('' wenn keine). */
export function felderSortieren(felder: readonly Feld[], modus: Sortierung, kulturName: (f: Feld) => string = () => ''): Feld[] {
  const l = [...felder];
  const nachName = (a: Feld, b: Feld) => kollator.compare(a.name, b.name);
  if (modus === 'flaeche') return l.sort((a, b) => b.flaecheAren - a.flaecheAren || nachName(a, b));
  if (modus === 'kultur') {
    return l.sort((a, b) => {
      const ka = kulturName(a);
      const kb = kulturName(b);
      if (!ka && kb) return 1;
      if (ka && !kb) return -1;
      return kollator.compare(ka, kb) || nachName(a, b);
    });
  }
  return l.sort(nachName);
}

/** Gruppiert nach Feldtyp in fester Reihenfolge; leere Gruppen fehlen. */
export function felderGruppieren(felder: readonly Feld[]): { typ: FeldTyp; felder: Feld[] }[] {
  return FELDTYP_REIHENFOLGE.map((typ) => ({ typ, felder: felder.filter((f) => f.typ === typ) })).filter((g) => g.felder.length > 0);
}

/** Sucht in Feldname und Kulturname (ohne Gross/Klein). */
export function felderSuchen(felder: readonly Feld[], suche: string, kulturName: (f: Feld) => string = () => ''): Feld[] {
  const q = suche.trim().toLowerCase();
  if (!q) return [...felder];
  return felder.filter((f) => f.name.toLowerCase().includes(q) || kulturName(f).toLowerCase().includes(q));
}

// ------------------------------------------------------------------ Skizze

/**
 * Wandelt eine Geometrie (WGS84) in SVG-Pfade um, eingepasst in `breite` × `hoehe` mit `rand`.
 * Längengrade werden mit cos(Breite) gestaucht, damit die Form stimmt. Leer, wenn keine Geometrie.
 */
export function umrissPfade(geo: GeoPolygon | undefined, breite = 64, hoehe = 64, rand = 4): string[] {
  if (!geo) return [];
  const polygone = geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates;
  const punkte = polygone.flat(2).filter((p) => p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (punkte.length < 3) return [];
  const lat0 = punkte.reduce((s, p) => s + p[1], 0) / punkte.length;
  const kx = Math.cos((lat0 * Math.PI) / 180);
  const xs = punkte.map((p) => p[0] * kx);
  const ys = punkte.map((p) => -p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX || 1e-9;
  const hh = Math.max(...ys) - minY || 1e-9;
  const massstab = Math.min((breite - 2 * rand) / w, (hoehe - 2 * rand) / hh);
  const offX = (breite - w * massstab) / 2;
  const offY = (hoehe - hh * massstab) / 2;
  const fmt = (n: number) => (Math.round(n * 10) / 10).toString();
  return polygone.map((ringe) =>
    ringe
      .map((ring) =>
        ring
          .map((p, i) => `${i === 0 ? 'M' : 'L'}${fmt(offX + (p[0] * kx - minX) * massstab)} ${fmt(offY + (-p[1] - minY) * massstab)}`)
          .join('') + 'Z')
      .join(''),
  );
}

/** Schwarz oder weiss – je nachdem, was auf der Hintergrundfarbe besser lesbar ist. */
export function textfarbeFuer(hex: string): '#000000' | '#ffffff' {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#000000';
  const n = parseInt(m[1], 16);
  const lin = (c: number) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return l > 0.35 ? '#000000' : '#ffffff';
}

// ------------------------------------------------------------------ Grünland: Nutzung

export type Nutzungsintensitaet = NonNullable<Feld['nutzungsintensitaet']>;
export type Nutzungsart = NonNullable<Feld['nutzungsart']>;

/** Stufen von intensiv bis extensiv (GRUD 2017 Modul 9, Grasland). */
export const NUTZUNGSINTENSITAETEN: Nutzungsintensitaet[] = ['intensiv', 'mittel_intensiv', 'wenig_intensiv', 'extensiv'];
export const NUTZUNGSARTEN: Nutzungsart[] = ['schnitt', 'weide', 'maehweide'];

/**
 * Stufe, die zu einer Anzahl Nutzungen pro Jahr passt (nur ein Vorschlag, die Wahl bleibt beim Betrieb):
 * ab 5 intensiv, 3–4 mittel intensiv, 2 wenig intensiv, 1 extensiv.
 * UNSICHER: Richtwerte aus der Beratungspraxis (GRUD Modul 9 nennt für intensive Nutzung 5–6 Nutzungen bis 500 m);
 * die Grenzen zwischen den Stufen sind fliessend und hängen von Höhenlage und Standort ab.
 */
export function intensitaetFuerNutzungen(n: number): Nutzungsintensitaet | undefined {
  if (!(n >= 1)) return undefined;
  if (n >= 5) return 'intensiv';
  if (n >= 3) return 'mittel_intensiv';
  if (n >= 2) return 'wenig_intensiv';
  return 'extensiv';
}

/** Ist das Feld Grünland im Sinne der Nutzungsangaben? Dauergrünland, BFF oder Kunstwiese/Wiese/Weide im Anbau des Jahres. */
export function istGruenlandFeld(typ: Feld['typ'], anbauDesJahres: readonly Pick<Anbau, 'kultur' | 'art'>[]): boolean {
  if (typ === 'dauergruen' || typ === 'bff') return true;
  return anbauDesJahres.some((a) => {
    if (a.art !== 'haupt') return false;
    const k = kulturHolen(a.kultur).kategorie;
    return k === 'kunstwiese' || k === 'dauergruen';
  });
}

/** Kurzbeschreibung der Nutzung für den Kopf der Feldakte, z. B. «Schnitt · wenig intensiv · 2 Nutzungen/Jahr». Leer, wenn nichts erfasst. */
export function nutzungsText(f: Pick<Feld, 'nutzungsart' | 'nutzungsintensitaet' | 'nutzungenProJahr'>): string {
  return [
    f.nutzungsart ? t(`nutzungsart_${f.nutzungsart}`) : undefined,
    f.nutzungsintensitaet ? t(`intensitaet_${f.nutzungsintensitaet}`) : undefined,
    f.nutzungenProJahr ? t('nutzungenProJahrWert', { n: f.nutzungenProJahr }) : undefined,
  ].filter(Boolean).join(' · ');
}

/** Ganze Zahl 1–12 aus der Eingabe «Nutzungen pro Jahr»; sonst undefined. */
export function nutzungenLesen(n: number | undefined): number | undefined {
  if (n === undefined || !Number.isFinite(n)) return undefined;
  const r = Math.round(n);
  return r >= 1 && r <= 12 ? r : undefined;
}
