// «Heute»-Quelle des Moduls «empfehlung»: fällige Arbeiten aus dem Kulturkalender und im Herbst die offene Planung.
import { heute } from '../../kern/datum';
import type { HeuteEintrag } from '../../kern/typen';
import { faelligeArbeiten } from '../agronomie';
import { datenLaden } from './logik/daten';
import { planungsHinweis } from './logik/oeln';
import { t } from './texte';

function namenListe(namen: string[], max = 3): string {
  const zeigen = namen.slice(0, max).join(', ');
  return namen.length > max ? `${zeigen} ${t('und', { n: namen.length - max })}` : zeigen;
}

export async function heuteEintraege(): Promise<HeuteEintrag[]> {
  const daten = await datenLaden();
  if (!daten) return [];
  const tag = heute();
  const eintraege: HeuteEintrag[] = [];
  try {
    eintraege.push(...faelligeArbeiten({ betrieb: daten.betrieb, felder: daten.felder, anbau: daten.anbau, massnahmen: daten.massnahmen }, tag));
  } catch (e) {
    console.error('Fällige Arbeiten:', e);
  }
  const plan = planungsHinweis(daten.felder, daten.anbau, tag);
  if (plan) {
    eintraege.push({
      id: `empfehlung:planung:${plan.jahr}`,
      modul: 'empfehlung',
      emoji: '🗓️',
      titel: plan.felder.length === 1 ? t('heuteOhnePlanTitelEins', { jahr: plan.jahr }) : t('heuteOhnePlanTitel', { n: plan.felder.length, jahr: plan.jahr }),
      text: t('heuteOhnePlanText', { namen: namenListe(plan.felder.map((f) => f.name)) }),
      prioritaet: 'tief',
      link: '#/oeln',
    });
  }
  return eintraege;
}
