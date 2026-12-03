// Reine Aufbereitung der Hofdaten für die Karte: Kultur pro Feld und Legende.
import type { Anbau, Feld } from '../../kern/typen';

export interface KulturInfo {
  /** Kulturcode aus dem Kulturkatalog. */
  kultur: string;
  /** Erntejahr, aus dem die Kultur stammt. */
  jahr: number;
  /** true = Eintrag des angefragten Jahres, false = letzter früherer Eintrag (Rückfall). */
  aktuell: boolean;
}

/** Hauptkultur des Jahres; fehlt sie, die zuletzt erfasste aus einem früheren Jahr. Spätere Jahre werden nicht gezeigt. */
export function kulturFuerFeld(anbau: Anbau[], feldId: string, jahr: number): KulturInfo | undefined {
  const haupt = anbau.filter((a) => a.feldId === feldId && a.art === 'haupt' && !a.geloescht);
  const neuester = (liste: Anbau[]) => liste.sort((a, b) => b.geaendert - a.geaendert)[0];
  const imJahr = neuester(haupt.filter((a) => a.jahr === jahr));
  if (imJahr) return { kultur: imJahr.kultur, jahr, aktuell: true };
  const frueher = haupt.filter((a) => a.jahr < jahr);
  if (frueher.length === 0) return undefined;
  const letztesJahr = Math.max(...frueher.map((a) => a.jahr));
  const a = neuester(frueher.filter((x) => x.jahr === letztesJahr));
  return { kultur: a.kultur, jahr: a.jahr, aktuell: false };
}

export function kulturenProFeld(felder: Feld[], anbau: Anbau[], jahr: number): Map<string, KulturInfo | undefined> {
  return new Map(felder.map((f) => [f.id, kulturFuerFeld(anbau, f.id, jahr)]));
}

export interface LegendenEintrag {
  /** Kulturcode oder undefined für «ohne Kultur». */
  kultur: string | undefined;
  anzahl: number;
  aren: number;
}

/** Kulturen, die auf dem Hof vorkommen, nach Fläche absteigend; «ohne Kultur» steht zuletzt. */
export function legende(felder: Feld[], infos: Map<string, KulturInfo | undefined>): LegendenEintrag[] {
  const karte = new Map<string | undefined, LegendenEintrag>();
  for (const f of felder) {
    if (!f.geometrie) continue;
    const k = infos.get(f.id)?.kultur;
    const e = karte.get(k) ?? { kultur: k, anzahl: 0, aren: 0 };
    e.anzahl++;
    e.aren += f.flaecheAren;
    karte.set(k, e);
  }
  return [...karte.values()].sort((a, b) => (a.kultur === undefined ? 1 : b.kultur === undefined ? -1 : b.aren - a.aren));
}
