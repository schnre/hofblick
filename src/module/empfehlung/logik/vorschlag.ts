// Auswahl und Reihenfolge der Begründungen für die Anzeige. Reine Funktionen.
import type { Anbau } from '../../../kern/typen';
import type { BegruendungAgro, Eignung, KulturVorschlag } from '../../agronomie';

const WIRKUNG_REIHE: Record<Eignung, BegruendungAgro['wirkung'][]> = {
  gut: ['plus', 'abzug', 'ausschluss', 'info'],
  moeglich: ['abzug', 'plus', 'ausschluss', 'info'],
  nicht_erlaubt: ['ausschluss', 'abzug', 'plus', 'info'],
};

/** Die wichtigsten Begründungen zuerst: bei «gut» die Vorteile, bei «möglich» die Nachteile, bei «nicht erlaubt» die Ausschlüsse. */
export function begruendungenSortiert(v: KulturVorschlag): BegruendungAgro[] {
  const reihe = WIRKUNG_REIHE[v.eignung];
  return [...v.begruendungen].sort((a, b) => reihe.indexOf(a.wirkung) - reihe.indexOf(b.wirkung));
}

/** Für die Karten: nur Vor- und Nachteile; blosse Hinweise nur, wenn es nichts anderes gibt. */
export function wichtigsteBegruendungen(v: KulturVorschlag, n = 2): BegruendungAgro[] {
  const alle = begruendungenSortiert(v);
  const wichtig = alle.filter((b) => b.wirkung !== 'info');
  return (wichtig.length ? wichtig : alle).slice(0, n);
}

const RANG: Record<Eignung, number> = { gut: 0, moeglich: 1, nicht_erlaubt: 2 };

/** Kulturen mit gleicher Gruppe (und bei Getreide gleicher Art) sind für den Bauern fast dasselbe, z. B. Winterweizen und Dinkel. */
const aehnlichkeit = (v: KulturVorschlag): string => v.kultur.ffGruppe === 'uebrige' ? v.kultur.code : `${v.kultur.ffGruppe}/${v.kultur.getreideArt ?? ''}`;

/**
 * Die besten Vorschläge (nur «gut» und «möglich»). Bei gleicher Punktzahl kommt zuerst, was auf dem Betrieb schon angebaut wird
 * (`haeufigkeit`: Kulturcode → Anzahl Anbauten). Zuerst gibt es möglichst verschiedene Kulturen, dann wird aufgefüllt.
 */
export function besteVorschlaege(liste: readonly KulturVorschlag[], n = 3, haeufigkeit: ReadonlyMap<string, number> = new Map()): KulturVorschlag[] {
  const sortiert = liste
    .filter((v) => v.eignung !== 'nicht_erlaubt')
    .sort((a, b) => RANG[a.eignung] - RANG[b.eignung] || b.punkte - a.punkte || (haeufigkeit.get(b.kultur.code) ?? 0) - (haeufigkeit.get(a.kultur.code) ?? 0));
  const gewaehlt: KulturVorschlag[] = [];
  const gesehen = new Set<string>();
  for (const v of sortiert) {
    if (gewaehlt.length >= n) break;
    if (gesehen.has(aehnlichkeit(v))) continue;
    gesehen.add(aehnlichkeit(v));
    gewaehlt.push(v);
  }
  for (const v of sortiert) {
    if (gewaehlt.length >= n) break;
    if (!gewaehlt.includes(v)) gewaehlt.push(v);
  }
  return gewaehlt;
}

/** Wie oft jede Kultur auf dem Betrieb angebaut wurde. */
export function kulturHaeufigkeit(anbau: readonly Anbau[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const a of anbau) if (!a.geloescht && a.art === 'haupt') m.set(a.kultur, (m.get(a.kultur) ?? 0) + 1);
  return m;
}

/** Anbau des Felds vor dem Zieljahr (für die Bewertung der Folge). */
export const historieVorJahr = (anbau: readonly Anbau[], feldId: string, jahr: number): Anbau[] =>
  anbau.filter((a) => !a.geloescht && a.feldId === feldId && a.jahr < jahr);
