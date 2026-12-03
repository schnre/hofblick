// «Heute»-Quelle des Stalls: anstehende Brunst, Untersuchungen, Trockenstellen, Abkalbungen und Wartefristen.
import { heute as heuteDatum, plusTage, tageZwischen } from '../../kern/datum';
import { aktiverBetriebId } from '../../kern/betrieb';
import type { Datum, HeuteEintrag } from '../../kern/typen';
import { datumKurz, tierTitel } from './anzeige';
import { deName } from './datumtext';
import { nachTier, standLaden, type Stand } from './daten';
import { FRISTEN, tierStatus } from './fristen';
import { t } from './texte';

/** Reine Funktion: aus dem Stand des Stalls die Einträge für «Heute» berechnen. */
export function heuteEintraege(stand: Stand, heute: Datum): HeuteEintrag[] {
  const morgen = plusTage(heute, 1);
  const evNachTier = nachTier(stand.ereignisse);
  const liste: HeuteEintrag[] = [];

  for (const tier of stand.tiere) {
    if (tier.status !== 'aktiv') continue;
    const st = tierStatus(tier, evNachTier.get(tier.id) ?? [], heute);
    const name = tierTitel(tier);
    const link = `#/tier/${tier.id}`;
    const basis = { modul: 'stall', link } as const;

    // Wartefristen
    const frist = (art: 'milch' | 'fleisch', bis: Datum | undefined) => {
      if (!bis || bis < heute) return;
      const milch = art === 'milch';
      if (bis === heute || bis === morgen) {
        const heuteEnde = bis === heute;
        liste.push({
          ...basis, id: `stall:frei-${art}:${tier.id}`, emoji: milch ? '🥛' : '🥩', prioritaet: 'mittel', faellig: bis,
          titel: milch ? t(heuteEnde ? 'heuteFreiMilch' : 'heuteFreiMorgenMilch', { name, deName: deName(name) }) : t('heuteFreiFleisch', { name }),
          text: milch ? t(heuteEnde ? 'heuteFreiMilchText' : 'heuteFreiMorgenMilchText') : t('heuteFreiFleischText'),
        });
        if (!milch && !heuteEnde) liste.pop(); // Fleisch: nur der Tag des Endes ist eine Meldung wert
        return;
      }
      liste.push({
        ...basis, id: `stall:sperre-${art}:${tier.id}`, emoji: '🚫', prioritaet: 'hoch', faellig: bis,
        titel: t(milch ? 'heuteSperreMilchTitel' : 'heuteSperreFleischTitel', { name }),
        text: t(milch ? 'heuteSperreMilchText' : 'heuteSperreFleischText', { datum: datumKurz(bis, heute) }),
      });
    };
    frist('milch', st.wartefristMilchBis);
    frist('fleisch', st.wartefristFleischBis);

    // Brunst erwartet (± 3 Tage)
    if (st.erwarteteBrunst && Math.abs(tageZwischen(heute, st.erwarteteBrunst)) <= FRISTEN.brunstToleranzTage) {
      liste.push({
        ...basis, id: `stall:brunst:${tier.id}`, emoji: '💞', prioritaet: 'mittel', faellig: st.erwarteteBrunst,
        titel: t('heuteBrunstTitel', { name }),
        text: t('heuteBrunstText', { zyklus: FRISTEN.brunstzyklusTage, datum: datumKurz(st.erwarteteBrunst, heute), tol: FRISTEN.brunstToleranzTage }),
      });
    }

    // Trächtigkeitsuntersuchung fällig
    if (st.traechtigkeitsuntersuchungFaellig && st.traechtigkeitsuntersuchungFaellig <= heute && st.letzteBesamung) {
      liste.push({
        ...basis, id: `stall:tu:${tier.id}`, emoji: '🤰', prioritaet: 'mittel', faellig: st.traechtigkeitsuntersuchungFaellig,
        titel: t('heuteTUTitel', { name }), text: t('heuteTUText', { datum: datumKurz(st.letzteBesamung, heute) }),
      });
    }

    // Trockenstellen fällig
    if (st.fortpflanzung === 'traechtig' && st.trockenstellenFaellig && st.erwarteteAbkalbung
      && tageZwischen(heute, st.trockenstellenFaellig) <= FRISTEN.trockenstellenVorwarnTage && st.erwarteteAbkalbung >= heute) {
      liste.push({
        ...basis, id: `stall:trocken:${tier.id}`, emoji: '🌙', prioritaet: 'mittel', faellig: st.trockenstellenFaellig,
        titel: t('heuteTrockenTitel', { name }), text: t('heuteTrockenText', { datum: datumKurz(st.erwarteteAbkalbung, heute) }),
      });
    }

    // Lange Güstzeit: Hinweis mit tiefer Priorität (ohne Fälligkeit, erscheint unter «Hinweise»)
    if (st.langeGuestzeitTage !== undefined) {
      liste.push({
        ...basis, id: `stall:guestzeit:${tier.id}`, emoji: '⏳', prioritaet: 'tief',
        titel: t('heuteGuestzeitTitel', { name }), text: t('heuteGuestzeitText', { n: st.langeGuestzeitTage, max: FRISTEN.guestzeitMaxTage }),
      });
    }

    // Abkalbung erwartet (nächste 14 Tage, bis 10 Tage überfällig)
    if (st.erwarteteAbkalbung && st.fortpflanzung !== 'offen' && st.fortpflanzung !== 'keine') {
      const n = tageZwischen(heute, st.erwarteteAbkalbung);
      if (n <= FRISTEN.abkalbungVorwarnTage && n >= -10) {
        const spaet = n < 0;
        liste.push({
          ...basis, id: `stall:abkalbung:${tier.id}`, emoji: '🐮', prioritaet: n <= 3 ? 'hoch' : 'mittel', faellig: st.erwarteteAbkalbung,
          titel: t(spaet ? 'heuteAbkalbungUeberfaellig' : 'heuteAbkalbungTitel', { name }),
          text: t(spaet ? 'heuteAbkalbungUeberfaelligText' : 'heuteAbkalbungText', { datum: datumKurz(st.erwarteteAbkalbung, heute, true) }),
        });
      }
    }
  }
  return liste;
}

/** Quelle für die Startseite (siehe registry.ts). */
export async function heuteQuelle(): Promise<HeuteEintrag[]> {
  if (!aktiverBetriebId()) return [];
  return heuteEintraege(await standLaden(), heuteDatum());
}
