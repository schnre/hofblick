// Logik für die «Heute»-Quelle: Wartefristen, Felder ohne Kultur, Bodenproben.
//
// Bodenproben: Der ÖLN verlangt Bodenanalysen (Pflicht: pH, P, K, Bodenart, Humus; Mg empfohlen) von einem
// anerkannten Labor mindestens alle 10 Jahre pro Parzelle; ausgenommen sind Flächen ohne Düngung,
// Dauerweiden und wenig intensiv genutzte Wiesen (Biodiversitätsförderflächen).
// Quelle: Kanton Freiburg, Grangeneuve, «Bodenanalysen – mehr als nur eine Auflage»
// (https://www.fr.ch/de/grangeneuve/landwirtschaft/natuerliche-ressourcen/duengung/bodenanalysen-mehr-als-nur-eine-auflage),
// gestützt auf die Direktzahlungsverordnung (DZV, SR 910.13), Anhang 1 (ÖLN, ausgewogene Düngung).
// Pflichtparameter nach Liebegg (DZV): P, K, pH, Bodenart, Humus; Mg ist nur empfohlen (docs/PRUEFUNG.md, Z10). Eine
// Einschränkung «nur Parzellen über 1 ha» ist nicht belegt und wird deshalb nicht angewendet.
// Die Rechtsgrundlage wurde nicht im Wortlaut geprüft – bitte vom Agronomie-Modul bestätigen lassen.
import { plusTage, tageZwischen } from '../../../kern/datum';
import type { Anbau, Bodenprobe, Datum, Feld, Massnahme, PflanzenschutzDetails } from '../../../kern/typen';

export const BODENPROBE_TURNUS_JAHRE = 10;
/** Hinweis schon ein Jahr vor Ablauf. */
export const BODENPROBE_VORWARNUNG_JAHRE = 9;
export const WARTEFRIST_VORSCHAU_TAGE = 14;

/** Felder, die eine Bodenprobe brauchen: aktive Acker-, Dauergrünland- und Spezialkulturflächen. */
export function bodenprobePflichtig(f: Feld): boolean {
  return f.aktiv && (f.typ === 'acker' || f.typ === 'dauergruen' || f.typ === 'spezial');
}

export type BodenprobeStatus = 'fehlt' | 'abgelaufen' | 'bald' | 'ok';

export function bodenprobeStatus(proben: readonly Pick<Bodenprobe, 'datum'>[], heute: Datum): { status: BodenprobeStatus; letzte?: Datum; jahreAlt?: number } {
  const letzte = [...proben].map((p) => p.datum).sort().pop();
  if (!letzte) return { status: 'fehlt' };
  const jahreAlt = (tageZwischen(letzte, heute) / 365.25);
  const status: BodenprobeStatus = jahreAlt >= BODENPROBE_TURNUS_JAHRE ? 'abgelaufen' : jahreAlt >= BODENPROBE_VORWARNUNG_JAHRE ? 'bald' : 'ok';
  return { status, letzte, jahreAlt };
}

/** Felder, die laufende Bodenprobenpflicht verletzen oder bald verletzen. */
export function bodenprobenAuswertung(felder: readonly Feld[], proben: readonly Bodenprobe[], heute: Datum): { fehlt: Feld[]; abgelaufen: Feld[]; bald: Feld[] } {
  const r = { fehlt: [] as Feld[], abgelaufen: [] as Feld[], bald: [] as Feld[] };
  for (const f of felder.filter(bodenprobePflichtig)) {
    const s = bodenprobeStatus(proben.filter((p) => p.feldId === f.id), heute).status;
    if (s === 'fehlt') r.fehlt.push(f);
    else if (s === 'abgelaufen') r.abgelaufen.push(f);
    else if (s === 'bald') r.bald.push(f);
  }
  return r;
}

/** Aktive Felder ohne Anbau-Eintrag im Jahr. */
export function felderOhneKultur(felder: readonly Feld[], anbau: readonly Anbau[], jahr: number): Feld[] {
  const mit = new Set(anbau.filter((a) => a.jahr === jahr).map((a) => a.feldId));
  return felder.filter((f) => f.aktiv && !mit.has(f.id));
}

export interface Wartefrist {
  mittel: string;
  ende: Datum;
  feldIds: string[];
}

/**
 * Wartefristen von Pflanzenschutz-Massnahmen, die zwischen heute und heute + `tage` enden.
 * Gleiche Mittel mit gleichem Ende (z. B. mehrere Felder) werden zusammengefasst.
 */
export function laufendeWartefristen(massnahmen: readonly Massnahme[], heute: Datum, tage = WARTEFRIST_VORSCHAU_TAGE): Wartefrist[] {
  const bis = plusTage(heute, tage);
  const karte = new Map<string, Wartefrist>();
  for (const m of massnahmen) {
    if (m.geloescht || m.typ !== 'pflanzenschutz') continue;
    const d = m.details as PflanzenschutzDetails;
    if (!d.wartefristTage || d.wartefristTage <= 0) continue;
    const ende = plusTage(m.datum, d.wartefristTage);
    if (ende < heute || ende > bis) continue;
    const key = `${d.mittel}|${ende}`;
    const w = karte.get(key) ?? { mittel: d.mittel, ende, feldIds: [] };
    if (!w.feldIds.includes(m.feldId)) w.feldIds.push(m.feldId);
    karte.set(key, w);
  }
  return [...karte.values()].sort((a, b) => a.ende.localeCompare(b.ende));
}

