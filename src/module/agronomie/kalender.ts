// Kulturkalender (Saat, Düngetermine, Ernte) für die Talzone mit Verschiebung nach Höhenzone,
// und `faelligeArbeiten` für die Startseite «Heute».
//
// WICHTIG: Die Kalenderfenster sind fachliche Richtwerte für das Schweizer Mittelland (Talzone) und NICHT aus einer
// einzelnen Quelle belegt (`unsicher: true`). Die Düngestadien stammen aus GRUD 2017 Modul 8, Tab. 26. Genaue Termine
// hängen von Sorte, Witterung und Boden ab; massgebend sind die Beratung und der Kulturzustand.
import type { Anbau, Betrieb, Datum, Feld, HeuteEintrag, Hoehenzone, Massnahme, QuellenVerweis } from '../../kern/typen';
import { jahrVon, plusTage, tageZwischen } from '../../kern/datum';
import { mehrsprachig } from '../../i18n';
import { kulturHolen } from './kulturen';
import { QUELLE } from './quellen';
import { t } from './texte';

/** Fenster als 'MM-DD'. */
export interface Fenster {
  von: string;
  bis: string;
}

export type StadiumSchluessel = 'stVegetationsbeginn' | 'stSchossen' | 'stFahnenblatt' | 'stSaat' | 'stBestockung' | 'stStreckungsbeginn' | 'st4bis6Blatt' | 'st6bis8Blatt' | 'stPflanzung' | 'stAuflaufen';

export interface KalenderGabe {
  id: string;
  stadium: StadiumSchluessel;
  /** Fenster in der Talzone. */
  fenster: Fenster;
  /** Relatives Gewicht bei Kulturen ohne feste Gabenfolge (GRUD Tab. 26, Spalte «trockener/tiefgründig»). */
  gewicht: number;
}

export interface KulturKalender {
  /** Saat bzw. Pflanzung; bei Winterkulturen im Vorjahr des Erntejahrs. */
  saat: Fenster;
  saatVorjahr?: boolean;
  ernte: Fenster;
  /** Stickstoff-Teilgaben (Stadien nach GRUD Modul 8 Tab. 26). */
  duengung: KalenderGabe[];
  quelle: QuellenVerweis;
  /** Immer true: Fenster sind Richtwerte ohne Primärquelle. */
  unsicher: true;
}

const G = (id: string, stadium: StadiumSchluessel, von: string, bis: string, gewicht = 1): KalenderGabe => ({ id, stadium, fenster: { von, bis }, gewicht });
const Q = QUELLE.FACHWISSEN;
const WINTERGETREIDE_GABEN = [G('g1', 'stVegetationsbeginn', '02-20', '03-15'), G('g2', 'stSchossen', '04-10', '04-30'), G('g3', 'stFahnenblatt', '05-10', '05-30')];
const SOMMERGETREIDE_GABEN = [G('g1', 'stBestockung', '03-15', '04-20'), G('g2', 'stSchossen', '04-25', '05-15'), G('g3', 'stFahnenblatt', '05-15', '06-05')];

/** Kalender je Kultur (Talzone). */
export const KALENDER: Record<string, KulturKalender> = {
  winterweizen: { saat: { von: '10-01', bis: '11-10' }, saatVorjahr: true, ernte: { von: '07-10', bis: '08-05' }, duengung: WINTERGETREIDE_GABEN, quelle: Q, unsicher: true },
  futterweizen: { saat: { von: '10-01', bis: '11-10' }, saatVorjahr: true, ernte: { von: '07-10', bis: '08-05' }, duengung: WINTERGETREIDE_GABEN, quelle: Q, unsicher: true },
  dinkel: { saat: { von: '10-01', bis: '11-10' }, saatVorjahr: true, ernte: { von: '08-01', bis: '08-31' }, duengung: WINTERGETREIDE_GABEN, quelle: Q, unsicher: true },
  wintergerste: { saat: { von: '09-15', bis: '10-10' }, saatVorjahr: true, ernte: { von: '06-25', bis: '07-15' }, duengung: WINTERGETREIDE_GABEN, quelle: Q, unsicher: true },
  triticale: { saat: { von: '10-01', bis: '10-25' }, saatVorjahr: true, ernte: { von: '07-10', bis: '07-31' }, duengung: WINTERGETREIDE_GABEN, quelle: Q, unsicher: true },
  roggen: { saat: { von: '09-25', bis: '10-20' }, saatVorjahr: true, ernte: { von: '07-15', bis: '08-05' }, duengung: WINTERGETREIDE_GABEN, quelle: Q, unsicher: true },
  sommerweizen: { saat: { von: '03-01', bis: '04-10' }, ernte: { von: '07-25', bis: '08-20' }, duengung: SOMMERGETREIDE_GABEN, quelle: Q, unsicher: true },
  sommergerste: { saat: { von: '03-01', bis: '04-15' }, ernte: { von: '07-05', bis: '07-31' }, duengung: SOMMERGETREIDE_GABEN, quelle: Q, unsicher: true },
  hafer: { saat: { von: '03-01', bis: '04-20' }, ernte: { von: '07-25', bis: '08-20' }, duengung: SOMMERGETREIDE_GABEN, quelle: Q, unsicher: true },
  winterraps: { saat: { von: '08-15', bis: '09-05' }, saatVorjahr: true, ernte: { von: '07-05', bis: '07-25' }, duengung: [G('g1', 'stVegetationsbeginn', '02-20', '03-15'), G('g2', 'stStreckungsbeginn', '03-20', '04-10')], quelle: Q, unsicher: true },
  koernermais: { saat: { von: '04-20', bis: '05-10' }, ernte: { von: '10-01', bis: '11-10' }, duengung: [G('g1', 'stSaat', '04-20', '05-10'), G('g2', 'st6bis8Blatt', '06-05', '06-25')], quelle: Q, unsicher: true },
  silomais: { saat: { von: '04-20', bis: '05-10' }, ernte: { von: '09-15', bis: '10-15' }, duengung: [G('g1', 'stSaat', '04-20', '05-10'), G('g2', 'st6bis8Blatt', '06-05', '06-25')], quelle: Q, unsicher: true },
  zuckerrueben: { saat: { von: '03-15', bis: '04-15' }, ernte: { von: '09-20', bis: '11-30' }, duengung: [G('g1', 'stSaat', '03-15', '04-15'), G('g2', 'st4bis6Blatt', '05-10', '05-30')], quelle: Q, unsicher: true },
  futterrueben: { saat: { von: '04-05', bis: '04-25' }, ernte: { von: '10-15', bis: '11-05' }, duengung: [G('g1', 'stSaat', '04-05', '04-25'), G('g2', 'st4bis6Blatt', '05-15', '06-05')], quelle: Q, unsicher: true },
  kartoffeln: { saat: { von: '04-10', bis: '05-10' }, ernte: { von: '09-01', bis: '10-15' }, duengung: [G('g1', 'stPflanzung', '04-10', '05-10'), G('g2', 'stAuflaufen', '05-10', '06-05')], quelle: Q, unsicher: true },
  fruehkartoffeln: { saat: { von: '03-15', bis: '04-10' }, ernte: { von: '06-15', bis: '07-31' }, duengung: [G('g1', 'stPflanzung', '03-15', '04-10'), G('g2', 'stAuflaufen', '04-25', '05-20')], quelle: Q, unsicher: true },
  sonnenblumen: { saat: { von: '04-15', bis: '05-05' }, ernte: { von: '09-15', bis: '10-10' }, duengung: [G('g1', 'stSaat', '04-15', '05-05')], quelle: Q, unsicher: true },
  soja: { saat: { von: '04-25', bis: '05-15' }, ernte: { von: '09-15', bis: '10-10' }, duengung: [], quelle: Q, unsicher: true },
  eiweisserbsen: { saat: { von: '03-01', bis: '03-31' }, ernte: { von: '07-05', bis: '07-25' }, duengung: [], quelle: Q, unsicher: true },
  ackerbohnen: { saat: { von: '03-01', bis: '03-31' }, ernte: { von: '08-01', bis: '08-31' }, duengung: [], quelle: Q, unsicher: true },
};

/** Verschiebung der Frühjahrs-/Sommertermine gegenüber der Talzone in Tagen (Faustregel ca. 3–4 Tage je 100 m, Zonenmitten angenommen). */
export const ZONEN_VERSCHIEBUNG_TAGE: Record<Hoehenzone, number> = { tal: 0, huegel: 7, berg1: 12, berg2: 18, berg3: 24, berg4: 30 };

export function verschiebungTage(zone: Hoehenzone): number {
  return ZONEN_VERSCHIEBUNG_TAGE[zone];
}

/** Konkretes Datumsfenster. `herbst` = Herbstsaat: höhere Lagen säen früher (Verschiebung negativ). */
export function fensterAlsDatum(f: Fenster, jahr: number, zone: Hoehenzone, herbst = false): { von: Datum; bis: Datum } {
  const s = herbst ? -verschiebungTage(zone) : verschiebungTage(zone);
  return { von: plusTage(`${jahr}-${f.von}`, s), bis: plusTage(`${jahr}-${f.bis}`, s) };
}

export function kalenderHolen(code: string): KulturKalender | undefined {
  return KALENDER[code];
}

// ------------------------------------------------------------------ Heute

export interface ArbeitenEingabe {
  betrieb: Pick<Betrieb, 'hoehenzone'>;
  felder: Feld[];
  anbau: Anbau[];
  massnahmen: Massnahme[];
  /** Wie viele Tage vor Beginn eines Fensters die Arbeit schon gezeigt wird (Standard 7). */
  vorlaufTage?: number;
}

const EMOJI = { saat: '🌱', duengung: '🧪', ernte: '🌾' } as const;

/**
 * Fällige Arbeiten aus dem Kulturkalender für die Startseite «Heute».
 * Eine Arbeit ist fällig, wenn `datum` im Fenster liegt (oder bis 14 Tage davor); überfällige Arbeiten (Fenster vorbei,
 * noch nicht erfasst) bekommen hohe Priorität. Erledigt gilt: Saat/Ernte laut Anbau oder Massnahme; Düngung, wenn im Fenster
 * (± 21 Tage) eine Düngung auf dem Feld erfasst ist.
 */
export function faelligeArbeiten(e: ArbeitenEingabe, datum: Datum): HeuteEintrag[] {
  const out: HeuteEintrag[] = [];
  const vorlauf = e.vorlaufTage ?? 7;
  const zone = e.betrieb.hoehenzone;
  const feldNach = new Map(e.felder.map((f) => [f.id, f]));
  const heuteJahr = jahrVon(datum);

  const pruefen = (art: 'saat' | 'duengung' | 'ernte', a: Anbau, f: Feld, fenster: { von: Datum; bis: Datum }, nr: string, titel: string, text?: string) => {
    const bisHeute = tageZwischen(fenster.von, datum); // ≥ 0: Fenster hat begonnen
    const nachEnde = tageZwischen(fenster.bis, datum); // > 0: Fenster vorbei
    const nachlauf = art === 'ernte' ? 30 : art === 'saat' ? 14 : 21;
    if (bisHeute < -vorlauf || nachEnde > nachlauf) return;
    out.push({
      id: `agronomie:${a.id}:${art}:${nr}`,
      modul: 'agronomie',
      titel,
      text,
      faellig: fenster.bis,
      prioritaet: nachEnde > 0 ? 'hoch' : bisHeute >= 0 ? 'mittel' : 'tief',
      link: `#/feld/${f.id}`,
      emoji: EMOJI[art],
    });
  };

  for (const a of e.anbau) {
    if (a.geloescht || a.art !== 'haupt') continue;
    const f = feldNach.get(a.feldId);
    if (!f || f.geloescht || !f.aktiv) continue;
    const kal = KALENDER[a.kultur];
    if (!kal) continue;
    const k = kulturHolen(a.kultur);
    const name = mehrsprachig(k.name);
    const meine = e.massnahmen.filter((m) => !m.geloescht && m.feldId === f.id && (m.anbauId === a.id || m.anbauId === undefined));

    // Saat
    const saatJahr = kal.saatVorjahr ? a.jahr - 1 : a.jahr;
    const saatErledigt = !!a.saat || meine.some((m) => m.typ === 'saat' && Math.abs(tageZwischen(m.datum, datum)) < 300);
    if (!saatErledigt && (saatJahr === heuteJahr || saatJahr === heuteJahr - 1 || saatJahr === heuteJahr + 1)) {
      pruefen('saat', a, f, fensterAlsDatum(kal.saat, saatJahr, zone, !!kal.saatVorjahr), 'saat', t('heuteSaat', { kultur: name, feld: f.name }), t('heuteSaatText'));
    }
    // Düngung (nur im Erntejahr)
    if (a.jahr === heuteJahr || a.jahr === heuteJahr + 1) {
      for (const g of kal.duengung) {
        const fe = fensterAlsDatum(g.fenster, a.jahr, zone);
        const erledigt = meine.some((m) => m.typ === 'duengung' && tageZwischen(fe.von, m.datum) >= -21 && tageZwischen(m.datum, fe.bis) >= -21);
        if (!erledigt) pruefen('duengung', a, f, fe, g.id, t('heuteDuengung', { kultur: name, feld: f.name }), t('heuteDuengungText', { stadium: t(g.stadium) }));
      }
    }
    // Ernte
    if (a.jahr === heuteJahr) {
      const erledigt = !!a.ernte || meine.some((m) => m.typ === 'ernte' || m.typ === 'schnitt');
      if (!erledigt) pruefen('ernte', a, f, fensterAlsDatum(kal.ernte, a.jahr, zone), 'ernte', t('heuteErnte', { kultur: name, feld: f.name }), t('heuteErnteText'));
    }
  }
  const rang = { hoch: 0, mittel: 1, tief: 2 } as const;
  return out.sort((x, y) => rang[x.prioritaet] - rang[y.prioritaet] || (x.faellig ?? '').localeCompare(y.faellig ?? ''));
}
