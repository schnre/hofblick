// CSV-Importe für Tierliste (Agate/TVD) und Milch (Melkstand, Milchkontrolle): Spaltenvorschlag,
// Zeilen prüfen, Änderungen planen. Reine Funktionen; das Speichern passiert in importieren.ts.
//
// Spaltennamen: Die Tierliste aus Agate/TVD (Menüpfad nicht bestätigt, deshalb in den Hilfetexten neutral beschrieben) führt nach den Unterlagen des BLV und der
// Zuchtverbände mindestens Ohrmarkennummer («Nr. TVD» / «Tiernummer»), Geburtsdatum, Geschlecht, Name, Rasse sowie
// Mutter und Vater, je nach Auswahl der Tabellenspalten auch Zugang/Abgang und Laktation. Ein vollständiges
// Spaltenverzeichnis ist öffentlich nicht beschrieben (Anleitung BrunaNet 2025; BLV-Tierliste/Begleitdokument
// «Numéro de l'animal (marque auriculaire) / Date de naissance / Sexe»). Deshalb werden viele Schreibweisen in
// Deutsch, Französisch, Italienisch und Englisch erkannt und die Zuordnung ist immer von Hand änderbar.
import { alsDatum } from '../../kern/datum';
import type { Datum, Geschlecht, Neu, Tier, TierGruppe, Milchmessung } from '../../kern/typen';
import { datumParsen, normalisiereName, zahlParsen } from './csv';
import { gruppeVorschlagen } from './fristen';
import { ohrmarkeNormalisieren, ziffernVon } from './ohrmarke';

export type Zuordnung<F extends string> = Partial<Record<F, number>>;

// ---------------------------------------------------------------- Spalten erkennen

type Synonyme<F extends string> = Record<F, string[]>;

/** Schlägt je Feld eine Spalte vor: zuerst exakte, dann enthaltene Schreibweise. Jede Spalte nur einmal. */
export function spaltenVorschlagen<F extends string>(kopf: string[], synonyme: Synonyme<F>): Zuordnung<F> {
  const norm = kopf.map(normalisiereName);
  const ergebnis: Zuordnung<F> = {};
  const belegt = new Set<number>();
  const felder = Object.keys(synonyme) as F[];
  for (const stufe of [0, 1]) {
    for (const feld of felder) {
      if (ergebnis[feld] !== undefined) continue;
      for (const syn of synonyme[feld].map(normalisiereName)) {
        const i = norm.findIndex((n, idx) => !belegt.has(idx) && n !== '' && (stufe === 0 ? n === syn : syn.length >= 4 && n.includes(syn)));
        if (i >= 0) {
          ergebnis[feld] = i;
          belegt.add(i);
          break;
        }
      }
    }
  }
  return ergebnis;
}

export type TierFeld = 'ohrmarke' | 'name' | 'geburt' | 'geschlecht' | 'rasse' | 'mutter' | 'vater' | 'herdebuchNr' | 'gruppe' | 'laktation' | 'zugang' | 'abgang';
export const TIER_FELDER: TierFeld[] = ['ohrmarke', 'name', 'geburt', 'geschlecht', 'rasse', 'mutter', 'vater', 'herdebuchNr', 'gruppe', 'laktation', 'zugang', 'abgang'];

export const TIER_SYNONYME: Synonyme<TierFeld> = {
  ohrmarke: ['Ohrmarke', 'Ohrmarkennummer', 'Ohrmarken-Nr', 'Nr. TVD', 'TVD-Nr', 'TVD Nummer', 'TVD', 'Tiernummer', 'Tier-Nr', 'Tierenummer', 'Nummer', 'Kennzeichen',
    'Numéro de l\'animal', 'Numéro animal', 'Marque auriculaire', 'No animal', 'Numero animale', 'Numero dell\'animale', 'Marca auricolare', 'Ear tag', 'Animal ID'],
  name: ['Name', 'Tiername', 'Namen', 'Nom', 'Nom de l\'animal', 'Nome', 'Nome animale'],
  geburt: ['Geburtsdatum', 'Geb.datum', 'Geb.-Datum', 'Geburt', 'Geboren', 'Date de naissance', 'Naissance', 'Data di nascita', 'Nascita', 'Birth date', 'Birthdate'],
  geschlecht: ['Geschlecht', 'Sexe', 'Sesso', 'Sex', 'Gender'],
  rasse: ['Rasse', 'Race', 'Razza', 'Breed', 'Rassencode'],
  mutter: ['Mutter', 'Mutter TVD', 'Mutter Ohrmarke', 'Mutter-Nr', 'Mère', 'Mere', 'No mère', 'Madre', 'Dam'],
  vater: ['Vater', 'Vater Name', 'Stier', 'Vatertier', 'Père', 'Pere', 'Padre', 'Toro', 'Sire'],
  herdebuchNr: ['Herdebuchnummer', 'Herdebuch-Nr', 'HB-Nr', 'HBNr', 'Herdebuch', 'Livre généalogique', 'Libro genealogico', 'Herdbook'],
  gruppe: ['Gruppe', 'Tiergruppe', 'Kategorie', 'Tierkategorie', 'Catégorie', 'Categoria', 'Group'],
  laktation: ['Laktation', 'Laktationsnummer', 'Lakt.', 'Lakt-Nr', 'Kalbungen', 'Lactation', 'Lattazione'],
  zugang: ['Zugangsdatum', 'Zugang', 'Datum Zugang', 'Eintritt', 'Eintrittsdatum', 'Date d\'entrée', 'Entrée', 'Data di entrata', 'Entrata', 'Arrival date'],
  abgang: ['Abgangsdatum', 'Abgang', 'Datum Abgang', 'Austritt', 'Austrittsdatum', 'Date de sortie', 'Sortie', 'Data di uscita', 'Uscita', 'Departure date'],
};

export type MilchFeld = 'tier' | 'datum' | 'menge' | 'fett' | 'eiweiss' | 'zellzahl';
export const MILCH_FELDER: MilchFeld[] = ['tier', 'datum', 'menge', 'fett', 'eiweiss', 'zellzahl'];

export const MILCH_SYNONYME: Synonyme<MilchFeld> = {
  tier: ['Tier', 'Kuh', 'Kuhnummer', 'Kuh-Nr', 'Kuhname', 'Tiernummer', 'Tier-Nr', 'Tiername', 'Ohrmarke', 'Nr. TVD', 'TVD-Nr', 'Stallnummer', 'Stall-Nr', 'Halsband', 'Name', 'Nummer', 'ID',
    'Vache', 'Numéro de la vache', 'Mucca', 'Animal', 'Cow', 'Cow ID', 'Animal ID', 'Animal number'],
  datum: ['Datum', 'Melkdatum', 'Datum Melkung', 'Tag', 'Date', 'Date de traite', 'Data', 'Data mungitura', 'Milking date', 'Testdatum', 'Kontrolldatum', 'MLP Datum'],
  menge: ['Milch kg', 'Milchmenge', 'Milchmenge kg', 'Menge kg', 'Menge', 'Tagesmenge', 'Tagesgemelk', 'Gemelk', 'Gemelk kg', 'Milch', 'Ertrag', 'Lait kg', 'Quantité', 'Latte kg', 'Quantità',
    'Milk yield', 'Yield', 'Milk', 'Total yield', 'Milchleistung', 'TMG'],
  fett: ['Fett', 'Fett %', 'Fettgehalt', 'Milchfett', 'Matière grasse', 'MG', 'Grasso', 'Fat', 'Fat %'],
  eiweiss: ['Eiweiss', 'Eiweiß', 'Eiweiss %', 'Eiweissgehalt', 'Protein', 'Protéine', 'Proteine', 'Proteina', 'Protein %'],
  zellzahl: ['Zellzahl', 'Zellen', 'Zellgehalt', 'ZZ', 'SCC', 'Cellules', 'Cellule', 'Zellzahl 1000/ml', 'Somatic cell count'],
};

// ---------------------------------------------------------------- Tierliste

const WEIBLICH = new Set(['w', 'f', 'weiblich', 'femelle', 'feminin', 'femmina', 'female', 'kuh', 'rind', 'kalbin', 'vache', 'genisse']);
const MAENNLICH = new Set(['m', 'maennlich', 'mannlich', 'male', 'maschio', 'stier', 'bulle', 'taureau', 'toro', 'mutz']);
const KASTRIERT = new Set(['k', 'c', 'mk', 'kastrat', 'kastriert', 'castre', 'castrat', 'castrato', 'ochse', 'ochs', 'steer', 'bœuf', 'boeuf', 'manzo']);

export function geschlechtParsen(roh: string | undefined): Geschlecht | undefined {
  const s = normalisiereName(roh ?? '');
  if (!s) return undefined;
  if (KASTRIERT.has(s)) return 'mk';
  if (WEIBLICH.has(s)) return 'w';
  if (MAENNLICH.has(s) || MAENNLICH.has(s.replace('ae', 'a'))) return 'm';
  return undefined;
}

const GRUPPEN: [RegExp, TierGruppe][] = [
  [/lakt|melk|lait|latt|milch/, 'laktierend'],
  [/galt|trocken|tarie|asciutt|dry/, 'galt'],
  [/rind|kalbin|genisse|genis|manzett|heifer/, 'rind'],
  [/kalb|veau|vitell|calf/, 'kalb'],
  [/stier|bulle|taureau|toro|mutz/, 'stier'],
  [/mast|engrais|ingrasso|ochs|bœuf|boeuf/, 'mast'],
];

export function gruppeParsen(roh: string | undefined): TierGruppe | undefined {
  const s = normalisiereName(roh ?? '');
  if (!s) return undefined;
  // «kalbin» enthält «kalb»: Rinder zuerst prüfen (Reihenfolge der Liste)
  for (const [re, g] of GRUPPEN) if (re.test(s)) return g;
  return undefined;
}

export interface ZeilenFehler {
  zeile: number; // 1 = erste Datenzeile
  grund: 'ohrmarkeFehlt' | 'ohrmarkeUngueltig' | 'datumFehlt' | 'mengeFehlt' | 'tierUnbekannt' | 'doppelt';
  wert?: string;
}

export interface TierAenderung {
  id: string;
  alt: Tier;
  teil: Partial<Tier>;
}

export interface TierPlan {
  neu: Neu<Tier>[];
  aktualisiert: TierAenderung[];
  unveraendert: number;
  fehler: ZeilenFehler[];
  /** Hinweise (nicht blockierend), z. B. ungewöhnliche Ohrmarken. */
  warnungen: ZeilenFehler[];
}

function zelle(z: string[], i: number | undefined): string {
  return i === undefined || i < 0 ? '' : (z[i] ?? '').trim();
}

/** Plant den Import einer Tierliste: neue Tiere anlegen, vorhandene (gleiche Ohrmarke) ergänzen. */
export function tierlisteVorbereiten(zeilen: string[][], zu: Zuordnung<TierFeld>, bestand: Tier[], heute: Datum = alsDatum(new Date())): TierPlan {
  const plan: TierPlan = { neu: [], aktualisiert: [], unveraendert: 0, fehler: [], warnungen: [] };
  const vorhanden = new Map(bestand.map((t) => [ohrmarkeNormalisieren(t.ohrmarke).wert, t]));
  const gesehen = new Set<string>();

  zeilen.forEach((z, idx) => {
    const nr = idx + 1;
    const rohOhr = zelle(z, zu.ohrmarke);
    if (!rohOhr) {
      plan.fehler.push({ zeile: nr, grund: 'ohrmarkeFehlt' });
      return;
    }
    const o = ohrmarkeNormalisieren(rohOhr);
    if (!o.wert) {
      plan.fehler.push({ zeile: nr, grund: 'ohrmarkeFehlt' });
      return;
    }
    if (!o.gueltig) plan.warnungen.push({ zeile: nr, grund: 'ohrmarkeUngueltig', wert: rohOhr });
    if (gesehen.has(o.wert)) {
      plan.fehler.push({ zeile: nr, grund: 'doppelt', wert: o.wert });
      return;
    }
    gesehen.add(o.wert);

    const name = zelle(z, zu.name) || undefined;
    const geburt = datumParsen(zelle(z, zu.geburt));
    const geschlecht = geschlechtParsen(zelle(z, zu.geschlecht));
    const rasse = zelle(z, zu.rasse) || undefined;
    const mutterRoh = zelle(z, zu.mutter);
    const mutter = mutterRoh ? ohrmarkeNormalisieren(mutterRoh).wert : undefined;
    const vater = zelle(z, zu.vater) || undefined;
    const herdebuchNr = zelle(z, zu.herdebuchNr) || undefined;
    const gruppe = gruppeParsen(zelle(z, zu.gruppe));
    const laktation = zahlParsen(zelle(z, zu.laktation));
    const zugangDatum = datumParsen(zelle(z, zu.zugang));
    const abgangDatum = datumParsen(zelle(z, zu.abgang));

    const alt = vorhanden.get(o.wert);
    if (alt) {
      const teil: Partial<Tier> = {};
      if (name && name !== alt.name) teil.name = name;
      if (geburt && geburt !== alt.geburt) teil.geburt = geburt;
      if (geschlecht && geschlecht !== alt.geschlecht) teil.geschlecht = geschlecht;
      if (rasse && rasse !== alt.rasse) teil.rasse = rasse;
      if (mutter && mutter !== alt.mutterOhrmarke) teil.mutterOhrmarke = mutter;
      if (vater && vater !== alt.vater) teil.vater = vater;
      if (herdebuchNr && herdebuchNr !== alt.herdebuchNr) teil.herdebuchNr = herdebuchNr;
      // Gruppe und Laktation nur übernehmen, wenn die Datei sie ausdrücklich enthält
      if (gruppe && gruppe !== alt.gruppe) teil.gruppe = gruppe;
      if (laktation !== undefined && laktation !== alt.laktation) teil.laktation = laktation;
      if (zugangDatum && alt.zugang?.datum !== zugangDatum) teil.zugang = { grund: alt.zugang?.grund ?? 'andere', ...alt.zugang, datum: zugangDatum };
      if (abgangDatum && alt.status !== 'abgang') {
        teil.status = 'abgang';
        teil.abgang = { datum: abgangDatum, grund: 'andere' };
      }
      if (Object.keys(teil).length) plan.aktualisiert.push({ id: alt.id, alt, teil });
      else plan.unveraendert++;
      return;
    }

    const g: Geschlecht = geschlecht ?? 'w';
    const tier: Neu<Tier> = {
      ohrmarke: o.wert,
      name,
      geschlecht: g,
      rasse,
      geburt,
      mutterOhrmarke: mutter,
      vater,
      herdebuchNr,
      gruppe: gruppe ?? gruppeVorschlagen(g, geburt, heute),
      status: abgangDatum ? 'abgang' : 'aktiv',
      laktation,
      zugang: zugangDatum ? { datum: zugangDatum, grund: geburt && geburt === zugangDatum ? 'geburt' : 'andere' } : undefined,
      abgang: abgangDatum ? { datum: abgangDatum, grund: 'andere' } : undefined,
    };
    // undefined-Felder weglassen
    const roh = tier as Record<string, unknown>;
    for (const k of Object.keys(roh)) if (roh[k] === undefined) delete roh[k];
    plan.neu.push(tier);
  });
  return plan;
}

// ---------------------------------------------------------------- Milch

export interface MilchZeile {
  tierId: string;
  datum: Datum;
  mengeKg: number;
  fettProzent?: number;
  eiweissProzent?: number;
  zellzahl?: number;
}

export interface MilchPlan {
  /** Pro Tier und Tag zusammengefasst (mehrere Melkungen werden addiert). */
  zeilen: MilchZeile[];
  fehler: ZeilenFehler[];
  /** Unbekannte Tierbezeichnungen mit Anzahl Zeilen – können von Hand zugeordnet werden. */
  unbekannt: Map<string, number>;
}

export type TierSuche = (bezeichnung: string) => string | undefined;

/**
 * Sucht ein Tier zu einer Bezeichnung aus dem Melkstand: Alias (von Hand zugeordnet), Ohrmarke (auch nur Ziffern-Ende),
 * dann Name. Eindeutige Treffer ergeben die Tier-ID, sonst undefined.
 */
export function tierSucheBauen(tiere: Tier[], alias: Record<string, string> = {}): TierSuche {
  const nachOhr = new Map<string, string>();
  const nachName = new Map<string, string[]>();
  const nachZiffern: [string, string][] = [];
  for (const t of tiere) {
    nachOhr.set(ohrmarkeNormalisieren(t.ohrmarke).wert, t.id);
    nachZiffern.push([ziffernVon(t.ohrmarke), t.id]);
    if (t.name) {
      const n = normalisiereName(t.name);
      nachName.set(n, [...(nachName.get(n) ?? []), t.id]);
    }
  }
  const ids = new Set(tiere.map((t) => t.id));
  return (bez) => {
    const b = bez.trim();
    if (!b) return undefined;
    const a = alias[normalisiereName(b)];
    if (a && ids.has(a)) return a;
    const o = ohrmarkeNormalisieren(b);
    const direkt = nachOhr.get(o.wert);
    if (direkt) return direkt;
    const n = nachName.get(normalisiereName(b));
    if (n?.length === 1) return n[0];
    if (/^[\d\s.]+$/.test(b)) {
      const z = ziffernVon(b);
      // Mindestens 4 Ziffern: sonst wären Stallnummern wie «12» nicht eindeutig
      if (z.length >= 4) {
        const treffer = nachZiffern.filter(([ziff]) => ziff.endsWith(z) || ziff.includes(z));
        if (treffer.length === 1) return treffer[0][1];
      }
    }
    return undefined;
  };
}

export function milchVorbereiten(
  zeilen: string[][],
  zu: Zuordnung<MilchFeld>,
  suche: TierSuche,
  opt: { standardDatum?: Datum } = {},
): MilchPlan {
  const plan: MilchPlan = { zeilen: [], fehler: [], unbekannt: new Map() };
  const gruppen = new Map<string, MilchZeile & { _n: number; _f: number; _e: number; _z: number }>();
  zeilen.forEach((z, idx) => {
    const nr = idx + 1;
    const bez = zelle(z, zu.tier);
    const datum = zu.datum === undefined ? opt.standardDatum : datumParsen(zelle(z, zu.datum));
    const menge = zahlParsen(zelle(z, zu.menge));
    if (!bez) return;
    if (!datum) {
      plan.fehler.push({ zeile: nr, grund: 'datumFehlt', wert: zelle(z, zu.datum) });
      return;
    }
    if (menge === undefined || menge < 0) {
      plan.fehler.push({ zeile: nr, grund: 'mengeFehlt', wert: zelle(z, zu.menge) });
      return;
    }
    const tierId = suche(bez);
    if (!tierId) {
      plan.fehler.push({ zeile: nr, grund: 'tierUnbekannt', wert: bez });
      plan.unbekannt.set(bez, (plan.unbekannt.get(bez) ?? 0) + 1);
      return;
    }
    const fett = zahlParsen(zelle(z, zu.fett));
    const eiweiss = zahlParsen(zelle(z, zu.eiweiss));
    const zell = zahlParsen(zelle(z, zu.zellzahl));
    const key = `${tierId}|${datum}`;
    const g = gruppen.get(key) ?? { tierId, datum, mengeKg: 0, _n: 0, _f: 0, _e: 0, _z: 0 };
    // Fett und Eiweiss nach Menge gewichtet mitteln, Zellzahl einfach
    if (fett !== undefined) g.fettProzent = ((g.fettProzent ?? 0) * g._f + fett * menge) / (g._f + menge || 1), (g._f += menge);
    if (eiweiss !== undefined) g.eiweissProzent = ((g.eiweissProzent ?? 0) * g._e + eiweiss * menge) / (g._e + menge || 1), (g._e += menge);
    if (zell !== undefined) g.zellzahl = ((g.zellzahl ?? 0) * g._z + zell) / (g._z + 1), (g._z += 1);
    g.mengeKg += menge;
    g._n++;
    gruppen.set(key, g);
  });
  for (const g of gruppen.values()) {
    const rund = (n: number, s = 100) => Math.round(n * s) / s;
    const z: MilchZeile = { tierId: g.tierId, datum: g.datum, mengeKg: rund(g.mengeKg) };
    if (g.fettProzent !== undefined) z.fettProzent = rund(g.fettProzent);
    if (g.eiweissProzent !== undefined) z.eiweissProzent = rund(g.eiweissProzent);
    if (g.zellzahl !== undefined) z.zellzahl = Math.round(g.zellzahl);
    plan.zeilen.push(z);
  }
  plan.zeilen.sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));
  return plan;
}

/** Baut aus einer Milchzeile eine Messung (ohne id/betrieb). */
export function milchMessung(z: MilchZeile, quelle: Milchmessung['quelle']): Neu<Milchmessung> {
  const m: Neu<Milchmessung> = { tierId: z.tierId, datum: z.datum, mengeKg: z.mengeKg, quelle };
  if (z.fettProzent !== undefined) m.fettProzent = z.fettProzent;
  if (z.eiweissProzent !== undefined) m.eiweissProzent = z.eiweissProzent;
  if (z.zellzahl !== undefined) m.zellzahl = z.zellzahl;
  return m;
}
