// Modul «sicherung»: schützt vor Datenverlust, solange die Daten nur im Browser liegen.
// * bittet den Browser um dauerhafte Speicherung (navigator.storage.persist)
// * erinnert auf «Heute» an eine Sicherung (alle 14 Tage) und ans Installieren der App
import { modulRegistrieren } from '../../app/registry';
import { aktiverBetriebId, einstellungen } from '../../kern/betrieb';
import { heute } from '../../kern/datum';
import { dauerhaftSpeichernAnfragen, istDauerhaft, sammlung } from '../../kern/speicher';
import type { HeuteEintrag } from '../../kern/typen';
import { t } from './texte';

export const SICHERUNG_ALLE_TAGE = 14;

/** Reine Logik: Braucht es eine Erinnerung? */
export function sicherungFaellig(letzte: number | undefined, jetzt: number, hatDaten: boolean): { faellig: boolean; tage?: number } {
  if (!hatDaten) return { faellig: false };
  if (!letzte) return { faellig: true };
  const tage = Math.floor((jetzt - letzte) / 86_400_000);
  return { faellig: tage >= SICHERUNG_ALLE_TAGE, tage };
}

function installiert(): boolean {
  try {
    return matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

modulRegistrieren({
  name: 'sicherung',
  heute: async () => {
    if (!aktiverBetriebId()) return [];
    const eintraege: HeuteEintrag[] = [];
    const [felder, tiere] = await Promise.all([sammlung('felder').alle(), sammlung('tiere').alle()]);
    const f = sicherungFaellig(einstellungen().letzteSicherung, Date.now(), felder.length + tiere.length > 0);
    if (f.faellig) {
      eintraege.push({
        id: 'sicherung', modul: 'sicherung', emoji: '💾', prioritaet: 'mittel', faellig: heute(), link: '#/mehr',
        titel: t('sichernTitel'), text: f.tage === undefined ? t('sichernNie') : t('sichernAlt', { tage: f.tage }),
      });
    }
    if (!installiert() && !(await istDauerhaft())) {
      eintraege.push({ id: 'installieren', modul: 'sicherung', emoji: '📲', prioritaet: 'tief', titel: t('installierenTitel'), text: t('installierenText') });
    }
    return eintraege;
  },
});

// Sobald ein Betrieb da ist: dauerhafte Speicherung anfragen (still, ohne Dialog in den meisten Browsern).
if (typeof window !== 'undefined' && aktiverBetriebId()) void dauerhaftSpeichernAnfragen();
