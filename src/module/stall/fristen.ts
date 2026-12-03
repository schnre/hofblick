// Herdenlogik: reine Funktionen ohne Speicher- oder DOM-Zugriff.
//
// Alle Richtwerte stehen als benannte Konstanten in den Tabellen FRISTEN und TRAGZEIT_TAGE, damit
// sie leicht angepasst werden können. Es sind Richtwerte aus der Praxis, keine Vorschriften – ausser
// den Wartefristen (Absetzfristen), die der Tierarzt bzw. die Packungsbeilage vorgibt.
//
// Quellen (Stand Dezember 2026, per Web-Recherche geprüft)
// * Brunstzyklus 21 Tage; Zielwert Zwischenkalbezeit ca. 400 Tage (Holstein 390–450, Fleckvieh 370–420);
//   Güstzeit höchstens 130 Tage: Swissmilk, «Fruchtbarkeit», Milchpraxis 2/2023
//   (https://api.swissmilk.ch/wp-content/uploads/2019/05/tierhaltung-fruchtbarkeit-artikel-milchpraxis-2-2023-de.pdf)
// * Freiwillige Wartezeit (FWZ): betriebsindividuell, Faustregel «Milchleistung × 2» (Tage), Handlungsbedarf, wenn
//   Frischmelker nach 8–10 Wochen nicht besamt sind (topagrar.com, «Möglichst schnell wieder besamen»);
//   Betriebe in Studien (Wisconsin) besamen ab Tag 76. Als Standard hier 50 Tage (Praxiswert Schweiz), einstellbar.
// * Trächtigkeitsuntersuchung: Ultraschall ab ca. Tag 28–32 nach Besamung (TU-plus Tag 32, topagrar.com «Der Zyklus guter
//   Fruchtbarkeit»; Resynchronisation ab Tag 32, Swissmilk Milchpraxis 2/2023). Standard hier 35 Tage.
// * Trockenstellen 6–8 Wochen (42–56 Tage) vor der Abkalbung: gängige Beratungsempfehlung (AGRIDEA/LfL Bayern;
//   Merkblatt Trockenstehzeit). Standard hier 56 Tage; zu lange Trockenstehzeiten sind mit mehr Problemen nach der
//   Abkalbung verbunden (Swissmilk Milchpraxis 2/2023).
// * Tragzeit: Schweizer Durchschnitt ca. 287 Tage, je nach Rasse unterschiedlich (Universität Zürich 2008, über
//   3,5 Mio. Datensätze; Jersey ca. 282); Embryotransfer-Kälber nach Rasse: Holstein 271, Red Holstein 272,
//   Braunvieh 281 Tage ab Transfer, d. h. rund 278/279, 279/280 bzw. 288/289 ab Besamung (Swissgenetics, Toro 5/2024,
//   https://die-fruchtbare-kuh.ch/…/Toro_05-24_Beratung_D.pdf). Die Werte der Tabelle sind gerundete Richtwerte und
//   sollten mit dem Zuchtverband abgeglichen werden.
// * Wartefristen und Behandlungsjournal: siehe tierereignis.ts (Tierarzneimittelverordnung TAMV).

import { alsDate, plusTage, tageZwischen } from '../../kern/datum';
import type { Datum, Tier, TierGruppe, Tierereignis } from '../../kern/typen';

export const FRISTEN = {
  /** Länge des Brunstzyklus in Tagen. */
  brunstzyklusTage: 21,
  /** Toleranz um die erwartete Brunst (± Tage), z. B. für «Heute». */
  brunstToleranzTage: 3,
  /** Wie viele Zyklen eine erwartete Brunst ab der letzten Beobachtung hochgerechnet wird. */
  brunstMaxZyklen: 3,
  /** Freiwillige Wartezeit: frühestens so viele Tage nach der Abkalbung wieder besamen. */
  freiwilligeWartezeitTage: 50,
  /** Trächtigkeitsuntersuchung frühestens so viele Tage nach der Besamung. */
  traechtigkeitsuntersuchungTage: 35,
  /** Trockenstellen so viele Tage vor der erwarteten Abkalbung (8 Wochen). */
  trockenstellenVorAbkalbungTage: 56,
  /** Zielwert Zwischenkalbezeit in Tagen. */
  zielZwischenkalbezeitTage: 400,
  /**
   * Güstzeit (Abkalbung bis zur erfolgreichen Besamung) höchstens so viele Tage; länger gilt als «lange Güstzeit» und
   * löst einen Hinweis aus. Quelle: Swissmilk, «Fruchtbarkeit», Milchpraxis 2/2023 (siehe Kopfkommentar, Güstzeit höchstens 130 Tage).
   */
  guestzeitMaxTage: 130,
  /** Abkalbung in «Heute» anzeigen, wenn sie in so vielen Tagen erwartet wird. */
  abkalbungVorwarnTage: 14,
  /** Trockenstellen in «Heute» so viele Tage vorher anzeigen. */
  trockenstellenVorwarnTage: 3,
  /** Ältere Tiere bis zu dieser Anzahl Monate gelten als Kalb. */
  kalbBisMonate: 6,
  /** Weibliche Tiere bis zu diesem Alter (Monate) gelten als Rind (Jungvieh). */
  rindBisMonate: 24,
} as const;

/** Tragzeit in Tagen ab Besamung, Schlüssel = Rassencode (siehe rasseCode). */
export const TRAGZEIT_TAGE: Record<string, number> = {
  BS: 290, // Braunvieh
  OB: 290, // Original Braunvieh
  HO: 279, // Holstein
  RH: 280, // Red Holstein
  SI: 287, // Simmental / Fleckvieh
  JE: 282, // Jersey
};
/** Wenn die Rasse unbekannt ist: Schweizer Durchschnitt. */
export const TRAGZEIT_STANDARD = 287;

const RASSEN_NAMEN: [string, string][] = [
  ['original braunvieh', 'OB'],
  ['red holstein', 'RH'],
  ['holstein', 'HO'],
  ['braunvieh', 'BS'],
  ['brown swiss', 'BS'],
  ['simmental', 'SI'],
  ['fleckvieh', 'SI'],
  ['jersey', 'JE'],
];
const RASSEN_KUERZEL: Record<string, string> = { SF: 'SI', SM: 'SI', FV: 'SI', BV: 'BS', HF: 'HO', SH: 'HO', RHF: 'RH', JER: 'JE' };

/** Rassencode aus Kürzel oder Name, z. B. «Original Braunvieh» → 'OB'. */
export function rasseCode(rasse?: string): string | undefined {
  const r = (rasse ?? '').trim();
  if (!r) return undefined;
  const gross = r.toUpperCase();
  if (TRAGZEIT_TAGE[gross]) return gross;
  if (RASSEN_KUERZEL[gross]) return RASSEN_KUERZEL[gross];
  const klein = r.toLowerCase();
  for (const [name, code] of RASSEN_NAMEN) if (klein.includes(name)) return code;
  return undefined;
}

export function tragzeitTage(rasse?: string): number {
  const c = rasseCode(rasse);
  return (c && TRAGZEIT_TAGE[c]) || TRAGZEIT_STANDARD;
}

// ---------------------------------------------------------------- Alter und Gruppe

/** Ganze Monate zwischen Geburt und `heute`. */
export function alterInMonaten(geburt: Datum, heute: Datum): number {
  const g = alsDate(geburt);
  const h = alsDate(heute);
  let m = (h.getFullYear() - g.getFullYear()) * 12 + (h.getMonth() - g.getMonth());
  if (h.getDate() < g.getDate()) m--;
  return Math.max(0, m);
}

/** Schlägt eine Gruppe aus Geschlecht und Alter vor (für Importe und neue Tiere). */
export function gruppeVorschlagen(geschlecht: Tier['geschlecht'], geburt: Datum | undefined, heute: Datum): TierGruppe {
  const monate = geburt ? alterInMonaten(geburt, heute) : undefined;
  if (monate !== undefined && monate < FRISTEN.kalbBisMonate) return 'kalb';
  if (geschlecht === 'mk') return 'mast';
  if (geschlecht === 'm') return 'stier';
  if (monate !== undefined && monate < FRISTEN.rindBisMonate) return 'rind';
  return 'laktierend';
}

// ---------------------------------------------------------------- Status

export type Fortpflanzung = 'keine' | 'offen' | 'besamt' | 'traechtig';

export interface TierStatus {
  letzteAbkalbung?: Datum;
  tageSeitAbkalbung?: number;
  letzteBrunst?: Datum;
  letzteBesamung?: Datum;
  tageSeitBesamung?: number;
  /** Anzahl Besamungen seit der letzten Abkalbung. */
  besamungenSeitAbkalbung: number;
  /**
   * keine = männlich/Kalb/Mast; offen = nicht trächtig (auch umgebrunstet oder negativ untersucht);
   * besamt = besamt, noch nicht bestätigt; traechtig = positiv untersucht.
   */
  fortpflanzung: Fortpflanzung;
  tageTraechtig?: number;
  erwarteteAbkalbung?: Datum;
  /** Nächste erwartete Brunst (nur bei offenen und besamten, unbestätigten Tieren). */
  erwarteteBrunst?: Datum;
  /** Frühester Besamungstermin (Abkalbung + freiwillige Wartezeit), solange nicht besamt. */
  fruehestensBesamung?: Datum;
  traechtigkeitsuntersuchungFaellig?: Datum;
  trockenstellenFaellig?: Datum;
  trockenGestellt: boolean;
  /** Letzte laufende oder abgelaufene Wartefrist (bis und mit). */
  wartefristMilchBis?: Datum;
  wartefristFleischBis?: Datum;
  milchGesperrt: boolean;
  fleischGesperrt: boolean;
  /** Tage zwischen den letzten beiden Abkalbungen. */
  zwischenkalbezeit?: number;
  /**
   * Gesetzt, wenn die Güstzeit über `FRISTEN.guestzeitMaxTage` liegt: Tage von der Abkalbung bis heute (nicht trächtig)
   * bzw. bis zur letzten, noch unbestätigten Besamung.
   */
  langeGuestzeitTage?: number;
}

function sortiert(liste: Tierereignis[]): Tierereignis[] {
  return [...liste].sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : a.erstellt - b.erstellt));
}

function letztes<T>(liste: T[]): T | undefined {
  return liste[liste.length - 1];
}

/** Wartefrist «bis und mit»: letzte Behandlung + Tage. Konservativ, der Behandlungstag selbst zählt mit. */
export function wartefristBis(behandlungsdatum: Datum, tage: number): Datum {
  return plusTage(behandlungsdatum, tage);
}

/** Umkehrung: Tage zwischen Behandlung und «bis und mit». */
export function wartefristTage(behandlungsdatum: Datum, bis: Datum): number {
  return tageZwischen(behandlungsdatum, bis);
}

/** Nächste Wiederholung eines Zyklus ab `basis`, die nicht vor `heute − toleranz` liegt (höchstens `maxZyklen` Zyklen). */
function zyklusHochrechnen(basis: Datum, heute: Datum): Datum | undefined {
  let d = plusTage(basis, FRISTEN.brunstzyklusTage);
  for (let i = 1; i <= FRISTEN.brunstMaxZyklen; i++) {
    if (tageZwischen(d, heute) <= FRISTEN.brunstToleranzTage) return d;
    d = plusTage(d, FRISTEN.brunstzyklusTage);
  }
  return undefined;
}

/** Berechnet den Status eines Tiers aus seinen Ereignissen (`ereignisse` darf auch andere Tiere enthalten). */
export function tierStatus(tier: Tier, ereignisse: Tierereignis[], heute: Datum): TierStatus {
  const ev = sortiert(ereignisse.filter((e) => e.tierId === tier.id));
  const weiblichAdult = tier.geschlecht === 'w' && tier.gruppe !== 'kalb';
  const st: TierStatus = {
    besamungenSeitAbkalbung: 0,
    fortpflanzung: weiblichAdult ? 'offen' : 'keine',
    trockenGestellt: false,
    milchGesperrt: false,
    fleischGesperrt: false,
  };

  // Behandlungen und Wartefristen gelten für jedes Tier.
  for (const e of ev) {
    const b = e.behandlung;
    if (!b) continue;
    if (b.wartefristMilchBis && (!st.wartefristMilchBis || b.wartefristMilchBis > st.wartefristMilchBis)) st.wartefristMilchBis = b.wartefristMilchBis;
    if (b.wartefristFleischBis && (!st.wartefristFleischBis || b.wartefristFleischBis > st.wartefristFleischBis)) st.wartefristFleischBis = b.wartefristFleischBis;
  }
  st.milchGesperrt = !!st.wartefristMilchBis && st.wartefristMilchBis >= heute;
  st.fleischGesperrt = !!st.wartefristFleischBis && st.wartefristFleischBis >= heute;

  const abkalbungen = ev.filter((e) => e.typ === 'abkalbung');
  const letzteAbk = letztes(abkalbungen);
  if (letzteAbk) {
    st.letzteAbkalbung = letzteAbk.datum;
    st.tageSeitAbkalbung = Math.max(0, tageZwischen(letzteAbk.datum, heute));
    if (abkalbungen.length >= 2) st.zwischenkalbezeit = tageZwischen(abkalbungen[abkalbungen.length - 2].datum, letzteAbk.datum);
  }
  const brunsten = ev.filter((e) => e.typ === 'brunst');
  st.letzteBrunst = letztes(brunsten)?.datum;

  if (st.fortpflanzung === 'keine') return st;

  const seitAbk = (e: Tierereignis) => !letzteAbk || e.datum > letzteAbk.datum;
  const besamungen = ev.filter((e) => e.typ === 'besamung' && seitAbk(e));
  st.besamungenSeitAbkalbung = besamungen.length;
  const letzteBes = letztes(besamungen);
  const tragzeit = tragzeitTage(tier.rasse);

  if (letzteBes) {
    st.letzteBesamung = letzteBes.datum;
    st.tageSeitBesamung = Math.max(0, tageZwischen(letzteBes.datum, heute));
    const danach = ev.filter((e) => e.datum > letzteBes.datum);
    const brunstDanach = letztes(danach.filter((e) => e.typ === 'brunst'));
    const tuDanach = letztes(danach.filter((e) => e.typ === 'traechtigkeit' && e.traechtigkeit));
    const umgebrunstet = !!brunstDanach && (!tuDanach || tuDanach.datum < brunstDanach.datum);
    const ergebnis = tuDanach?.traechtigkeit?.ergebnis;
    if (umgebrunstet || ergebnis === 'negativ') st.fortpflanzung = 'offen';
    else if (ergebnis === 'positiv') st.fortpflanzung = 'traechtig';
    else st.fortpflanzung = 'besamt';
  }

  if (st.fortpflanzung === 'besamt' || st.fortpflanzung === 'traechtig') {
    const bes = st.letzteBesamung!;
    st.erwarteteAbkalbung = plusTage(bes, tragzeit);
    st.tageTraechtig = st.tageSeitBesamung;
    const trockenEv = letztes(ev.filter((e) => e.typ === 'trockenstellen' && e.datum >= bes));
    st.trockenGestellt = !!trockenEv || tier.gruppe === 'galt';
    if (!st.trockenGestellt && tier.gruppe === 'laktierend') {
      st.trockenstellenFaellig = plusTage(st.erwarteteAbkalbung, -FRISTEN.trockenstellenVorAbkalbungTage);
    }
    if (st.fortpflanzung === 'besamt') {
      st.traechtigkeitsuntersuchungFaellig = plusTage(bes, FRISTEN.traechtigkeitsuntersuchungTage);
      st.erwarteteBrunst = zyklusHochrechnen(bes, heute);
    }
  } else {
    // offen: nach letzter Brunst oder letzter Besamung rechnen, sonst frühester Besamungstermin
    const basis = [st.letzteBesamung, st.letzteBrunst].filter((d): d is Datum => !!d && (!letzteAbk || d > letzteAbk.datum)).sort().pop();
    if (basis) st.erwarteteBrunst = zyklusHochrechnen(basis, heute);
    if (letzteAbk && !letzteBes) st.fruehestensBesamung = plusTage(letzteAbk.datum, FRISTEN.freiwilligeWartezeitTage);
  }
  // Lange Güstzeit: nicht trächtig und mehr als 130 Tage seit der Abkalbung (bei unbestätigter Besamung zählt deren Tag).
  if (letzteAbk && st.fortpflanzung !== 'traechtig') {
    const tage = st.fortpflanzung === 'besamt' && st.letzteBesamung ? tageZwischen(letzteAbk.datum, st.letzteBesamung) : st.tageSeitAbkalbung ?? 0;
    if (tage > FRISTEN.guestzeitMaxTage) st.langeGuestzeitTage = tage;
  }
  return st;
}

/** Aktive Wartefrist (Milch oder Fleisch) am Tag `heute`? */
export function wartefristAktiv(bis: Datum | undefined, heute: Datum): boolean {
  return !!bis && bis >= heute;
}
