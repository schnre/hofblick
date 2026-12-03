// Daten für die Empfehlungen zusammensuchen (Sammlungen laden) und für die reinen Funktionen aufbereiten.
import { aktiverBetriebId } from '../../../kern/betrieb';
import { sammlung } from '../../../kern/speicher';
import type { Anbau, Betrieb, Bodenprobe, Feld, Lager, Massnahme, Tier } from '../../../kern/typen';
import type { Betriebsbeduerfnisse, HofduengerVorrat } from '../../agronomie';

export interface BetriebsDaten {
  betrieb: Betrieb;
  felder: Feld[];
  anbau: Anbau[];
  massnahmen: Massnahme[];
  bodenproben: Bodenprobe[];
  lager: Lager[];
  tiere: Tier[];
}

/** Lädt alles, was die Empfehlungen brauchen. `undefined`, wenn noch kein Betrieb eingerichtet ist. */
export async function datenLaden(): Promise<BetriebsDaten | undefined> {
  try {
    const id = aktiverBetriebId();
    if (!id) return undefined;
    const betrieb = await sammlung('betriebe').holen(id);
    if (!betrieb) return undefined;
    const [felder, anbau, massnahmen, bodenproben, lager, tiere] = await Promise.all([
      sammlung('felder').alle(), sammlung('anbau').alle(), sammlung('massnahmen').alle(),
      sammlung('bodenproben').alle(), sammlung('lager').alle(), sammlung('tiere').alle(),
    ]);
    return { betrieb, felder, anbau, massnahmen, bodenproben, lager, tiere };
  } catch {
    return undefined;
  }
}

/**
 * Eigener Hofdünger: aus den Lagern (Gülle, Mist). Ohne Lager: bei Betrieben mit Tieren Rindvieh-Vollgülle 1:1 als Annahme,
 * sonst keiner.
 */
export function hofduengerBestimmen(lager: readonly Lager[], tiere: readonly Tier[]): { vorrat: HofduengerVorrat[]; angenommen: boolean } {
  const arten = new Set(lager.filter((l) => !l.geloescht).map((l) => l.art));
  const vorrat: HofduengerVorrat[] = [];
  if (arten.has('guelle')) vorrat.push({ code: 'rindvieh_vollguelle', verduennung: 1 });
  if (arten.has('mist')) vorrat.push({ code: 'rindvieh_mist' });
  if (vorrat.length) return { vorrat, angenommen: false };
  if (tiere.some((x) => !x.geloescht && x.status === 'aktiv')) return { vorrat: [{ code: 'rindvieh_vollguelle', verduennung: 1 }], angenommen: true };
  return { vorrat: [], angenommen: false };
}

/** Raufutterbedarf aus dem Tierbestand: Milchvieh = hoch, andere Tiere = normal, keine Tiere = tief. */
export function bedarfAus(tiere: readonly Tier[]): Betriebsbeduerfnisse {
  const aktiv = tiere.filter((x) => !x.geloescht && x.status === 'aktiv');
  if (!aktiv.length) return { raufutterBedarf: 'tief' };
  return { raufutterBedarf: aktiv.some((x) => x.gruppe === 'laktierend' || x.gruppe === 'galt') ? 'hoch' : 'normal' };
}
