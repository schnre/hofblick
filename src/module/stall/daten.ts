// Daten des Stalls laden und gruppieren.
import { sammlung } from '../../kern/speicher';
import { aktiverBetriebId } from '../../kern/betrieb';
import { plusTage } from '../../kern/datum';
import type { Datum, Milchmessung, Tier, Tierereignis } from '../../kern/typen';

export interface Stand {
  tiere: Tier[];
  /** Gelöschte Tiere (Grabsteine): nur für das Behandlungsjournal, damit Ohrmarke und Name erhalten bleiben (3 Jahre Aufbewahrung). */
  geloeschteTiere?: Tier[];
  ereignisse: Tierereignis[];
  milch: Milchmessung[];
}

export async function standLaden(): Promise<Stand> {
  const betriebId = aktiverBetriebId();
  if (!betriebId) return { tiere: [], geloeschteTiere: [], ereignisse: [], milch: [] };
  const [tiere, roh, ereignisse, milch] = await Promise.all([sammlung('tiere').alle(), sammlung('tiere').roh(), sammlung('tierereignisse').alle(), sammlung('milch').alle()]);
  return { tiere, geloeschteTiere: roh.filter((x) => x.geloescht && x.betriebId === betriebId), ereignisse, milch };
}

export function nachTier<T extends { tierId: string }>(liste: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of liste) {
    const l = m.get(x.tierId);
    if (l) l.push(x);
    else m.set(x.tierId, [x]);
  }
  return m;
}

/** Eine Messung je Tier und Tag (die zuletzt gespeicherte), neueste Tage zuletzt. */
export function tagesmengen(messungen: Milchmessung[]): Milchmessung[] {
  const m = new Map<string, Milchmessung>();
  for (const x of messungen) {
    const k = `${x.tierId}|${x.datum}`;
    const alt = m.get(k);
    if (!alt || alt.geaendert <= x.geaendert) m.set(k, x);
  }
  return [...m.values()].sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0));
}

/** Durchschnittliche Tagesmenge je Kuh und Tag in den letzten `tage` Tagen (bis und mit `heute`). */
export function milchDurchschnitt(messungen: Milchmessung[], heute: Datum, tage: number): number | undefined {
  const ab = plusTage(heute, -(tage - 1));
  const l = tagesmengen(messungen).filter((m) => m.datum >= ab && m.datum <= heute);
  if (!l.length) return undefined;
  return l.reduce((s, m) => s + m.mengeKg, 0) / l.length;
}
