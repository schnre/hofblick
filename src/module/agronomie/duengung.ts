// Düngung: GRUD-Normen (Ackerkulturen Modul 8, Grasland Modul 9), Korrekturen und `duengeplan`.
// Alle Werte in kg/ha; P2O5 und K2O als Oxid, Mg als Element, N als Reinstickstoff (Norm = Bedarf an verfügbarem N).
// Die App ersetzt weder die Suisse-Bilanz noch die Beratung (PLAN.md, Grundsatz 2).
import type { Anbau, Begruendung, Betrieb, Bodenprobe, Datum, Feld, Massnahme, QuellenVerweis, Versorgungsklasse } from '../../kern/typen';
import { jahrVon, plusTage, tageZwischen } from '../../kern/datum';
import { mehrsprachig } from '../../i18n';
import { bioDuenger, DUENGER, duengerHolen, naehrstoffeAusGehalten, naehrstoffeBerechnen, nAusnutzung, type Duenger, type Nutzung } from './duenger';
import { MAX_FAKTOR_FUTTERBAU, MAX_GUELLE_GABE_M3, MAX_HANDEL_GABEN_PK, MAX_HOF_GABEN, MAX_K2O_GABE_KG, MAX_MG_GABE_KG, MAX_N_GABE_KG, MAX_P2O5_GABE_KG, MAX_PRODUKT_GABE_KG } from './grenzen';
import { fensterAlsDatum, KALENDER, type StadiumSchluessel } from './kalender';
import { kulturHolen, type Kultur } from './kulturen';
import { QUELLE } from './quellen';
import { jahreText, t } from './texte';

// ------------------------------------------------------------------ Normen

export type NaehrstoffBedarf = 'n' | 'p2o5' | 'k2o' | 'mg';
export type Bilanz = Record<NaehrstoffBedarf, number>;

export interface Norm {
  kultur: string;
  /** Bezeichnung in GRUD. */
  grud: string;
  /** Referenzertrag, auf den sich die Norm bezieht. */
  referenzertrag: number;
  ertragEinheit: 'dt_korn' | 'dt_ts' | 'dt_frisch';
  n: number;
  /** N-Norm je Sortengruppe 1/2/3 (nur Kartoffeln, Tab. 10: −40 / Norm / +40). */
  nSortengruppen?: [number, number, number];
  p2o5: number;
  k2o: number;
  mg: number;
  /** Ertragskorrektur N: kg N je dt Mehrertrag bis `maxErtrag` (Tab. 11). */
  nProDt?: number;
  maxErtrag?: number;
  quelle: QuellenVerweis;
  unsicher?: boolean;
  kommentar?: string;
}

const T9 = QUELLE.GRUD8_T9;
function norm(kultur: string, grud: string, ref: number, einheit: Norm['ertragEinheit'], n: number, p2o5: number, k2o: number, mg: number, extra: Partial<Norm> = {}): Norm {
  return { kultur, grud, referenzertrag: ref, ertragEinheit: einheit, n, p2o5, k2o, mg, quelle: T9, ...extra };
}

/** GRUD 2017 Modul 8, Tab. 9: Düngungsnormen bei Referenzertrag. */
export const NORMEN: Norm[] = [
  norm('winterweizen', 'Winterweizen (Brot-/Biskuitweizen)', 60, 'dt_korn', 140, 63, 81, 15, { nProDt: 1.0, maxErtrag: 80, quelle: T9 }),
  norm('futterweizen', 'Winterweizen (Futterweizen)', 75, 'dt_korn', 140, 76, 90, 15, { nProDt: 1.0, maxErtrag: 95 }),
  norm('sommerweizen', 'Sommerweizen', 50, 'dt_korn', 120, 52, 86, 10),
  norm('wintergerste', 'Wintergerste', 60, 'dt_korn', 110, 64, 103, 15, { nProDt: 0.7, maxErtrag: 90 }),
  norm('sommergerste', 'Sommergerste', 55, 'dt_korn', 90, 58, 118, 10),
  norm('hafer', 'Hafer (Sommerhafer)', 55, 'dt_korn', 90, 63, 175, 15),
  norm('roggen', 'Winterroggen', 55, 'dt_korn', 90, 58, 89, 15, { nProDt: 0.8, maxErtrag: 80 }),
  norm('dinkel', 'Dinkel', 45, 'dt_korn', 100, 54, 85, 15),
  norm('triticale', 'Wintertriticale', 60, 'dt_korn', 110, 54, 132, 10, { nProDt: 0.3, maxErtrag: 95 }),
  norm('emmer_einkorn', 'Emmer / Einkorn', 25, 'dt_korn', 30, 34, 42, 10),
  norm('koernermais', 'Körnermais', 100, 'dt_korn', 110, 103, 235, 25),
  norm('silomais', 'Silomais', 185, 'dt_ts', 110, 103, 235, 25),
  norm('kartoffeln', 'Speise- und Verarbeitungskartoffeln', 450, 'dt_frisch', 120, 82, 448, 20, { nSortengruppen: [80, 120, 160], quelle: QUELLE.GRUD8_T10 }),
  norm('fruehkartoffeln', 'Frühkartoffeln', 300, 'dt_frisch', 110, 71, 348, 20, { nSortengruppen: [70, 110, 150], quelle: QUELLE.GRUD8_T10 }),
  norm('pflanzkartoffeln', 'Pflanzkartoffeln', 250, 'dt_frisch', 100, 62, 318, 20, { nSortengruppen: [60, 100, 140], quelle: QUELLE.GRUD8_T10 }),
  norm('zuckerrueben', 'Zuckerrüben', 900, 'dt_frisch', 100, 92, 383, 70),
  norm('futterrueben', 'Futterrüben', 175, 'dt_ts', 100, 120, 476, 60),
  norm('winterraps', 'Winterraps', 35, 'dt_korn', 150, 69, 202, 15, { nProDt: 3.0, maxErtrag: 45 }),
  norm('sommerraps', 'Sommerraps', 25, 'dt_korn', 120, 46, 77, 15),
  norm('sonnenblumen', 'Sonnenblumen', 30, 'dt_korn', 60, 49, 394, 55),
  norm('soja', 'Sojabohnen', 30, 'dt_korn', 0, 71, 147, 15),
  norm('eiweisserbsen', 'Eiweisserbsen', 40, 'dt_korn', 0, 78, 154, 20),
  norm('ackerbohnen', 'Ackerbohnen', 40, 'dt_korn', 0, 72, 175, 25),
  norm('lupinen', 'Süsslupinen', 30, 'dt_korn', 0, 42, 121, 20),
  norm('lein', 'Öllein', 20, 'dt_korn', 80, 37, 64, 5),
  norm('hirse_sorghum', 'Hirse', 35, 'dt_korn', 70, 51, 114, 12, { unsicher: true, kommentar: 'GRUD-Zeile «Hirse»; für Sorghum übertragen.' }),
  norm('gruenduengung', 'Gründüngung', 35, 'dt_frisch', 0, 0, 0, 0, { kommentar: 'Keine Düngung; bei Zwischenkulturen auf N verzichten (GRUD Modul 8 Kap. 5.5).' }),
];

const NORM_NACH_CODE = new Map(NORMEN.map((n) => [n.kultur, n]));
export function normHolen(kultur: string): Norm | undefined {
  return NORM_NACH_CODE.get(kultur);
}

// ------------------------------------------------------------------ Grasland (Modul 9)

export type Intensitaet = 'intensiv' | 'mittel' | 'wenig' | 'extensiv';
export interface FutterbauNutzung {
  intensitaet: Intensitaet;
  /** Weide statt Wiese (nur N und Mg hinterlegt). */
  weide?: boolean;
  /** Leguminosen-dominierte Kunstwiese (Luzerne-/Mattenklee-Gras): kein N. */
  kleegras?: boolean;
  hoeheMuM?: number;
  /** Mähweide (Wiese und Weide im Wechsel): Normen wie Wiese, Termine «nach der Nutzung». */
  maehweide?: boolean;
  /** Anzahl Nutzungen (Schnitte bzw. Weidegänge) pro Jahr; bestimmt die Zahl der N-Gaben. */
  nutzungen?: number;
}

interface GraslandNorm {
  /** kg je dt TS: N (von, bis), P2O5, K2O, Mg. */
  n: [number, number];
  p2o5: number;
  k2o: number;
  mg: number;
  /** kg N je Gabe (Mahd), Tab. 7. */
  nGabe: number;
}

/** GRUD 2017 Modul 9, Tab. 3a (Wiesen, je dt TS Ertrag) und Tab. 7 (N je Aufwuchs). */
export const GRASLAND_NORMEN: Record<Intensitaet, GraslandNorm> = {
  intensiv: { n: [1.1, 1.3], p2o5: 0.82, k2o: 2.7, mg: 0.25, nGabe: 30 },
  mittel: { n: [0.8, 1.1], p2o5: 0.71, k2o: 2.3, mg: 0.2, nGabe: 25 },
  wenig: { n: [0.4, 0.6], p2o5: 0.57, k2o: 1.7, mg: 0.15, nGabe: 15 },
  extensiv: { n: [0, 0], p2o5: 0, k2o: 0, mg: 0, nGabe: 0 },
};
/** Weiden: nur N und Mg hinterlegt (P/K nach Stallhaltung gestaffelt, Tab. 3a nicht vollständig gelesen). */
export const WEIDE_NORMEN: Record<Intensitaet, { n: [number, number]; mg: number; nGabe: number }> = {
  intensiv: { n: [1.1, 1.3], mg: 0.2, nGabe: 20 },
  mittel: { n: [0.7, 1.0], mg: 0.15, nGabe: 15 },
  wenig: { n: [0, 0], mg: 0, nGabe: 0 },
  extensiv: { n: [0, 0], mg: 0, nGabe: 0 },
};

/**
 * Weide: P₂O₅ und K₂O je dt TS bei Stallhaltung (Mähweide), GRUD Modul 9 Tab. 3a. Nur als Obergrenze für Hofdünger auf der Weide
 * verwendet (P und K werden bei Weiden nicht als Bedarf berechnet); so bringt der Vorschlag nie mehr P/K als der Entzug.
 */
export const WEIDE_PK_HOFDUENGER: Record<Intensitaet, { p2o5: number; k2o: number }> = {
  intensiv: { p2o5: 0.55, k2o: 1.12 },
  mittel: { p2o5: 0.5, k2o: 1.05 },
  wenig: { p2o5: 0.39, k2o: 0.45 },
  extensiv: { p2o5: 0, k2o: 0 },
};

/**
 * Richtertrag Grasland in dt TS/ha nach Höhe ü. M. Intensive Wiese: 159 − 0,058 × Höhe (GRUD Modul 9 Tab. 1a, unter 500 m wie 500 m).
 * Übrige Gleichungen sind linear zwischen den Beispielwerten in Tab. 1b (500 m / 1300 m) abgeleitet → `unsicher`.
 */
export function graslandErtrag(n: FutterbauNutzung, hoehe = 500): number {
  const h = Math.max(500, hoehe);
  const tab: Record<string, [number, number]> = { 'wiese.intensiv': [130, 84], 'wiese.mittel': [98, 61], 'wiese.wenig': [64, 38], 'weide.intensiv': [110, 73] };
  if (n.intensitaet === 'intensiv' && !n.weide) return Math.round(159 - 0.058 * h);
  const w = tab[`${n.weide ? 'weide' : 'wiese'}.${n.intensitaet}`];
  if (!w) return n.intensitaet === 'extensiv' ? 0 : Math.round(tab['wiese.mittel'][0] - ((h - 500) / 800) * (tab['wiese.mittel'][0] - tab['wiese.mittel'][1]));
  return Math.round(w[0] - ((h - 500) / 800) * (w[0] - w[1]));
}

/** DZV: höchstens 30 kg verfügbarer Stickstoff je ha und Jahr auf wenig intensiv genutzten Wiesen (BFF); Wortlaut der aktuellen Fassung nicht gelesen, UNSICHER. */
export const DZV_WENIG_INTENSIV_N_MAX = 30;

const HOEHE_ZONE: Record<Betrieb['hoehenzone'], number> = { tal: 500, huegel: 650, berg1: 800, berg2: 975, berg3: 1125, berg4: 1300 };

function futterbauStandard(kultur: string): FutterbauNutzung | undefined {
  switch (kultur) {
    case 'kunstwiese':
    case 'naturwiese':
      return { intensitaet: 'intensiv' };
    case 'wiese_wenig_intensiv':
      return { intensitaet: 'wenig' };
    case 'weide':
      return { intensitaet: 'intensiv', weide: true };
    case 'extensive_wiese':
    case 'extensive_weide':
      return { intensitaet: 'extensiv' };
    default:
      return undefined;
  }
}

const INTENSITAET_AUS_FELD: Record<NonNullable<Feld['nutzungsintensitaet']>, Intensitaet> = { intensiv: 'intensiv', mittel_intensiv: 'mittel', wenig_intensiv: 'wenig', extensiv: 'extensiv' };

/**
 * Nutzung des Graslands aus den Angaben am Feld (`nutzungsintensitaet`, `nutzungenProJahr`, `nutzungsart`).
 * Fehlt die Intensität, gilt «intensiv» (`angenommen: true`), ausser die Kultur legt sie fest (wenig intensive und extensive Wiese/Weide).
 */
export function futterbauAbleiten(feld: Pick<Feld, 'nutzungsintensitaet' | 'nutzungenProJahr' | 'nutzungsart'>, kulturCode: string): { nutzung: FutterbauNutzung; angenommen: boolean } | undefined {
  const std = futterbauStandard(kulturCode);
  if (!std) return undefined;
  const festgelegt = std.intensitaet === 'wenig' || std.intensitaet === 'extensiv';
  const gewaehlt = feld.nutzungsintensitaet ? INTENSITAET_AUS_FELD[feld.nutzungsintensitaet] : undefined;
  const intensitaet = gewaehlt ?? std.intensitaet;
  const weide = feld.nutzungsart ? feld.nutzungsart === 'weide' : std.weide;
  const nutzung: FutterbauNutzung = { ...std, intensitaet, ...(weide ? { weide: true } : { weide: undefined }), ...(feld.nutzungsart === 'maehweide' ? { maehweide: true } : {}) };
  if (feld.nutzungenProJahr && feld.nutzungenProJahr > 0) nutzung.nutzungen = Math.round(feld.nutzungenProJahr);
  return { nutzung, angenommen: !gewaehlt && !festgelegt };
}

/**
 * Übliche Zahl Nutzungen je Intensität (GRUD Modul 9 Tab. 1b, Wiesen): intensiv 5–6 bis 500 m, 3 bei 1300 m; mittel intensiv 4–5 bzw. 2;
 * wenig intensiv 3 bzw. 1–2. Zwischenwerte linear nach Höhe.
 */
export function nutzungenErwartet(intensitaet: Intensitaet, hoehe: number): [number, number] | undefined {
  const tab: Partial<Record<Intensitaet, { tal: [number, number]; hoch: [number, number] }>> = {
    intensiv: { tal: [5, 6], hoch: [3, 3] },
    mittel: { tal: [4, 5], hoch: [2, 2] },
    wenig: { tal: [3, 3], hoch: [1, 2] },
  };
  const e = tab[intensitaet];
  if (!e) return undefined;
  const f = Math.min(1, Math.max(0, (hoehe - 500) / 800));
  return [Math.round(e.tal[0] + (e.hoch[0] - e.tal[0]) * f), Math.round(e.tal[1] + (e.hoch[1] - e.tal[1]) * f)];
}

// ------------------------------------------------------------------ Versorgungsklassen (Modul 2)

/**
 * Repräsentative Korrekturfaktoren je Versorgungsklasse (Düngung = Norm × Faktor). GRUD Modul 2 Tab. 8 definiert die Klassen über
 * Faktorbereiche: A > 1,4; B 1,2–1,4; C 0,9–1,1; D 0,4–0,8; E < 0,4. Die genauen Faktoren stehen je Methode/Tongehalt in Tab. 10–18
 * (nicht eingearbeitet); hier Bereichsmitten, E = 0 (UNSICHER).
 */
export const KLASSEN_FAKTOR: Record<Versorgungsklasse, number> = { A: 1.5, B: 1.3, C: 1.0, D: 0.6, E: 0 };
export const KLASSEN_BEREICH: Record<Versorgungsklasse, string> = { A: '> 1,4', B: '1,2–1,4', C: '0,9–1,1', D: '0,4–0,8', E: '< 0,4' };

// ------------------------------------------------------------------ Vorfrucht-Korrektur N (Tab. 13) und Nachwirkung (Tab. 14)

/** Nachwirkung organischer Dünger im 2. Jahr in % des ausgebrachten Gesamt-N (GRUD Modul 8 Tab. 14), nach Düngercode. */
export const NACHWIRKUNG_PROZENT: Record<string, number> = {
  rindvieh_vollguelle: 10,
  rindviehmast_vollguelle: 10,
  rindvieh_guelle_kotarm: 10,
  rindvieh_mist: 10,
  rindvieh_laufstallmist: 10,
  rindviehmast_laufstallmist: 10,
  kaelbermist: 10,
  pferdemist: 5,
  schaf_ziegenmist: 10,
  schweineguelle_mast: 10,
  schweineguelle_zucht: 10,
  schweinemist: 10,
  hennenkot_kotband: 10,
  hennenmist_bodenhaltung: 10,
  pouletmist: 5,
  trutenmist: 5,
  kompost: 0,
};

export interface Korrektur {
  naehrstoff: NaehrstoffBedarf;
  /** kg/ha (additiv) oder Faktor (multiplikativ, `art: 'faktor'`). */
  wert: number;
  art: 'kg' | 'faktor';
  text: string;
  quelle: QuellenVerweis;
  unsicher?: boolean;
}

// ------------------------------------------------------------------ Düngeplan

export interface HofduengerVorrat {
  code: string;
  /** Verdünnung (Teile Wasser auf 1 Teil Gülle), nur flüssige Hofdünger. */
  verduennung?: number;
  /** Verfügbare Menge in m³ bzw. t pro ha dieses Felds (optional Obergrenze). */
  maxMengeProHa?: number;
}

export interface DuengeplanEingabe {
  feld: Feld;
  /** Der Anbau, für den gedüngt wird (Kultur, Erntejahr, Zielertrag). */
  anbau: Anbau;
  betrieb: Pick<Betrieb, 'label' | 'hoehenzone'>;
  /** Alle Massnahmen des Felds (werden nach Anbau/Jahr gefiltert). */
  massnahmen?: Massnahme[];
  /** Bodenproben des Felds (die neueste wird verwendet). */
  bodenproben?: Bodenprobe[];
  /** Anbau-Historie des Felds (Vorfrucht, Kunstwiesenjahre). */
  historie?: Anbau[];
  /** Eigene Hofdünger in Reihenfolge der Präferenz. Standard: Rindvieh-Vollgülle 1:1. */
  hofduenger?: HofduengerVorrat[];
  /** Erwarteter Ertrag in dt/ha (Einheit der Norm); Standard: `anbau.zielertragDtHa`, sonst Referenzertrag. */
  ertragDtHa?: number;
  /** Kartoffeln: Sortengruppe 1/2/3 (GRUD Tab. 10). */
  sortengruppe?: 1 | 2 | 3;
  /** Gemessener Nmin-Wert 0–90 cm in kg N/ha (verfeinert die 1. Gabe, Info). */
  nmin?: number;
  /** Mineralisierungspotenzial (Humus/Ton, GRUD Tab. 12), falls bekannt. */
  mineralisierung?: 'schwach_massig' | 'massig' | 'massig_hoch' | 'hoch_sehr_hoch' | 'sehr_hoch';
  /** Nutzung für Grasland. */
  futterbau?: FutterbauNutzung;
  /** Stichtag für Hinweise (Standard: heute nicht bekannt → keine datumsabhängigen Hinweise). */
  stichtag?: Datum;
}

export interface AusgebrachteMenge {
  massnahmeId: string;
  datum: Datum;
  produkt: string;
  menge: number;
  einheit: string;
  /** kg/ha: Gesamt-N, verfügbarer N, P2O5, K2O, Mg. */
  n: number;
  nVerfuegbar: number;
  p2o5: number;
  k2o: number;
  mg: number;
}

export interface TeilgabeVorschlag {
  nr: number;
  /** Stadium bzw. Beschreibung. */
  stadium: string;
  von?: Datum;
  bis?: Datum;
  /** Geplante verfügbare N-Menge dieser Gabe (kg N/ha). */
  nKgHa: number;
  /** Bereits durch ausgebrachte Dünger gedeckt (kg N/ha). */
  nGedeckt: number;
  /** Noch offen (kg N/ha). */
  nOffen: number;
  /** Vorgeschlagenes Produkt für die offene Menge (bei Hofdünger: eine Gabe, höchstens die Gabengrenze aus `grenzen.ts`). */
  produkt?: GabeProdukt;
  /** Ergänzung in derselben Gabe: Handelsdünger für den N, den der Hofdünger nicht deckt. */
  ergaenzung?: GabeProdukt;
}

export interface GabeProdukt {
  code: string;
  menge: number;
  einheit: Duenger['einheit'];
  verduennung?: number;
  naehrstoffe: Partial<Record<'n' | 'nVerfuegbar' | 'p2o5' | 'k2o' | 'mg', number>>;
}

export interface ProduktVorschlag {
  code: string;
  name: string;
  /** Gesamtmenge pro ha. */
  menge: number;
  einheit: Duenger['einheit'];
  verduennung?: number;
  /** Aufgeteilt in Gaben (Menge pro Gabe, ≤ Höchstmenge). */
  gaben: number;
  mengeProGabe: number;
  naehrstoffe: Partial<Record<'n' | 'nVerfuegbar' | 'p2o5' | 'k2o' | 'mg', number>>;
  begruendung: BegruendungAgro2[];
}
type BegruendungAgro2 = Begruendung & { regel: string; unsicher?: boolean };

export interface Duengeplan {
  kultur: string;
  jahr: number;
  nutzung: Nutzung;
  ertragDtHa: number;
  /** Norm bei Referenzertrag (vor Korrekturen). */
  norm: Bilanz;
  /** Korrigierter Bedarf. */
  bedarf: Bilanz;
  korrekturen: Korrektur[];
  /** Bereits ausgebracht (aus den Massnahmen). N = verfügbarer N. */
  ausgebracht: Bilanz;
  ausgebrachtDetails: AusgebrachteMenge[];
  /** Restbedarf (nicht negativ). */
  rest: Bilanz;
  /** Überschuss (positiv, wenn mehr ausgebracht als Bedarf). */
  ueberschuss: Bilanz;
  /** Vorschlag: zuerst eigener Hofdünger, dann Handelsdünger. */
  hofduenger: ProduktVorschlag[];
  handelsduenger: ProduktVorschlag[];
  /** Restbedarf nach Vorschlag. */
  restNachVorschlag: Bilanz;
  teilgaben: TeilgabeVorschlag[];
  /** Hinweise, Warnungen, Rechtsgrundlagen. */
  hinweise: BegruendungAgro2[];
  /** `true`, wenn die Kultur keine hinterlegte Norm hat (Plan leer). */
  keineNorm: boolean;
  /** Grasland: Nutzungsintensität war nicht erfasst und wurde als «intensiv» angenommen. */
  intensitaetAngenommen: boolean;
}

const Z0: Bilanz = { n: 0, p2o5: 0, k2o: 0, mg: 0 };
const r0 = (x: number) => Math.round(x);
const r1 = (x: number) => Math.round(x * 10) / 10;
const nullen = (): Bilanz => ({ ...Z0 });
const bg = (regel: string, wirkung: Begruendung['wirkung'], text: string, quelle?: QuellenVerweis, unsicher?: boolean): BegruendungAgro2 => ({ regel, wirkung, text, ...(quelle ? { quelle } : {}), ...(unsicher ? { unsicher } : {}) });

/** Letzte Bodenprobe (nach Datum). */
export function neuesteBodenprobe(proben: Bodenprobe[] | undefined, feldId: string): Bodenprobe | undefined {
  return (proben ?? []).filter((p) => !p.geloescht && p.feldId === feldId).sort((a, b) => b.datum.localeCompare(a.datum))[0];
}

/** Anzahl aufeinanderfolgender Kunstwiesenjahre, die im Jahr `bis` enden. */
function kunstwieseLauf(hist: Anbau[], feldId: string, bis: number): number {
  let n = 0;
  for (let j = bis; hist.some((a) => !a.geloescht && a.feldId === feldId && a.art === 'haupt' && a.jahr === j && kulturHolen(a.kultur).ffGruppe === 'kunstwiese'); j--) n++;
  return n;
}

const FRUEHREIF_HERBST = new Set(['wintergerste', 'winterraps']);

/** Frühjahrssaat im Februar/März (GRUD Tab. 13, Stroh): nach Saatdatum, sonst nach dem Kulturkalender. */
function fruehjahrssaat(k: Kultur, a: Anbau): boolean {
  if (k.winter) return false;
  if (a.saat) {
    const m = Number(a.saat.slice(5, 7));
    return m === 2 || m === 3;
  }
  const kal = KALENDER[k.code];
  return !!kal && !kal.saatVorjahr && kal.saat.von < '04';
}

function vorfruchtKorrektur(k: Kultur, a: Anbau, hist: Anbau[], feldId: string): { korrekturen: Korrektur[]; hinweise: BegruendungAgro2[] } {
  const out: Korrektur[] = [];
  const hin: BegruendungAgro2[] = [];
  const vj = a.jahr - 1;
  const vorherAnbau = hist.filter((x) => !x.geloescht && x.feldId === feldId && x.art === 'haupt' && x.jahr === vj);
  const vorher = vorherAnbau.map((x) => kulturHolen(x.kultur));
  const herbst = !!k.winter;
  const kw = kunstwieseLauf(hist, feldId, vj);
  const add = (wert: number, key: Parameters<typeof t>[0], werte: Record<string, string | number>, unsicher = false) => out.push({ naehrstoff: 'n', wert, art: 'kg', text: t(key, werte), quelle: QUELLE.GRUD8_T13, ...(unsicher ? { unsicher } : {}) });
  if (kw > 0) {
    const tab = kw >= 3 ? [-30, -40] : kw === 2 ? [-20, -30] : [-10, -20];
    add(herbst ? tab[0] : tab[1], 'korrVorfruchtWiese', { jahre: jahreText(kw), wert: herbst ? tab[0] : tab[1], termin: t(herbst ? 'terminHerbst' : 'terminFruehling') });
  } else if (kunstwieseLauf(hist, feldId, vj - 1) >= 3) {
    add(-10, 'korrVorVorfruchtWiese', {});
  }
  for (const [i, v] of vorher.entries()) {
    if (v.kategorie === 'leguminose' && v.stickstoffbindend) {
      const [wert, bereich] = herbst ? (FRUEHREIF_HERBST.has(k.code) ? [-50, '40–60'] : [-30, '20–40']) : [-10, '0–20'];
      add(wert as number, 'korrVorfruchtLeguminose', { vorher: mehrsprachig(v.name), bereich }, true);
    } else if (v.ffGruppe === 'ruebe') add(-20, 'korrVorfruchtRuebe', { vorher: mehrsprachig(v.name) }, true);
    else if (v.ffGruppe === 'kartoffel') add(-10, 'korrVorfruchtKartoffel', {});
    // Stroh von Getreide oder Körnermais (GRUD Tab. 13): eingearbeitet +20 (Herbstsaat) bzw. +10 (Frühjahrssaat Feb.–März), abgeführt 0.
    const strohFrucht = (v.ffGruppe === 'getreide' || v.ffGruppe === 'hafer' || v.code === 'koernermais');
    if (strohFrucht && (herbst || fruehjahrssaat(k, a))) {
      const stroh = vorherAnbau[i]?.stroh;
      if (stroh === 'eingearbeitet') add(herbst ? 20 : 10, 'korrStroh', { vorher: mehrsprachig(v.name), wert: herbst ? '+20' : '+10', saat: t(herbst ? 'saatHerbst' : 'saatFruehjahr') });
      else if (!stroh) hin.push(bg('hinweis.stroh_fehlt', 'info', t('hStrohFehlt', { vorher: mehrsprachig(v.name) }), QUELLE.GRUD8_T13));
    }
  }
  return { korrekturen: out, hinweise: hin };
}

/** Hofdünger-Nährstoffe einer Massnahme (kg/ha). Gespeicherte Nährstoffe haben Vorrang. */
function ausMassnahme(m: Massnahme, nutzung: Nutzung): AusgebrachteMenge | undefined {
  if (m.details.typ !== 'duengung') return undefined;
  const d = m.details;
  let nae = d.naehrstoffe;
  if (!nae) {
    const prod = duengerHolen(d.produkt);
    if (!prod) return undefined;
    const einheitPassend = (prod.einheit === d.einheit) || (prod.einheit === 'kg_ha' && d.einheit === 'kg_ha');
    if (!einheitPassend) return undefined;
    nae = naehrstoffeBerechnen(d.produkt, d.menge, 0, nutzung);
  }
  const n = nae.n ?? nae.nVerfuegbar ?? 0;
  let nv = nae.nVerfuegbar;
  if (nv === undefined) {
    const prod = duengerHolen(d.produkt);
    const a = prod ? nAusnutzung(prod, nutzung) : undefined;
    nv = a !== undefined ? n * a : n;
  }
  return { massnahmeId: m.id, datum: m.datum, produkt: d.produkt, menge: d.menge, einheit: d.einheit, n, nVerfuegbar: nv, p2o5: nae.p2o5 ?? 0, k2o: nae.k2o ?? 0, mg: nae.mg ?? 0 };
}

/** Beginn des Zeitfensters, in dem Düngergaben zum Anbau des Erntejahrs zählen: Winterkulturen ab 1. September des Vorjahrs, sonst 1. Januar. */
function anbauFensterVon(jahr: number, winter: boolean): Datum {
  return winter ? `${jahr - 1}-09-01` : `${jahr}-01-01`;
}

function massnahmenFuerAnbau(e: DuengeplanEingabe, jahr: number, winter: boolean): Massnahme[] {
  const von = anbauFensterVon(jahr, winter);
  const bis = `${jahr}-12-31`;
  return (e.massnahmen ?? []).filter((m) => {
    if (m.geloescht || m.feldId !== e.feld.id || m.typ !== 'duengung') return false;
    if (m.anbauId) return m.anbauId === e.anbau.id;
    return m.datum >= von && m.datum <= bis;
  });
}

/**
 * Düngeplan für einen Anbau: Bedarf (GRUD-Norm + Korrekturen), bereits Ausgebrachtes, Restbedarf, Vorschlag
 * (zuerst eigener Hofdünger, dann Handelsdünger; bei Bio nur zugelassene), N-Teilgaben mit Terminen und Hinweise.
 */
export function duengeplan(e: DuengeplanEingabe): Duengeplan {
  const kultur = kulturHolen(e.anbau.kultur);
  const jahr = e.anbau.jahr;
  const label = e.betrieb.label;
  const bio = label === 'bio-suisse';
  const hist = e.historie ?? [];
  const hinweise: BegruendungAgro2[] = [];
  const korrekturen: Korrektur[] = [];

  const futterAbl = kultur.futterbau ? (e.futterbau ? { nutzung: e.futterbau, angenommen: false } : futterbauAbleiten(e.feld, kultur.code)) : undefined;
  const futter = futterAbl?.nutzung;
  const hoeheGrasland = futter ? (futter.hoeheMuM ?? e.feld.hoeheM ?? HOEHE_ZONE[e.betrieb.hoehenzone]) : 0;
  const nutzung: Nutzung = futter ? 'futterbau' : 'acker';
  const nm = futter ? undefined : normHolen(kultur.code);

  // ---------- Norm bei Referenzertrag, Ertrag
  let normB: Bilanz = nullen();
  let ertrag = 0;
  let referenz = 0;
  if (futter) {
    const hoehe = hoeheGrasland;
    referenz = graslandErtrag(futter, hoehe);
    ertrag = e.ertragDtHa ?? e.anbau.zielertragDtHa ?? referenz;
    if (futter.weide) {
      const w = WEIDE_NORMEN[futter.intensitaet];
      normB = { n: r0(((w.n[0] + w.n[1]) / 2) * referenz), p2o5: 0, k2o: 0, mg: r1(w.mg * referenz) };
      hinweise.push(bg('hinweis.weide_pk', 'info', t('hWeidePK'), QUELLE.GRUD9, true));
    } else {
      const g = GRASLAND_NORMEN[futter.intensitaet];
      const nProDt = futter.kleegras ? 0 : (g.n[0] + g.n[1]) / 2;
      normB = { n: r0(nProDt * referenz), p2o5: r0(g.p2o5 * referenz), k2o: r0(g.k2o * referenz), mg: r1(g.mg * referenz) };
    }
    hinweise.push(bg('hinweis.ertrag_grasland', 'info', t('hErtragGrasland', { ertrag: referenz, hoehe: hoehe }), QUELLE.GRUD9, true));
    if (futter.kleegras) hinweise.push(bg('hinweis.kleegras', 'info', t('hKleegras'), QUELLE.GRUD9));
    if (futterAbl?.angenommen) hinweise.push(bg('hinweis.intensitaet_fehlt', 'abzug', t('hIntensitaetFehlt'), QUELLE.GRUD9, true));
    if (futter.intensitaet === 'extensiv') hinweise.push(bg('hinweis.extensiv', 'info', t('hExtensiv'), QUELLE.DZV, true));
    if (futter.intensitaet === 'wenig') hinweise.push(bg('hinweis.wenig_intensiv', 'info', t('hWenigIntensiv'), QUELLE.GRUD9, true));
    const erwartet = nutzungenErwartet(futter.intensitaet, hoehe);
    if (futter.nutzungen && erwartet && (futter.nutzungen < erwartet[0] - 1 || futter.nutzungen > erwartet[1] + 1)) {
      hinweise.push(bg('hinweis.nutzungen_passen_nicht', 'abzug', t('hNutzungenPassenNicht', { n: futter.nutzungen, intensitaet: t(`intensitaet_${futter.intensitaet}`), von: erwartet[0], bis: erwartet[1] }), QUELLE.GRUD9, true));
    }
  } else if (nm) {
    referenz = nm.referenzertrag;
    ertrag = e.ertragDtHa ?? e.anbau.zielertragDtHa ?? referenz;
    const nBasis = nm.nSortengruppen && e.sortengruppe ? nm.nSortengruppen[e.sortengruppe - 1] : nm.n;
    normB = { n: nBasis, p2o5: nm.p2o5, k2o: nm.k2o, mg: nm.mg };
    if (nm.nSortengruppen && !e.sortengruppe) hinweise.push(bg('hinweis.sortengruppe', 'info', t('hSortengruppe'), QUELLE.GRUD8_T10));
    if (nm.unsicher) hinweise.push(bg('hinweis.norm_unsicher', 'info', t('hNormUnsicher', { text: nm.kommentar ?? '' }), nm.quelle, true));
  }
  const keineNorm = !futter && !nm;
  if (keineNorm) {
    hinweise.push(bg('hinweis.keine_norm', 'info', t('hKeineNorm', { kultur: mehrsprachig(kultur.name) }), QUELLE.GRUD_GESAMT));
    return {
      kultur: kultur.code, jahr, nutzung, ertragDtHa: 0, norm: nullen(), bedarf: nullen(), korrekturen, ausgebracht: nullen(), ausgebrachtDetails: [], rest: nullen(), ueberschuss: nullen(),
      hofduenger: [], handelsduenger: [], restNachVorschlag: nullen(), teilgaben: [], hinweise, keineNorm: true, intensitaetAngenommen: false,
    };
  }

  const bedarf: Bilanz = { ...normB };
  // N je Aufwuchs (GRUD Modul 9 Tab. 7): bei weniger Nutzungen als die Intensität erwarten lässt, sinkt der N-Bedarf entsprechend.
  if (futter && futter.nutzungen && !futter.kleegras) {
    const jeAufwuchs = futter.weide ? WEIDE_NORMEN[futter.intensitaet].nGabe : GRASLAND_NORMEN[futter.intensitaet].nGabe;
    const max = futter.nutzungen * jeAufwuchs;
    if (jeAufwuchs > 0 && bedarf.n > max) {
      korrekturen.push({ naehrstoff: 'n', wert: max - bedarf.n, art: 'kg', text: t('korrNProAufwuchs', { n: futter.nutzungen, proGabe: jeAufwuchs, max }), quelle: QUELLE.GRUD9 });
      bedarf.n = max;
    }
  }
  // Wenig intensiv genutzte Wiese als Biodiversitätsförderfläche: höchstens 30 kg verfügbarer N/ha und Jahr (DZV).
  if (futter && !futter.weide && futter.intensitaet === 'wenig' && kultur.code === 'wiese_wenig_intensiv' && bedarf.n > DZV_WENIG_INTENSIV_N_MAX) {
    korrekturen.push({ naehrstoff: 'n', wert: DZV_WENIG_INTENSIV_N_MAX - bedarf.n, art: 'kg', text: t('korrWenigDzv', { max: DZV_WENIG_INTENSIV_N_MAX }), quelle: QUELLE.DZV, unsicher: true });
    bedarf.n = DZV_WENIG_INTENSIV_N_MAX;
  }

  // ---------- Ertragskorrektur
  const verh = referenz > 0 ? ertrag / referenz : 1;
  if (Math.abs(verh - 1) > 0.005) {
    if (!futter && nm?.nProDt && ertrag > referenz) {
      const eff = Math.min(ertrag, nm.maxErtrag ?? ertrag);
      const zu = r0((eff - referenz) * nm.nProDt);
      bedarf.n += zu;
      korrekturen.push({ naehrstoff: 'n', wert: zu, art: 'kg', text: t('korrErtragN', { ertrag: r0(eff), ref: referenz, wert: zu, proDt: nm.nProDt }), quelle: QUELLE.GRUD8_T11 });
      if (ertrag > (nm.maxErtrag ?? ertrag)) hinweise.push(bg('hinweis.max_ertrag', 'info', t('hMaxErtrag', { max: nm.maxErtrag ?? 0 }), QUELLE.GRUD8_T11));
    } else if (!futter && ertrag < referenz) {
      hinweise.push(bg('hinweis.ertrag_tiefer', 'info', t('hErtragTiefer'), QUELLE.GRUD8_T11, true));
    }
    if (!futter) {
      for (const nn of ['p2o5', 'k2o', 'mg'] as const) {
        const neu = nn === 'mg' ? r1(normB[nn] * verh) : r0(normB[nn] * verh);
        korrekturen.push({ naehrstoff: nn, wert: verh, art: 'faktor', text: t('korrErtragPK', { ertrag: r0(ertrag), ref: referenz, faktor: r1(verh * 100) / 100 }), quelle: QUELLE.GRUD8_T9, unsicher: true });
        bedarf[nn] = neu;
      }
    }
  }

  // ---------- N-Korrekturen: Vorfrucht, Mineralisierung, Nachwirkung
  if (!futter) {
    const vk = vorfruchtKorrektur(kultur, e.anbau, hist, e.feld.id);
    hinweise.push(...vk.hinweise);
    for (const k of vk.korrekturen) {
      korrekturen.push(k);
      bedarf.n += k.wert;
    }
    if (e.mineralisierung) {
      const tab = { schwach_massig: 20, massig: 0, massig_hoch: -20, hoch_sehr_hoch: -60, sehr_hoch: -100 }[e.mineralisierung];
      if (tab) {
        korrekturen.push({ naehrstoff: 'n', wert: tab, art: 'kg', text: t('korrMineralisierung', { wert: tab }), quelle: QUELLE.GRUD8_T12, unsicher: true });
        bedarf.n += tab;
      }
    }
    // Nachwirkung (GRUD Tab. 14): nur Hofdünger, die zu früheren Kulturen ausgebracht wurden (2. Jahr nach der Ausbringung). Gaben zur
    // Kultur dieses Anbaus zählen unten als «ausgebracht» und werden hier nicht zusätzlich angerechnet.
    const zuAnbau = new Set(massnahmenFuerAnbau(e, jahr, !!kultur.winter).map((m) => m.id));
    const fensterVon = anbauFensterVon(jahr, !!kultur.winter);
    const vorjahrVon = `${Number(fensterVon.slice(0, 4)) - 1}${fensterVon.slice(4)}`;
    const vorjahr = (e.massnahmen ?? []).filter((m) => {
      if (m.geloescht || m.feldId !== e.feld.id || m.typ !== 'duengung' || zuAnbau.has(m.id)) return false;
      if (m.anbauId) {
        const ba = hist.find((x) => x.id === m.anbauId);
        if (m.anbauId === e.anbau.id) return false;
        if (ba) return ba.jahr === jahr - 1;
      }
      return m.datum >= vorjahrVon && m.datum < fensterVon;
    });
    let nachN = 0;
    for (const m of vorjahr) {
      if (m.details.typ !== 'duengung') continue;
      const pct = NACHWIRKUNG_PROZENT[m.details.produkt];
      if (!pct) continue;
      const ntot = m.details.naehrstoffe?.n ?? naehrstoffeBerechnen(m.details.produkt, m.details.menge, 0).n ?? 0;
      nachN += (ntot * pct) / 100;
    }
    if (nachN >= 1) {
      korrekturen.push({ naehrstoff: 'n', wert: -r0(nachN), art: 'kg', text: t('korrNachwirkung', { wert: r0(nachN) }), quelle: QUELLE.GRUD8_T14 });
      bedarf.n -= r0(nachN);
    }
  }

  // ---------- P/K/Mg nach Bodenprobe
  const probe = neuesteBodenprobe(e.bodenproben, e.feld.id);
  const klassen: Record<'p2o5' | 'k2o' | 'mg', Versorgungsklasse | undefined> = { p2o5: probe?.klasseP, k2o: probe?.klasseK, mg: probe?.klasseMg };
  if (!probe) hinweise.push(bg('hinweis.keine_bodenprobe', 'info', t('hKeineBodenprobe'), QUELLE.GRUD2_T8));
  else {
    const alter = e.stichtag ? jahrVon(e.stichtag) - jahrVon(probe.datum) : undefined;
    if (alter !== undefined && alter >= 10) hinweise.push(bg('hinweis.bodenprobe_alt', 'abzug', t('hBodenprobeAlt', { jahre: alter }), QUELLE.KIP_DUENG));
    if ((probe.humusProzent ?? 0) >= 10) hinweise.push(bg('hinweis.humus10', 'info', t('hHumus10'), QUELLE.GRUD2_T8));
  }
  for (const n of ['p2o5', 'k2o', 'mg'] as const) {
    const kl = klassen[n];
    if (!kl) continue;
    // Futterbau: Faktor begrenzt (GRUD Modul 2 Tab. 10–12: wenig intensive Wiesen höchstens 1,0; K bei intensiver/mittlerer Nutzung nicht über 1,2)
    const grenze = futter ? MAX_FAKTOR_FUTTERBAU[futter.intensitaet] : Infinity;
    const f = Math.min(KLASSEN_FAKTOR[kl], grenze);
    if (f < KLASSEN_FAKTOR[kl]) korrekturen.push({ naehrstoff: n, wert: f, art: 'faktor', text: t('korrKlasseFutterbau', { nahr: nameNaehrstoff(n), klasse: kl, faktor: f }), quelle: QUELLE.GRUD2_FUTTERBAU, unsicher: n !== 'k2o' || futter?.intensitaet === 'extensiv' });
    else korrekturen.push({ naehrstoff: n, wert: f, art: 'faktor', text: t('korrKlasse', { nahr: nameNaehrstoff(n), klasse: kl, faktor: f, bereich: KLASSEN_BEREICH[kl] }), quelle: QUELLE.GRUD2_T8, unsicher: true });
    bedarf[n] = n === 'mg' ? r1(bedarf[n] * f) : r0(bedarf[n] * f);
    if (kl === 'E') hinweise.push(bg(`hinweis.klasse_e_${n}`, 'info', t('hKlasseE', { nahr: nameNaehrstoff(n) }), QUELLE.GRUD2_T8));
  }
  bedarf.n = Math.max(0, r0(bedarf.n));

  // ---------- bereits ausgebracht
  const mn = massnahmenFuerAnbau(e, jahr, !!kultur.winter);
  const details = mn.map((m) => ausMassnahme(m, nutzung)).filter((x): x is AusgebrachteMenge => !!x).sort((a, b) => a.datum.localeCompare(b.datum));
  const ausg: Bilanz = nullen();
  let nGesamtAusg = 0;
  for (const d of details) {
    ausg.n += d.nVerfuegbar;
    ausg.p2o5 += d.p2o5;
    ausg.k2o += d.k2o;
    ausg.mg += d.mg;
    nGesamtAusg += d.n;
  }
  for (const k of ['n', 'p2o5', 'k2o', 'mg'] as const) ausg[k] = r1(ausg[k]);
  const rest = nullen();
  const ueberschuss = nullen();
  for (const k of ['n', 'p2o5', 'k2o', 'mg'] as const) {
    const diff = bedarf[k] - ausg[k];
    rest[k] = Math.max(0, r1(diff));
    ueberschuss[k] = Math.max(0, r1(-diff));
    if (ueberschuss[k] > Math.max(10, bedarf[k] * 0.1)) hinweise.push(bg(`hinweis.ueberschuss_${k}`, 'abzug', t('hUeberschuss', { nahr: nameNaehrstoff(k), menge: r0(ueberschuss[k]) }), QUELLE.KIP_DUENG));
  }

  // ---------- N-Gaben (Grundlage, auf die Hof- und Handelsdünger verteilt werden)
  const teilgaben = !futter ? teilgabenAcker(kultur, bedarf.n, details, jahr, e.betrieb.hoehenzone) : teilgabenFutter(bedarf.n, futter, details, jahr, hoeheGrasland);

  if (futter && teilgaben.length > 1) hinweise.push(bg('hinweis.letzte_n_gabe', 'info', t('hLetzteNGabe'), QUELLE.GRUD9, true));

  // ---------- Vorschlag Hofdünger
  const restV: Bilanz = { ...rest };
  const abziehen = (nae: Partial<Record<'n' | 'nVerfuegbar' | 'p2o5' | 'k2o' | 'mg', number>>) => {
    restV.n = Math.max(0, r1(restV.n - (nae.nVerfuegbar ?? 0)));
    restV.p2o5 = Math.max(0, r1(restV.p2o5 - (nae.p2o5 ?? 0)));
    restV.k2o = Math.max(0, r1(restV.k2o - (nae.k2o ?? 0)));
    restV.mg = Math.max(0, r1(restV.mg - (nae.mg ?? 0)));
  };
  const hofVorschlag: ProduktVorschlag[] = [];
  const hofJeGabe = new Map<number, GabeProdukt>();
  const vorratAlle: HofduengerVorrat[] = e.hofduenger ?? [{ code: 'rindvieh_vollguelle', verduennung: 1 }];
  // Wenig intensive Wiese: nur Mist (GRUD Modul 9 Tab. 7 Fn. 2, DZV); extensiv: keine Düngung. Handelsdünger entfällt dort ganz.
  const nurMist = !!futter && futter.intensitaet === 'wenig';
  const keineDuengung = !!futter && futter.intensitaet === 'extensiv';
  const vorrat = keineDuengung ? [] : nurMist ? vorratAlle.filter((v) => duengerHolen(v.code)?.art === 'hofduenger_fest') : vorratAlle;
  // Ackerbau: Hofdünger ersetzt die frühen N-Gaben; die letzte Gabe (bei Getreide Fahnenblatt/Ährenschieben) bleibt mineralisch
  // (Praxisregel, nicht aus GRUD belegt).
  const letzteMineralisch = !futter && teilgaben.length >= 3 ? teilgaben.length - 1 : -1;
  if (letzteMineralisch >= 0) hinweise.push(bg('hinweis.hof_letzte_gabe', 'info', t('hHofLetzteGabe'), QUELLE.FACHWISSEN, true));
  let hofGabenGenutzt = 0;
  const weideB = futter?.weide ? WEIDE_PK_HOFDUENGER[futter.intensitaet] : { p2o5: 0, k2o: 0 };
  const weideBudget = { p2o5: weideB.p2o5 * referenz, k2o: weideB.k2o * referenz };
  for (const v of vorrat) {
    const d = duengerHolen(v.code);
    if (!d || !Object.keys(d.gehalte).length) continue;
    if (restV.n < 10) break;
    const proEinheit = naehrstoffeBerechnen(v.code, 1, v.verduennung ?? 0, nutzung);
    const nv = proEinheit.nVerfuegbar ?? 0;
    if (nv <= 0) continue;
    const pe = proEinheit.p2o5 ?? 0;
    const maxG = d.maxGabe?.[nutzung] ?? MAX_GUELLE_GABE_M3[nutzung];
    // Gesamtbudget: Phosphorbedarf (nur wenn P berechnet wird; bei Weide nicht) und verfügbarer Vorrat
    const ke = proEinheit.k2o ?? 0;
    const pGrenze = futter?.weide ? (pe > 0 ? weideBudget.p2o5 / pe : Infinity) : pe > 0 ? restV.p2o5 / pe : Infinity;
    const kGrenze = futter?.weide && ke > 0 ? weideBudget.k2o / ke : Infinity;
    const vorratGrenze = v.maxMengeProHa ?? Infinity;
    if (pGrenze < 1) {
      hinweise.push(bg(`hinweis.hof_p_${v.code}`, 'info', t('hHofPDeckt', { produkt: mehrsprachig(d.name) }), QUELLE.KIP_DUENG));
      continue;
    }
    if (kGrenze < 1) continue;
    let verbleibend = Math.min(pGrenze, kGrenze, vorratGrenze);
    const maxAnzahl = MAX_HOF_GABEN[nutzung] - hofGabenGenutzt;
    const portionen: { idx: number; menge: number }[] = [];
    let durchGaben = false;
    if (teilgaben.length) {
      const frei = teilgaben.map((g, i) => ({ g, i })).filter(({ g, i }) => i !== letzteMineralisch && g.nOffen >= 10 && !hofJeGabe.has(i));
      for (const { g, i } of frei) {
        if (portionen.length >= maxAnzahl) {
          durchGaben = true;
          break;
        }
        const m = Math.floor(Math.min(maxG, g.nOffen / nv, verbleibend));
        if (m < 1) continue;
        portionen.push({ idx: i, menge: m });
        verbleibend -= m;
      }
    } else {
      let nLinks = restV.n;
      for (let k = 0; k < maxAnzahl + 1; k++) {
        const m = Math.floor(Math.min(maxG, nLinks / nv, verbleibend));
        if (m < 1) break;
        if (portionen.length >= maxAnzahl) {
          durchGaben = true;
          break;
        }
        portionen.push({ idx: -1, menge: m });
        verbleibend -= m;
        nLinks -= m * nv;
      }
    }
    if (!portionen.length) continue;
    const menge = portionen.reduce((x, p) => x + p.menge, 0);
    const gaben = portionen.length;
    const nae = naehrstoffeBerechnen(v.code, menge, v.verduennung ?? 0, nutzung);
    const einheitText = d.einheit === 'm3_ha' ? 'm³' : 't';
    let begr = t('vHofN');
    if (durchGaben) begr = t('vHofGaben', { gaben, max: maxG, einheit: einheitText });
    else if (verbleibend < 1 && kGrenze <= Math.min(pGrenze, vorratGrenze) && Number.isFinite(kGrenze)) begr = t('vHofK');
    else if (verbleibend < 1 && pGrenze <= vorratGrenze && Number.isFinite(pGrenze)) begr = t('vHofP');
    else if (verbleibend < 1 && Number.isFinite(vorratGrenze)) begr = t('vHofVorrat');
    hofGabenGenutzt += gaben;
    for (const pt of portionen) {
      if (pt.idx >= 0) hofJeGabe.set(pt.idx, { code: v.code, menge: pt.menge, einheit: d.einheit, naehrstoffe: naehrstoffeBerechnen(v.code, pt.menge, v.verduennung ?? 0, nutzung) });
    }
    hofVorschlag.push({
      code: v.code, name: mehrsprachig(d.name), menge, einheit: d.einheit, verduennung: v.verduennung, gaben, mengeProGabe: r1(menge / gaben), naehrstoffe: nae,
      begruendung: [bg(`vorschlag.hof.${v.code}`, 'info', begr, d.quelleRef, d.unsicher), bg(`vorschlag.ausnutzung.${v.code}`, 'info', t('vAusnutzung', { prozent: r0((nAusnutzung(d, nutzung) ?? 0) * 100), nutzung: t(nutzung === 'acker' ? 'nutzungAcker' : 'nutzungFutterbau') }), QUELLE.GRUD4_T7)],
    });
    abziehen(nae);
    weideBudget.p2o5 = Math.max(0, weideBudget.p2o5 - (nae.p2o5 ?? 0));
    weideBudget.k2o = Math.max(0, weideBudget.k2o - (nae.k2o ?? 0));
    if (gaben > 1) hinweise.push(bg(`hinweis.gaben_${v.code}`, 'info', t('hMaxGabe', { max: maxG, einheit: einheitText, gaben }), QUELLE.GRUD4_GABE));
    const k2oUeber = (nae.k2o ?? 0) - rest.k2o;
    if (futter && rest.k2o > 0 && k2oUeber > Math.max(30, rest.k2o * 0.15)) hinweise.push(bg(`hinweis.hof_k_${v.code}`, 'info', t('hHofKUeber', { menge: r0(k2oUeber) }), QUELLE.GRUD9));
  }
  if (futter && hofVorschlag.length) hinweise.push(bg('hinweis.hof_deckt_pkmg', 'info', t('hHofDecktPKMg'), QUELLE.GRUD9));

  // ---------- Vorschlag Handelsdünger
  const handel: ProduktVorschlag[] = [];
  const erlaubt = (d: Duenger) => (bio ? !!d.bio : true);
  const handelsListe = DUENGER.filter((d) => d.art.startsWith('mineral') && d.einheit === 'kg_ha');
  const waehlen = (codes: string[]) => codes.map((c) => handelsListe.find((d) => d.code === c)).find((d): d is Duenger => !!d && erlaubt(d));
  const handelEintragen = (d: Duenger, mengen: number[], grund: string) => {
    const menge = mengen.reduce((x, m) => x + m, 0);
    if (menge <= 0) return;
    const nae = naehrstoffeAusGehalten(d.gehalte, 'prozent', menge);
    handel.push({ code: d.code, name: mehrsprachig(d.name), menge, einheit: 'kg_ha', gaben: mengen.length, mengeProGabe: r1(menge / mengen.length), naehrstoffe: nae, begruendung: [bg(`vorschlag.handel.${d.code}`, 'info', grund, d.quelleRef, d.unsicher)] });
    abziehen(nae);
  };
  const handelEinzelmenge = (d: Duenger, n: number, schluessel: 'n' | 'p2o5' | 'k2o' | 'mg') => {
    const gehalt = (schluessel === 'n' ? d.gehalte.nVerfuegbar : d.gehalte[schluessel]) ?? 0;
    return gehalt > 0 ? Math.round((n * 100) / gehalt / 5) * 5 : 0;
  };
  // Stickstoff: je N-Gabe der Rest nach Hofdünger (Hofdünger und Mineraldünger können in derselben Gabe stehen)
  if (restV.n >= 10 && !nurMist && !keineDuengung) {
    if (bio) hinweise.push(bg('hinweis.bio_n', 'abzug', t('hBioKeinMineralN', { menge: r0(restV.n) }), QUELLE.BIO_KURZ));
    else {
      const d = waehlen(['ammonsalpeter']);
      if (d) {
        const maxN = MAX_N_GABE_KG[nutzung];
        const mengen: number[] = [];
        if (teilgaben.length) {
          teilgaben.forEach((g, i) => {
            const hofN = hofJeGabe.get(i)?.naehrstoffe.nVerfuegbar ?? 0;
            const offen = Math.min(maxN, g.nOffen - hofN);
            if (offen < 10) return;
            const m = handelEinzelmenge(d, offen, 'n');
            if (m <= 0) return;
            mengen.push(m);
            const gp: GabeProdukt = { code: d.code, menge: m, einheit: 'kg_ha', naehrstoffe: naehrstoffeAusGehalten(d.gehalte, 'prozent', m) };
            if (hofJeGabe.has(i)) g.ergaenzung = gp;
            else g.produkt = gp;
          });
        } else {
          const gaben = Math.ceil(restV.n / maxN);
          for (let k = 0; k < gaben; k++) mengen.push(handelEinzelmenge(d, restV.n / gaben, 'n'));
        }
        handelEintragen(d, mengen.filter((m) => m > 0), t('vHandelN'));
      }
    }
  }
  teilgaben.forEach((g, i) => {
    const hp = hofJeGabe.get(i);
    if (hp) {
      const verd = vorrat.find((x) => x.code === hp.code)?.verduennung;
      g.produkt = { ...hp, verduennung: verd };
    }
  });
  // P, K, Mg: Gaben begrenzt (Einzelgabe-Grenzen in grenzen.ts), Rest bleibt offen
  const pkmg = (d: Duenger, benoetigt: number, schluessel: 'p2o5' | 'k2o' | 'mg', maxGabe: number, grund: string) => {
    const gehalt = d.gehalte[schluessel] ?? 0;
    if (gehalt <= 0 || benoetigt <= 0) return;
    const jeGabe = Math.min(maxGabe, (MAX_PRODUKT_GABE_KG * gehalt) / 100);
    const gaben = Math.min(MAX_HANDEL_GABEN_PK, Math.max(1, Math.ceil(benoetigt / jeGabe - 0.001)));
    const vorschlag = Math.min(benoetigt, gaben * jeGabe);
    const menge = Math.round((vorschlag * 100) / gehalt / 5) * 5;
    if (menge <= 0) return;
    const proGabe = Math.round(menge / gaben / 5) * 5;
    handelEintragen(d, Array.from({ length: gaben }, () => proGabe), grund);
    if (benoetigt - vorschlag > Math.max(10, benoetigt * 0.05)) hinweise.push(bg(`hinweis.handel_begrenzt_${schluessel}`, 'info', t('hHandelBegrenzt', { nahr: nameNaehrstoff(schluessel), rest: r0(benoetigt - vorschlag), gaben }), QUELLE.GRUD9));
  };
  if (restV.p2o5 >= 15 && !nurMist && !keineDuengung) {
    const d = waehlen(['superphosphat', 'tripelsuperphosphat']);
    if (d) pkmg(d, restV.p2o5, 'p2o5', MAX_P2O5_GABE_KG, t('vHandelP'));
    else if (bio) hinweise.push(bg('hinweis.bio_p', 'info', t('hBioP', { menge: r0(restV.p2o5) }), QUELLE.BIO_KURZ));
  }
  if (restV.k2o >= 30 && !nurMist && !keineDuengung) {
    const chlorEmpfindlich = kultur.ffGruppe === 'kartoffel';
    const d = waehlen(chlorEmpfindlich || bio ? ['kaliumsulfat', 'patentkali'] : ['kaliumchlorid', 'kaliumsulfat']);
    if (d) pkmg(d, restV.k2o, 'k2o', MAX_K2O_GABE_KG[nutzung], chlorEmpfindlich ? t('vHandelKChlor') : t('vHandelK'));
  }
  if (restV.mg >= 10 && !nurMist && !keineDuengung) {
    const d = waehlen(['kieserit', 'patentkali']);
    if (d) pkmg(d, restV.mg, 'mg', MAX_MG_GABE_KG, t('vHandelMg'));
  }

  // ---------- Hinweise zu den N-Gaben
  if (futter && futter.intensitaet !== 'extensiv') hinweise.push(bg('hinweis.max_n_gabe', 'info', t('hMax50N'), QUELLE.GRUD9));
  if (!futter && teilgaben.length && e.nmin === undefined && ['getreide', 'mais', 'ruebe', 'kartoffel', 'raps'].includes(kultur.ffGruppe)) hinweise.push(bg('hinweis.nmin', 'info', t('hNmin'), QUELLE.GRUD8_T19));

  // ---------- Hinweise: Recht und Praxis
  hinweise.push(bg('recht.chemrrv_boden', 'info', t('rBodenzustand'), QUELLE.CHEMRRV));
  hinweise.push(bg('recht.gewaesser', 'info', t('rAbstand'), QUELLE.CHEMRRV));
  hinweise.push(bg('recht.vegetationsruhe', 'info', t('rVegetationsruhe'), QUELLE.CHEMRRV_MERKBLATT, true));
  if (hofVorschlag.some((h) => duengerHolen(h.code)?.art === 'hofduenger_fluessig')) hinweise.push(bg('recht.schleppschlauch', 'info', t('rSchleppschlauch'), QUELLE.KIP_DUENG));
  if (bio) {
    const ntot = nGesamtAusg + hofVorschlag.reduce((s, h) => s + (h.naehrstoffe.n ?? 0), 0);
    const p2o5 = ausg.p2o5 + hofVorschlag.reduce((s, h) => s + (h.naehrstoffe.p2o5 ?? 0), 0) + handel.reduce((s, h) => s + (h.naehrstoffe.p2o5 ?? 0), 0);
    const grenzeN = futter ? 225 : 180;
    const grenzeP = futter ? 80 : 60;
    if (ntot > grenzeN) hinweise.push(bg('bio.limit_n', 'abzug', t('hBioLimitN', { ntot: r0(ntot), grenze: grenzeN }), QUELLE.BIO_RL));
    if (p2o5 > grenzeP) hinweise.push(bg('bio.limit_p', 'abzug', t('hBioLimitP', { p2o5: r0(p2o5), grenze: grenzeP }), QUELLE.BIO_RL));
  }
  hinweise.push(bg('hinweis.suisse_bilanz', 'info', t('hSuisseBilanz'), QUELLE.KIP_DUENG));

  // jeder Hinweis nur einmal (gleiche Regel und gleicher Text)
  const einmalig = hinweise.filter((x, i) => hinweise.findIndex((y) => y.regel === x.regel && y.text === x.text) === i);
  return { kultur: kultur.code, jahr, nutzung, ertragDtHa: ertrag, norm: normB, bedarf, korrekturen, ausgebracht: ausg, ausgebrachtDetails: details, rest, ueberschuss, hofduenger: hofVorschlag, handelsduenger: handel, restNachVorschlag: restV, teilgaben, hinweise: einmalig, keineNorm: false, intensitaetAngenommen: !!futterAbl?.angenommen };
}

function nameNaehrstoff(n: NaehrstoffBedarf): string {
  return { n: t('nahrNVerfuegbar'), p2o5: 'P₂O₅', k2o: 'K₂O', mg: 'Mg' }[n];
}

// ------------------------------------------------------------------ Teilgaben

/** Feste spätere Gaben bei Getreide nach Nmin-Richtwerten (GRUD Modul 8 Tab. 19): die 1. Gabe ist der Rest. */
const GETREIDE_SPAETERE_GABEN: Record<string, number[]> = {
  winterweizen: [30, 40],
  futterweizen: [30, 40],
  sommerweizen: [30, 40],
  dinkel: [30, 40],
  wintergerste: [30, 40],
  triticale: [30, 40],
  sommergerste: [30, 30],
  roggen: [30, 30],
  hafer: [30, 30],
};

function verteilen(kultur: Kultur, nBedarf: number): number[] {
  const kal = KALENDER[kultur.code];
  if (!kal || nBedarf <= 0) return [];
  const fest = GETREIDE_SPAETERE_GABEN[kultur.code];
  if (fest) {
    const summeFest = fest.reduce((s, x) => s + x, 0);
    if (nBedarf >= summeFest) return [nBedarf - summeFest, ...fest].map((x) => r0(x));
    const f = nBedarf / summeFest;
    return [0, ...fest.map((x) => r0(x * f))];
  }
  const summe = kal.duengung.reduce((s, g) => s + g.gewicht, 0);
  return kal.duengung.map((g) => r0((nBedarf * g.gewicht) / summe));
}

function teilgabenAcker(kultur: Kultur, nBedarf: number, details: AusgebrachteMenge[], jahr: number, zone: Betrieb['hoehenzone']): TeilgabeVorschlag[] {
  const kal = KALENDER[kultur.code];
  if (!kal || nBedarf <= 0) return [];
  const mengen = verteilen(kultur, nBedarf);
  const gabenDef = kal.duengung;
  // verfügbaren N bereits ausgebrachter Dünger der Reihe nach auf die Gaben anrechnen
  let angerechnet = details.reduce((s, d) => s + d.nVerfuegbar, 0);
  return mengen.map((nGabe, i) => {
    const def = gabenDef[Math.min(i, gabenDef.length - 1)];
    const fe = fensterAlsDatum(def.fenster, jahr, zone);
    const gedeckt = Math.min(nGabe, angerechnet);
    angerechnet -= gedeckt;
    return { nr: i + 1, stadium: t(def.stadium as StadiumSchluessel), von: fe.von, bis: fe.bis, nKgHa: nGabe, nGedeckt: r0(gedeckt), nOffen: r0(nGabe - gedeckt) };
  });
}

/** Vegetationsbeginn im Grasland: 1. März im Tal, je 100 m Höhe etwa 3,5 Tage später (Faustregel wie im Kulturkalender, UNSICHER). */
export function vegetationsbeginn(jahr: number, hoehe: number): Datum {
  return plusTage(`${jahr}-03-01`, Math.round((Math.max(500, hoehe) - 500) * 0.035));
}

/** Spätester Termin für die letzte N-Gabe im Grasland: Ende August (Auswaschungsrisiko im Herbst, GRUD Modul 9 Kap. 6.1; Datum Praxisrichtwert, UNSICHER). */
export const LETZTE_N_GABE_GRASLAND = '08-31';

/**
 * Grasland: eine N-Gabe je Aufwuchs (Tab. 7: 30/25/15 kg N je Aufwuchs; Weide 20/15). Die erste Gabe fällt auf den Vegetationsbeginn, jede weitere
 * auf die Zeit nach der Nutzung (Schnitt bzw. Beweidung) davor, im Abstand von höchstens 6 Wochen und spätestens bis Ende August.
 * Die Zahl der Gaben ist die erfasste Zahl Nutzungen pro Jahr, sonst der gerundete Quotient aus Bedarf und Gabe je Aufwuchs. Der Bedarf wird
 * gleichmässig verteilt (nie mehr als 50 kg N je Gabe, nicht weniger als 10 kg).
 */
function teilgabenFutter(nBedarf: number, nutzung: FutterbauNutzung, details: AusgebrachteMenge[], jahr: number, hoehe: number): TeilgabeVorschlag[] {
  const proGabe = nutzung.weide ? WEIDE_NORMEN[nutzung.intensitaet].nGabe : GRASLAND_NORMEN[nutzung.intensitaet].nGabe;
  if (nBedarf <= 0 || proGabe <= 0) return [];
  let anz = nutzung.nutzungen ?? Math.max(1, Math.round(nBedarf / proGabe));
  anz = Math.min(anz, Math.max(1, Math.floor(nBedarf / 10)));
  anz = Math.max(anz, Math.ceil(nBedarf / MAX_N_GABE_KG.futterbau));
  const n = nBedarf / anz;
  const start = vegetationsbeginn(jahr, hoehe);
  const ende = `${jahr}-${LETZTE_N_GABE_GRASLAND}`;
  const schritt = anz > 1 ? Math.min(42, Math.max(1, Math.floor((tageZwischen(start, ende) - 14) / (anz - 1)))) : 0;
  const stKey = nutzung.weide ? 'stNachBeweidung' : nutzung.maehweide ? 'stNachNutzung' : 'stNachSchnitt';
  let angerechnet = details.reduce((s, d) => s + d.nVerfuegbar, 0);
  const res: TeilgabeVorschlag[] = [];
  for (let i = 0; i < anz; i++) {
    const gedeckt = Math.min(n, angerechnet);
    angerechnet -= gedeckt;
    const von = plusTage(start, i * schritt);
    res.push({ nr: i + 1, stadium: i === 0 ? t('stVegetationsbeginn') : t(stKey, { nr: i }), von, bis: plusTage(von, 14), nKgHa: r0(n), nGedeckt: r0(gedeckt), nOffen: r0(n - gedeckt) });
  }
  return res;
}

export { bioDuenger };
export type { Norm as DuengungsNorm };
