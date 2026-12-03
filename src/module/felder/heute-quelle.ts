// «Heute»-Quelle des Felder-Moduls: Wartefristen, Felder ohne Kultur, Bodenproben.
import { heute, jahrVon, tageZwischen } from '../../kern/datum';
import { sammlung } from '../../kern/speicher';
import type { HeuteEintrag } from '../../kern/typen';
import { sprache } from '../../i18n';
import { bodenprobenAuswertung, felderOhneKultur, laufendeWartefristen } from './logik/heute';
import { datumText } from './datumtext';
import { t } from './texte';

/** Namen aufzählen: «A, B und 2 weitere». */
function namenListe(namen: string[], max = 3): string {
  const zeigen = namen.slice(0, max).join(', ');
  return namen.length > max ? t('undWeitere', { namen: zeigen, n: namen.length - max }) : zeigen;
}

export async function heuteEintraege(): Promise<HeuteEintrag[]> {
  let daten;
  try {
    daten = await Promise.all([sammlung('felder').alle(), sammlung('anbau').alle(), sammlung('massnahmen').alle(), sammlung('bodenproben').alle()]);
  } catch {
    return []; // noch kein Betrieb
  }
  const [felder, anbau, massnahmen, proben] = daten;
  const tag = heute();
  const name = new Map(felder.map((f) => [f.id, f.name]));
  const eintraege: HeuteEintrag[] = [];

  // Wartefristen (Pflanzenschutz), die in den nächsten 14 Tagen enden
  for (const w of laufendeWartefristen(massnahmen.filter((m) => name.has(m.feldId)), tag)) {
    const rest = tageZwischen(tag, w.ende);
    eintraege.push({
      id: `felder-wartefrist-${w.mittel}-${w.ende}`,
      modul: 'felder',
      emoji: '🧪',
      titel: t('heuteWartefristTitel', { mittel: w.mittel }),
      text: t('heuteWartefristText', { felder: namenListe(w.feldIds.map((id) => name.get(id) ?? ''), 3), datum: datumText(w.ende, sprache()), tage: rest }),
      faellig: w.ende,
      prioritaet: rest <= 3 ? 'hoch' : 'mittel',
      link: w.feldIds.length === 1 ? `#/feld/${encodeURIComponent(w.feldIds[0])}` : '#/felder',
    });
  }

  // Felder ohne Kultur im laufenden Jahr (ein Sammeleintrag)
  const ohne = felderOhneKultur(felder, anbau, jahrVon(tag));
  if (ohne.length) {
    eintraege.push({
      id: 'felder-ohne-kultur',
      modul: 'felder',
      emoji: '🌾',
      titel: t('heuteOhneKulturTitel', { n: ohne.length, jahr: jahrVon(tag) }),
      text: namenListe(ohne.map((f) => f.name)),
      prioritaet: 'tief',
      link: ohne.length === 1 ? `#/feld/${encodeURIComponent(ohne[0].id)}` : '#/felder',
    });
  }

  // Bodenproben (ÖLN: mindestens alle 10 Jahre)
  const b = bodenprobenAuswertung(felder, proben, tag);
  const probe = (id: string, titelKey: 'heuteProbeAbgelaufen' | 'heuteProbeBald' | 'heuteProbeFehlt', liste: typeof b.fehlt, prioritaet: HeuteEintrag['prioritaet']) => {
    if (!liste.length) return;
    eintraege.push({
      id, modul: 'felder', emoji: '🔬', titel: t(titelKey, { n: liste.length }), text: namenListe(liste.map((f) => f.name)), prioritaet,
      link: liste.length === 1 ? `#/feld/${encodeURIComponent(liste[0].id)}` : '#/felder',
    });
  };
  probe('felder-probe-abgelaufen', 'heuteProbeAbgelaufen', b.abgelaufen, 'mittel');
  probe('felder-probe-bald', 'heuteProbeBald', b.bald, 'tief');
  probe('felder-probe-fehlt', 'heuteProbeFehlt', b.fehlt, 'tief');
  return eintraege;
}
