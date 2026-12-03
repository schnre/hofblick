// Reine Logik für die Startseite «Heute»: Einträge nach Fälligkeit gruppieren und sortieren.
// Ohne Oberfläche und ohne Speicher, daher direkt testbar.
import { tageZwischen } from '../../kern/datum';
import type { Datum, HeuteEintrag } from '../../kern/typen';

export type HeuteGruppeSchluessel = 'ueberfaellig' | 'heute' | 'woche' | 'spaeter' | 'hinweise';

export interface HeuteGruppe {
  schluessel: HeuteGruppeSchluessel;
  eintraege: HeuteEintrag[];
}

const REIHENFOLGE: HeuteGruppeSchluessel[] = ['ueberfaellig', 'heute', 'woche', 'spaeter', 'hinweise'];
const PRIORITAET: Record<HeuteEintrag['prioritaet'], number> = { hoch: 0, mittel: 1, tief: 2 };

/** «Diese Woche» umfasst die nächsten sieben Tage nach heute (ohne heute selbst). */
export function gruppeFuer(faellig: Datum | undefined, heuteDatum: Datum): HeuteGruppeSchluessel {
  if (!faellig) return 'hinweise';
  const tage = tageZwischen(heuteDatum, faellig);
  if (tage < 0) return 'ueberfaellig';
  if (tage === 0) return 'heute';
  if (tage <= 7) return 'woche';
  return 'spaeter';
}

/** Priorität zuerst (hoch, mittel, tief), dann Fälligkeit (früher zuerst), dann Titel. */
function vergleichen(a: HeuteEintrag, b: HeuteEintrag): number {
  const prio = PRIORITAET[a.prioritaet] - PRIORITAET[b.prioritaet];
  if (prio !== 0) return prio;
  const datum = (a.faellig ?? '￿').localeCompare(b.faellig ?? '￿');
  if (datum !== 0) return datum;
  return a.titel.localeCompare(b.titel, 'de-CH');
}

/** Gruppiert die Einträge; leere Gruppen fallen weg. Die Reihenfolge der Gruppen ist fest. */
export function gruppieren(eintraege: HeuteEintrag[], heuteDatum: Datum): HeuteGruppe[] {
  const nach: Record<HeuteGruppeSchluessel, HeuteEintrag[]> = {
    ueberfaellig: [], heute: [], woche: [], spaeter: [], hinweise: [],
  };
  for (const e of eintraege) nach[gruppeFuer(e.faellig, heuteDatum)].push(e);
  return REIHENFOLGE
    .filter((s) => nach[s].length > 0)
    .map((schluessel) => ({ schluessel, eintraege: [...nach[schluessel]].sort(vergleichen) }));
}

export type Tageszeit = 'morgen' | 'tag' | 'abend';

/** Morgen 5–10 Uhr, Tag 11–17 Uhr, sonst Abend. */
export function tageszeit(stunde: number): Tageszeit {
  if (stunde >= 5 && stunde < 11) return 'morgen';
  if (stunde >= 11 && stunde < 18) return 'tag';
  return 'abend';
}
