// Reine Logik rund um Anbau (Fruchtfolge): Erntejahr, Zeitleiste, Zuordnung von Massnahmen.
import type { Anbau, AnbauArt, Datum, Massnahme, Neu } from '../../../kern/typen';
import { jahrVon } from '../../../kern/datum';

export const monatVon = (d: Datum): number => Number(d.slice(5, 7));

/** Herbstsaat = Saat im August oder später mit einer Winterkultur. */
export function istHerbstsaat(datum: Datum, winter: boolean): boolean {
  return winter && monatVon(datum) >= 8;
}

/** Erntejahr einer Saat: Herbstsaat von Winterkulturen wird im Folgejahr geerntet. */
export function erntejahrFuerSaat(datum: Datum, winter: boolean): number {
  return jahrVon(datum) + (istHerbstsaat(datum, winter) ? 1 : 0);
}

/** Jahre der Zeitleiste: die letzten 6 Erntejahre (inkl. laufendes) und das nächste Jahr, aufsteigend. */
export function zeitleisteJahre(aktuellesJahr: number, zurueck = 5, voraus = 1): number[] {
  const l: number[] = [];
  for (let j = aktuellesJahr - zurueck; j <= aktuellesJahr + voraus; j++) l.push(j);
  return l;
}

/**
 * Erntejahr, dessen Kultur in Listen als «aktuelle» Kultur gezeigt wird: im Herbst/Winter (ab August) schon das
 * Folgejahr, wenn dort eine Winterkultur bereits gesät ist – sonst steht die abgeerntete Kultur des laufenden Jahres da.
 */
export function anzeigeJahr(anbauDesFelds: readonly Anbau[], datum: Datum, istWinter: (kultur: string) => boolean): number {
  const jahr = jahrVon(datum);
  if (monatVon(datum) >= 8) {
    const gesaet = anbauDesFelds.some((a) => a.jahr === jahr + 1 && a.art === 'haupt' && istWinter(a.kultur) && !!a.saat && a.saat <= datum);
    if (gesaet) return jahr + 1;
  }
  return jahr;
}

const ART_REIHE: Record<AnbauArt, number> = { haupt: 0, zwischenfutter: 1, gruenduengung: 2 };

/** Anbau-Einträge eines Jahres: Hauptkultur zuerst. */
export function anbauImJahr(anbau: readonly Anbau[], jahr: number): Anbau[] {
  return anbau.filter((a) => a.jahr === jahr).sort((a, b) => ART_REIHE[a.art] - ART_REIHE[b.art] || (a.saat ?? '').localeCompare(b.saat ?? ''));
}

/** Art zu einem Kulturcode: Gründüngung und Zwischenfutter sind eigene Arten. */
export function artFuerKultur(code: string): AnbauArt {
  if (code === 'gruenduengung') return 'gruenduengung';
  if (code === 'zwischenfutter') return 'zwischenfutter';
  return 'haupt';
}

export type SaatPlan =
  | { aktion: 'neu'; anbau: Neu<Anbau> }
  | { aktion: 'aendern'; id: string; teil: Partial<Anbau> };

/**
 * Entscheidet, wie eine Saat in den Anbau übernommen wird.
 * - gleiche Kultur im Erntejahr (gleiche Art): Eintrag aktualisieren
 * - andere Kultur, aber der Eintrag ist noch leer (ohne Saat, Ernte, Ertrag): ersetzen
 * - sonst: zusätzlichen Eintrag anlegen
 */
export function planSaat(
  anbauDesFelds: readonly Anbau[],
  p: { feldId: string; datum: Datum; kultur: string; winter: boolean; sorte?: string },
): SaatPlan {
  const jahr = erntejahrFuerSaat(p.datum, p.winter);
  const art = artFuerKultur(p.kultur);
  const gleiche = anbauDesFelds.filter((a) => a.jahr === jahr && a.art === art);
  const passend = gleiche.find((a) => a.kultur === p.kultur);
  if (passend) {
    return { aktion: 'aendern', id: passend.id, teil: { saat: p.datum, ...(p.sorte ? { sorte: p.sorte } : {}) } };
  }
  const leer = gleiche.find((a) => !a.saat && !a.ernte && a.ertragDtHa === undefined);
  if (leer) {
    return { aktion: 'aendern', id: leer.id, teil: { kultur: p.kultur, saat: p.datum, ...(p.sorte ? { sorte: p.sorte } : {}) } };
  }
  return { aktion: 'neu', anbau: { feldId: p.feldId, jahr, kultur: p.kultur, art, saat: p.datum, ...(p.sorte ? { sorte: p.sorte } : {}) } };
}

/**
 * Anbau, zu dem eine Massnahme am `datum` gehört (Hauptkultur).
 * Ab August zählt die Winterkultur des Folgejahres, sobald sie gesät ist.
 */
export function anbauFuerMassnahme(datum: Datum, anbauDesFelds: readonly Anbau[], istWinter: (kultur: string) => boolean): Anbau | undefined {
  const jahr = jahrVon(datum);
  const haupt = (j: number) => anbauDesFelds.find((a) => a.jahr === j && a.art === 'haupt');
  const jetzt = haupt(jahr);
  if (monatVon(datum) >= 8) {
    const naechstes = haupt(jahr + 1);
    if (naechstes && istWinter(naechstes.kultur) && naechstes.saat && naechstes.saat <= datum) return naechstes;
    return jetzt ?? (naechstes && istWinter(naechstes.kultur) && !naechstes.saat ? naechstes : undefined);
  }
  return jetzt;
}

/** Summe der erfassten Erträge (dt/ha) aus Ernte- und Schnitt-Massnahmen eines Anbaus; undefined, wenn keine. */
export function ertragFuerAnbau(massnahmen: readonly Massnahme[], anbauId: string): number | undefined {
  let summe = 0;
  let gefunden = false;
  for (const m of massnahmen) {
    if (m.geloescht || m.anbauId !== anbauId) continue;
    if (m.typ !== 'ernte' && m.typ !== 'schnitt') continue;
    const e = (m.details as { ertragDtHa?: number }).ertragDtHa;
    if (typeof e === 'number' && e > 0) {
      summe += e;
      gefunden = true;
    }
  }
  return gefunden ? Math.round(summe * 10) / 10 : undefined;
}

/** Nächste Schnittnummer: höchste Schnittnummer der Felder im Jahr + 1 (mindestens 1, höchstens 8). */
export function naechsteSchnittnummer(massnahmen: readonly Massnahme[], feldIds: readonly string[], jahr: number): number {
  let max = 0;
  for (const m of massnahmen) {
    if (m.geloescht || m.typ !== 'schnitt' || !feldIds.includes(m.feldId) || jahrVon(m.datum) !== jahr) continue;
    max = Math.max(max, (m.details as { schnitt?: number }).schnitt ?? 0);
  }
  return Math.min(8, max + 1);
}
