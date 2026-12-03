// Reine Hilfslogik: Zieljahre und Auswahl des Anbaus (ohne Speicher und DOM).
import { jahrVon } from '../../../kern/datum';
import type { Anbau, Datum } from '../../../kern/typen';
import { kulturHolen } from '../../agronomie';

/** Ab August plant man schon fürs nächste Erntejahr (Winterkulturen werden im Herbst gesät). */
export function istHerbst(tag: Datum): boolean {
  return Number(tag.slice(5, 7)) >= 8;
}

export const laufendesJahr = (tag: Datum): number => jahrVon(tag);
export const naechstesJahr = (tag: Datum): number => jahrVon(tag) + 1;

/** Frühestes Erntejahr, für das noch geplant wird: laufendes Jahr, ab Herbst das nächste. */
export function minZieljahr(tag: Datum): number {
  return istHerbst(tag) ? jahrVon(tag) + 1 : jahrVon(tag);
}

const hauptAnbau = (anbau: readonly Anbau[], feldId?: string) =>
  anbau.filter((a) => !a.geloescht && a.art === 'haupt' && (!feldId || a.feldId === feldId));

/** Ist der Eintrag nur ein Plan (noch keine Saat, Ernte oder Ertrag erfasst)? */
export const istNurPlan = (a: Anbau): boolean => !a.saat && !a.ernte && a.ertragDtHa === undefined;

/**
 * Erntejahr, für das «Was als Nächstes?» gilt: das Jahr nach dem letzten erfassten Anbau, mindestens `minZieljahr`.
 * Ist das letzte Jahr nur geplant (z. B. Winterweizen 2027 ohne Saat), bleibt es das Zieljahr, damit man die Planung ändern kann.
 */
export function zieljahrFuerFeld(anbauDesFelds: readonly Anbau[], tag: Datum): { jahr: number; geplant?: Anbau } {
  const haupt = hauptAnbau(anbauDesFelds);
  const min = minZieljahr(tag);
  if (!haupt.length) return { jahr: min };
  const letztes = Math.max(...haupt.map((a) => a.jahr));
  if (letztes === min) {
    const plan = haupt.filter((a) => a.jahr === letztes);
    if (plan.length === 1 && istNurPlan(plan[0])) return { jahr: letztes, geplant: plan[0] };
  }
  return { jahr: Math.max(letztes + 1, min) };
}

export interface DuengAnbau {
  anbau: Anbau;
  /** Kein gespeicherter Eintrag: mehrjährige Futterkultur, für das Jahr fortgeschrieben. */
  virtuell: boolean;
}

/**
 * Der Anbau, für den gerade gedüngt wird: im Frühling und Sommer der des laufenden Jahres, ab Herbst der des nächsten Jahres
 * (Winterkulturen, Wiesen). Mit `fortschreiben` (für Wiesen und Weiden, nicht für Ackerfelder) wird die Futterkultur ohne Eintrag für das Jahr fortgesetzt.
 */
export function duengAnbauWaehlen(anbauDesFelds: readonly Anbau[], tag: Datum, fortschreiben = true): DuengAnbau | undefined {
  const haupt = hauptAnbau(anbauDesFelds).sort((a, b) => (a.saat ?? '').localeCompare(b.saat ?? ''));
  const j = jahrVon(tag);
  const reihenfolge = istHerbst(tag) ? [j + 1] : [j, j + 1];
  for (const jahr of reihenfolge) {
    const a = haupt.find((x) => x.jahr === jahr);
    if (a) return { anbau: a, virtuell: false };
  }
  const letzte = [...haupt].filter((a) => a.jahr <= j + 1).sort((a, b) => b.jahr - a.jahr)[0];
  if (fortschreiben && letzte && kulturHolen(letzte.kultur).futterbau) {
    const jahr = reihenfolge[0];
    return { anbau: { ...letzte, id: `virtuell-${letzte.feldId}-${jahr}`, jahr, saat: undefined, ernte: undefined, ertragDtHa: undefined, zielertragDtHa: undefined }, virtuell: true };
  }
  return undefined;
}
