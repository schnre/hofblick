// Anbindung an die geo.admin.ch-Schnittstellen (SearchServer, MapServer/identify und /find) als reine Funktionen:
// URLs bauen, Antworten in Hofblick-Typen umwandeln, Typ und Kultur ableiten. Der Netzzugriff ist über
// `fetchFn` austauschbar, damit alles ohne Netz mit Beispielantworten getestet werden kann.
// Annahmen und Prüfpunkte: siehe README.md in diesem Ordner.
import type { Betrieb, Feld, GeoPolygon, Neu, Anbau, Sprache } from '../../kern/typen';
import { kulturHolen, kulturZuLnfCode } from '../agronomie';
import { bereinigen, entfernungM, esriRingeZuGeometrie, flaecheM2, istFlaeche, schwerpunkt, type Position, type Rahmen } from './geometrie';

export const API_BASIS = 'https://api3.geo.admin.ch/rest/services';
export const LAYER_BLW = 'ch.blw.landwirtschaftliche-nutzungsflaechen';
export const LAYER_GEMEINDE = 'ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill';
/** Höchstzahl Treffer pro Abruf (Dokumentation: Standard 50, höchstens 200). */
export const SEITE = 200;
/** Obergrenze an Seiten, damit eine fehlerhafte Antwort nie endlos blättert. */
export const MAX_SEITEN = 8;

// ------------------------------------------------------------------ Typen

export interface BlwFlaeche {
  /** Eindeutiger Schlüssel dieser Fläche (für die Auswahl). */
  schluessel: string;
  /** Kennung für Feld.blw.id: nutzungsidentifikator, sonst t_id. */
  id: string;
  geometrie: GeoPolygon;
  mitte: Position;
  nutzung: { de: string; fr?: string; it?: string };
  hauptkategorie?: string;
  lnfCode?: number;
  /** Bezugsjahr als Jahreszahl (die API liefert z. B. 20250101). */
  bezugsjahr?: number;
  flaecheM2: number;
  burNr?: string;
  bewirtschaftungsgrad?: number;
}

export interface Adresstreffer {
  /** Beschriftung ohne HTML-Tags. */
  text: string;
  lat: number;
  lon: number;
  plz?: string;
  ort?: string;
  kanton?: string;
  /** Herkunft des Treffers laut API ('address', 'zipcode', 'gg25', …). */
  herkunft?: string;
}

export type NetzFehlerArt = 'offline' | 'zeit' | 'status' | 'format' | 'abgebrochen';
export class NetzFehler extends Error {
  constructor(public art: NetzFehlerArt, meldung: string = art) {
    super(meldung);
    this.name = 'NetzFehler';
  }
}

export type FetchFn = (url: string, init?: { signal?: AbortSignal }) => Promise<Pick<Response, 'ok' | 'status' | 'json'>>;

// ------------------------------------------------------------------ URLs

function query(params: Record<string, string | number | boolean>): string {
  return Object.entries(params).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&');
}

const zahl6 = (n: number) => String(Math.round(n * 1e6) / 1e6);

export function suchUrl(text: string, limit = 8): string {
  return `${API_BASIS}/api/SearchServer?${query({ searchText: text.trim(), type: 'locations', sr: 4326, limit, lang: 'de' })}`;
}

/** Alle Nutzungsflächen, die den Rahmen schneiden (Blättern mit offset). */
export function identifyUrl(r: Rahmen, offset = 0, limit = SEITE, sprache: Sprache = 'de'): string {
  const ext = r.map(zahl6).join(',');
  return `${API_BASIS}/api/MapServer/identify?${query({
    geometry: ext,
    geometryType: 'esriGeometryEnvelope',
    mapExtent: ext,
    imageDisplay: '1000,1000,96',
    tolerance: 0,
    layers: `all:${LAYER_BLW}`,
    sr: 4326,
    returnGeometry: true,
    geometryFormat: 'geojson',
    limit,
    offset,
    lang: sprache,
  })}`;
}

/** Suche in einem Attributfeld der Nutzungsflächen (z. B. bur_nr). */
export function findUrl(feld: string, wert: string): string {
  return `${API_BASIS}/ech/MapServer/find?${query({
    layer: LAYER_BLW,
    searchText: wert.trim(),
    searchField: feld,
    contains: false,
    sr: 4326,
    returnGeometry: true,
    geometryFormat: 'geojson',
  })}`;
}

/** Gemeindegrenze an einem Punkt (nur Attribute, keine Geometrie). */
export function gemeindeUrl(lon: number, lat: number): string {
  const e = `${zahl6(lon - 0.0005)},${zahl6(lat - 0.0005)},${zahl6(lon + 0.0005)},${zahl6(lat + 0.0005)}`;
  return `${API_BASIS}/api/MapServer/identify?${query({
    geometry: `${zahl6(lon)},${zahl6(lat)}`,
    geometryType: 'esriGeometryPoint',
    mapExtent: e,
    imageDisplay: '100,100,96',
    tolerance: 0,
    layers: `all:${LAYER_GEMEINDE}`,
    sr: 4326,
    returnGeometry: false,
    limit: 1,
  })}`;
}

// ------------------------------------------------------------------ Texte aus der Suche

const ENTITAETEN: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Entfernt HTML-Tags und Entitäten aus einer Suchbeschriftung und normalisiert Leerzeichen. */
export function labelSaeubern(label: string): string {
  return String(label ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return ENTITAETEN[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/** PLZ, Ort und (falls angegeben) Kanton am Ende einer Beschriftung, z. B. «Reutershaus 2 8506 Lanzenneunforn». */
export function ortAusLabel(text: string): { strasse: string; plz?: string; ort?: string; kanton?: string } {
  const m = /^(.*?)\s*\b(\d{4})\s+([^\d(][^(]*?)\s*(?:\(([A-Z]{2})\))?\s*$/.exec(text.trim());
  if (!m) return { strasse: text.trim() };
  return { strasse: m[1].trim(), plz: m[2], ort: m[3].trim(), kanton: m[4] };
}

/** Vorschlag für den Betriebsnamen aus der Strasse, z. B. «Reutershaus 2» → «Hof Reutershaus». */
export function betriebsnameVorschlag(strasse: string): string {
  const ohneNummer = strasse.replace(/\s+\d+\s*[a-zA-Z]?$/, '').trim();
  return ohneNummer ? `Hof ${ohneNummer}` : '';
}

type Roh = Record<string, unknown>;
const istObjekt = (x: unknown): x is Roh => typeof x === 'object' && x !== null && !Array.isArray(x);
const zahlOderUndef = (x: unknown): number | undefined => {
  const n = typeof x === 'string' ? Number(x.replace(',', '.')) : x;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
};
const textOderUndef = (x: unknown): string | undefined => (typeof x === 'string' && x.trim() ? x.trim() : typeof x === 'number' ? String(x) : undefined);

export function parseSuche(antwort: unknown): Adresstreffer[] {
  const liste = istObjekt(antwort) && Array.isArray(antwort.results) ? antwort.results : [];
  const aus: Adresstreffer[] = [];
  for (const r of liste) {
    if (!istObjekt(r)) continue;
    const a = istObjekt(r.attrs) ? r.attrs : r;
    const lat = zahlOderUndef(a.lat);
    const lon = zahlOderUndef(a.lon);
    if (lat === undefined || lon === undefined || lat < 45 || lat > 48.5 || lon < 5 || lon > 11) continue; // nur Schweiz
    const text = labelSaeubern(String(a.label ?? ''));
    if (!text) continue;
    const o = ortAusLabel(text);
    aus.push({ text, lat, lon, plz: o.plz, ort: o.ort, kanton: o.kanton, herkunft: textOderUndef(a.origin) });
  }
  return aus;
}

/** Gemeindename und Kanton aus der Antwort der Gemeindegrenzen-Abfrage (so gut es geht, Feldnamen sind nicht garantiert). */
export function parseGemeinde(antwort: unknown): { gemeinde?: string; kanton?: string } {
  const liste = istObjekt(antwort) && Array.isArray(antwort.results) ? antwort.results : [];
  const r = liste.find(istObjekt);
  if (!r) return {};
  const a = istObjekt(r.properties) ? r.properties : istObjekt(r.attributes) ? r.attributes : {};
  const gemeinde = textOderUndef(a.gemname) ?? textOderUndef(a.name) ?? textOderUndef(a.gemeindename);
  const kanton = textOderUndef(a.kanton) ?? textOderUndef(a.kantonskuerzel);
  return { gemeinde, kanton: kanton && /^[A-Z]{2}$/.test(kanton) ? kanton : undefined };
}

// ------------------------------------------------------------------ Antworten der Nutzungsflächen

/** `bezugsjahr` kommt als Jahreszahl (2025) oder als Datum (20250101 bzw. '2025-01-01'). */
export function bezugsjahrNormalisieren(x: unknown): number | undefined {
  const n = zahlOderUndef(x);
  if (n !== undefined) {
    if (n >= 1990 && n <= 2100) return Math.round(n);
    if (n >= 19900101 && n <= 21001231) return Math.floor(n / 10000);
    return undefined;
  }
  if (typeof x === 'string') {
    const m = /^(\d{4})/.exec(x.trim());
    if (m) return bezugsjahrNormalisieren(Number(m[1]));
  }
  return undefined;
}

function geometrieAusRohwert(g: unknown): GeoPolygon | undefined {
  if (istFlaeche(g)) return g;
  if (istObjekt(g) && Array.isArray(g.rings)) return esriRingeZuGeometrie(g.rings as number[][][]);
  return undefined;
}

/** Wandelt ein einzelnes Ergebnis von identify/find in eine Fläche um (oder undefined, wenn unbrauchbar). */
export function parseFlaeche(r: unknown): BlwFlaeche | undefined {
  if (!istObjekt(r)) return undefined;
  const a = istObjekt(r.properties) ? r.properties : istObjekt(r.attributes) ? r.attributes : undefined;
  const g = geometrieAusRohwert(r.geometry);
  if (!a || !g) return undefined;
  const geometrie = bereinigen(g);
  const schluessel = textOderUndef(r.featureId) ?? textOderUndef(r.id) ?? textOderUndef(a.t_id) ?? textOderUndef(a.nutzungsidentifikator) ?? textOderUndef(a.id);
  if (!schluessel) return undefined;
  const nutzungDe = textOderUndef(a.nutzung_de) ?? textOderUndef(a.nutzung) ?? textOderUndef(a.hauptkategorie_de) ?? '';
  const m2Angabe = zahlOderUndef(a.flaeche_m2);
  return {
    schluessel,
    id: textOderUndef(a.nutzungsidentifikator) ?? textOderUndef(a.t_id) ?? schluessel,
    geometrie,
    mitte: schwerpunkt(geometrie),
    nutzung: { de: nutzungDe, fr: textOderUndef(a.nutzung_fr), it: textOderUndef(a.nutzung_it) },
    hauptkategorie: textOderUndef(a.hauptkategorie_de),
    lnfCode: zahlOderUndef(a.lnf_code),
    bezugsjahr: bezugsjahrNormalisieren(a.bezugsjahr),
    flaecheM2: m2Angabe !== undefined && m2Angabe > 0 ? m2Angabe : Math.round(flaecheM2(geometrie)),
    burNr: textOderUndef(a.bur_nr),
    bewirtschaftungsgrad: zahlOderUndef(a.bewirtschaftungsgrad),
  };
}

export function parseFlaechen(antwort: unknown): BlwFlaeche[] {
  const liste = istObjekt(antwort) && Array.isArray(antwort.results) ? antwort.results : [];
  const gesehen = new Set<string>();
  const aus: BlwFlaeche[] = [];
  for (const r of liste) {
    const f = parseFlaeche(r);
    if (!f || gesehen.has(f.schluessel)) continue;
    gesehen.add(f.schluessel);
    aus.push(f);
  }
  return aus;
}

/** Fügt Flächen zusammen; bei gleichem Schlüssel gewinnt der erste Eintrag. */
export function flaechenVereinen(a: BlwFlaeche[], b: BlwFlaeche[]): BlwFlaeche[] {
  const karte = new Map(a.map((f) => [f.schluessel, f]));
  for (const f of b) if (!karte.has(f.schluessel)) karte.set(f.schluessel, f);
  return [...karte.values()];
}

export function nutzungText(f: BlwFlaeche, sprache: Sprache = 'de'): string {
  return (sprache !== 'de' ? f.nutzung[sprache] : undefined) ?? f.nutzung.de;
}

// ------------------------------------------------------------------ BUR-Nummer

const nurZiffern = (s: string) => s.replace(/\D/g, '');

/** Schlüssel aller Flächen, deren BUR-Nummer passt (Leerzeichen und Punkte werden ignoriert). */
export function burAuswahl(flaechen: BlwFlaeche[], bur: string): string[] {
  const gesucht = nurZiffern(bur);
  if (gesucht.length < 4) return [];
  return flaechen.filter((f) => f.burNr && nurZiffern(f.burNr) === gesucht).map((f) => f.schluessel);
}

// ------------------------------------------------------------------ Typ und Kultur

/** Stichwörter (kleingeschrieben) → Kulturcode aus dem Kulturkatalog. Reihenfolge ist wichtig. */
const KULTUR_STICHWORTE: [RegExp, string][] = [
  [/winterweizen|futterweizen/, 'winterweizen'],
  [/sommerweizen|hartweizen/, 'sommerweizen'],
  [/dinkel/, 'dinkel'],
  [/wintergerste/, 'wintergerste'],
  [/sommergerste/, 'sommergerste'],
  [/triticale/, 'triticale'],
  [/roggen/, 'roggen'],
  [/hafer/, 'hafer'],
  [/körnermais|koernermais/, 'koernermais'],
  [/mais/, 'silomais'],
  [/zuckerrüben|zuckerrueben/, 'zuckerrueben'],
  [/futterrüben|futterrueben|runkel/, 'futterrueben'],
  [/kartoffel/, 'kartoffeln'],
  [/raps/, 'winterraps'],
  [/sonnenblume/, 'sonnenblumen'],
  [/soja/, 'soja'],
  [/eiweisserbse|eiweisspflanzen.*erbse|erbsen/, 'eiweisserbsen'],
  [/ackerbohne|puffbohne|saubohne/, 'ackerbohnen'],
  [/kunstwiese/, 'kunstwiese'],
  [/extensiv genutzte|wenig intensiv|streuefläche|streue/, 'extensive_wiese'],
  [/weide/, 'weide'],
  [/dauerwiese|naturwiese|wiese/, 'naturwiese'],
  [/gemüse|gemuese|salat|zwiebel|karotten|rüebli|kabis|lauch|sellerie|kohl/, 'gemuese'],
  [/brache/, 'brache'],
];

/** Kulturcode zu einer Fläche: zuerst über den LNF-Code, dann über Stichwörter im Nutzungstext. */
export function kulturCodeAbleiten(f: Pick<BlwFlaeche, 'lnfCode' | 'nutzung' | 'hauptkategorie'>): string | undefined {
  const perCode = kulturZuLnfCode(f.lnfCode);
  if (perCode) return perCode.code;
  const text = `${f.nutzung.de} ${f.hauptkategorie ?? ''}`.toLowerCase();
  for (const [re, code] of KULTUR_STICHWORTE) if (re.test(text)) return code;
  return undefined;
}

const RE_SPEZIAL = /rebe|obstanlage|obst(?!bäume)|beeren|baumschul|hopfen|tabak|gewächshaus|christbaum|spargel|heil- und gewürz|gewürz|nüsse|kastanie/;
const RE_BFF = /extensiv|wenig intensiv|streue|hecke|feldgehölz|gehölz|buntbrache|rotationsbrache|säume|saum|ackerschonstreifen|blühstreifen|hochstamm|uferwiese|ufergehölz|trockenmauer|steinhaufen|biodiversität|bff/;
const RE_DAUERGRUEN = /wiese|weide|dauergrün|grünland|alp|sömmerung/;
const RE_ACKER = /getreide|mais|rüben|kartoffel|raps|sonnenblume|soja|erbse|bohne|lein|hirse|ackerbau|hackfrucht|ölsaat|eiweiss|gemüse|brache|ackerfläche|futterbau/;

/** Feldtyp (Acker, Dauergrünland, …) aus Kultur bzw. BLW-Text. Unbekanntes wird 'andere'. */
export function typAbleiten(f: Pick<BlwFlaeche, 'lnfCode' | 'nutzung' | 'hauptkategorie'>): Feld['typ'] {
  const text = `${f.nutzung.de} ${f.hauptkategorie ?? ''}`.toLowerCase();
  const code = kulturCodeAbleiten(f);
  if (code) {
    const k = kulturHolen(code);
    if (k.kategorie === 'bff') return 'bff';
    if (k.kategorie === 'dauergruen') return 'dauergruen';
    if (k.acker) return 'acker';
  }
  if (RE_SPEZIAL.test(text)) return 'spezial';
  if (RE_BFF.test(text)) return 'bff';
  if (/kunstwiese/.test(text)) return 'acker';
  if (RE_DAUERGRUEN.test(text)) return 'dauergruen';
  if (RE_ACKER.test(text)) return 'acker';
  return 'andere';
}

// ------------------------------------------------------------------ Entwürfe zum Speichern

export interface FeldEntwurf {
  feld: Neu<Feld> & { id: string };
  anbau?: Neu<Anbau>;
}

/** Baut Feld und (bei erkannter Kultur) Anbau für das Bezugsjahr. `id` muss vorgegeben werden, damit der Anbau darauf verweist. */
export function feldEntwurf(f: BlwFlaeche, name: string, id: string, jahrFallback: number): FeldEntwurf {
  const nutzung = f.nutzung.de || undefined;
  const feld: FeldEntwurf['feld'] = {
    id,
    name: name.trim() || f.nutzung.de || 'Feld',
    geometrie: f.geometrie,
    flaecheAren: Math.round((f.flaecheM2 / 100) * 100) / 100,
    herkunft: 'blw',
    blw: { id: f.id, bezugsjahr: f.bezugsjahr, lnfCode: f.lnfCode, nutzung },
    typ: typAbleiten(f),
    aktiv: true,
  };
  const kultur = kulturCodeAbleiten(f);
  const anbau: Neu<Anbau> | undefined = kultur
    ? { feldId: id, jahr: f.bezugsjahr ?? jahrFallback, kultur, art: 'haupt' }
    : undefined;
  return { feld, anbau };
}

/** Sortiert Flächen nach Abstand zum Hof (nächste zuerst). */
export function nachAbstand(flaechen: BlwFlaeche[], hof: Position | undefined): BlwFlaeche[] {
  if (!hof) return [...flaechen];
  return [...flaechen].sort((a, b) => entfernungM(a.mitte, hof) - entfernungM(b.mitte, hof));
}

/** Standardnamen «Feld 1», «Feld 2», … in der Reihenfolge der Liste. */
export function standardNamen(flaechen: BlwFlaeche[], vorlage: string): Map<string, string> {
  return new Map(flaechen.map((f, i) => [f.schluessel, `${vorlage} ${i + 1}`]));
}

export function auswahlSumme(flaechen: BlwFlaeche[], auswahl: ReadonlySet<string>): { anzahl: number; ha: number } {
  let m2 = 0;
  let anzahl = 0;
  for (const f of flaechen) {
    if (!auswahl.has(f.schluessel)) continue;
    anzahl++;
    m2 += f.flaecheM2;
  }
  return { anzahl, ha: m2 / 10000 };
}

export function betriebEntwurf(p: {
  name: string; adresse: string; plz: string; ort: string; gemeinde?: string; kanton?: string;
  standort?: Position; burNr?: string; label: Betrieb['label']; oelnVariante: Betrieb['oelnVariante']; hoehenzone: Betrieb['hoehenzone'];
}): Neu<Betrieb> {
  return {
    name: p.name.trim() || 'Mein Betrieb',
    adresse: p.adresse,
    plz: p.plz,
    ort: p.ort,
    gemeinde: p.gemeinde || p.ort,
    kanton: p.kanton ?? '',
    standort: p.standort,
    burNr: p.burNr || undefined,
    label: p.label,
    oelnVariante: p.oelnVariante,
    hoehenzone: p.hoehenzone,
  };
}

/** Häufigste BUR-Nummer unter den gewählten Flächen (für den Betrieb), falls vorhanden. */
export function burAusAuswahl(flaechen: BlwFlaeche[], auswahl: ReadonlySet<string>): string | undefined {
  const zaehler = new Map<string, number>();
  for (const f of flaechen) if (auswahl.has(f.schluessel) && f.burNr) zaehler.set(f.burNr, (zaehler.get(f.burNr) ?? 0) + 1);
  return [...zaehler.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

// ------------------------------------------------------------------ Netzzugriff

export async function holeJson(url: string, opt: { fetchFn?: FetchFn; timeoutMs?: number; signal?: AbortSignal } = {}): Promise<unknown> {
  const f: FetchFn = opt.fetchFn ?? ((u, i) => fetch(u, i));
  const ctrl = new AbortController();
  let zeitUeberschritten = false;
  const timer = setTimeout(() => { zeitUeberschritten = true; ctrl.abort(); }, opt.timeoutMs ?? 12000);
  const weiter = () => ctrl.abort();
  opt.signal?.addEventListener('abort', weiter);
  try {
    let res: Awaited<ReturnType<FetchFn>>;
    try {
      res = await f(url, { signal: ctrl.signal });
    } catch {
      if (opt.signal?.aborted) throw new NetzFehler('abgebrochen');
      throw new NetzFehler(zeitUeberschritten ? 'zeit' : 'offline');
    }
    if (!res.ok) throw new NetzFehler('status', `HTTP ${res.status}`);
    try {
      return await res.json();
    } catch {
      throw new NetzFehler(opt.signal?.aborted ? 'abgebrochen' : zeitUeberschritten ? 'zeit' : 'format');
    }
  } finally {
    clearTimeout(timer);
    opt.signal?.removeEventListener('abort', weiter);
  }
}

type NetzOpt = { fetchFn?: FetchFn; timeoutMs?: number; signal?: AbortSignal };

export async function adressenSuchen(text: string, opt: NetzOpt = {}): Promise<Adresstreffer[]> {
  if (text.trim().length < 3) return [];
  return parseSuche(await holeJson(suchUrl(text), opt));
}

/** Lädt alle Nutzungsflächen im Rahmen, seitenweise. `beiSeite` meldet den Zwischenstand. */
export async function flaechenLaden(r: Rahmen, opt: NetzOpt & { sprache?: Sprache; beiSeite?: (bisher: BlwFlaeche[]) => void } = {}): Promise<BlwFlaeche[]> {
  let alle: BlwFlaeche[] = [];
  for (let seite = 0; seite < MAX_SEITEN; seite++) {
    const antwort = await holeJson(identifyUrl(r, seite * SEITE, SEITE, opt.sprache), opt);
    const roh = istObjekt(antwort) && Array.isArray(antwort.results) ? antwort.results.length : 0;
    alle = flaechenVereinen(alle, parseFlaechen(antwort));
    opt.beiSeite?.(alle);
    if (roh < SEITE) break;
  }
  return alle;
}

/** Alle Flächen mit dieser BUR-Nummer über MapServer/find (können ausserhalb des geladenen Ausschnitts liegen). */
export async function flaechenNachBur(bur: string, opt: NetzOpt = {}): Promise<BlwFlaeche[]> {
  const ziffern = nurZiffern(bur);
  if (ziffern.length < 4) return [];
  return parseFlaechen(await holeJson(findUrl('bur_nr', ziffern), opt));
}

export async function gemeindeLaden(lon: number, lat: number, opt: NetzOpt = {}): Promise<{ gemeinde?: string; kanton?: string }> {
  try {
    return parseGemeinde(await holeJson(gemeindeUrl(lon, lat), opt));
  } catch {
    return {};
  }
}
