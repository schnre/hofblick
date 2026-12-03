// Reine Logik rund um Massnahmen: Emoji, Einheiten, Mengen umrechnen, Kurztexte, «häufig verwendet».
import { zahl, proFeld, proHa } from '../../../kern/einheiten';
import { jahrVon } from '../../../kern/datum';
import type { DuengungDetails, Massnahme, MassnahmeTyp, PflanzenschutzDetails, SaatDetails } from '../../../kern/typen';
import { DUENGER, duengerHolen, kulturHolen, type Duenger } from '../../agronomie';
import { mehrsprachig } from '../../../i18n';
import { t } from '../texte';

export const MASSNAHME_EMOJI: Record<MassnahmeTyp, string> = {
  duengung: '💧',
  pflanzenschutz: '🧪',
  saat: '🌱',
  bodenbearbeitung: '🚜',
  pflege: '🌿',
  schnitt: '✂️',
  ernte: '🌾',
  beweidung: '🐄',
  bodenprobe: '🔬',
  notiz: '📝',
};

/** Kacheln im Erfassungsablauf, in dieser Reihenfolge. */
export const ERFASSEN_TYPEN: MassnahmeTyp[] = ['duengung', 'pflanzenschutz', 'saat', 'bodenbearbeitung', 'pflege', 'schnitt', 'ernte', 'beweidung', 'notiz'];

export type MengenEinheit = DuengungDetails['einheit'] | PflanzenschutzDetails['einheit'];

/** Einheiten sind Symbole und werden nicht übersetzt. */
export const EINHEIT_SYMBOL: Record<MengenEinheit, string> = {
  m3_ha: 'm³/ha', t_ha: 't/ha', kg_ha: 'kg/ha', l_ha: 'l/ha', g_ha: 'g/ha', ml_ha: 'ml/ha',
};

/** Einheit für «Menge total»: ohne «/ha». */
export function einheitTotal(e: MengenEinheit): string {
  return EINHEIT_SYMBOL[e].replace('/ha', '');
}

export type MengenModus = 'proHa' | 'total';

/** Menge pro ha → Anzeigewert im gewählten Modus (total über `aren`). */
export function mengeAnzeigen(proHaWert: number, modus: MengenModus, aren: number): number {
  return modus === 'proHa' ? proHaWert : proFeld(proHaWert, aren);
}

/** Eingegebener Wert im gewählten Modus → Menge pro ha. */
export function mengeZuProHa(eingabe: number, modus: MengenModus, aren: number): number {
  return modus === 'proHa' ? eingabe : proHa(eingabe, aren);
}

/**
 * Gülle (flüssiger Hofdünger) im Winter: vom 1. November bis Ende Februar nur auf aufnahmefähigen Boden.
 * Rechtsgrundlage: ChemRRV Anh. 2.6 Ziff. 3.2.1 (kein Ausbringen auf gefrorenen, schneebedeckten, wassergesättigten
 * oder ausgetrockneten Boden); dazu kommen kantonale Sperrfristen. Der Zeitraum ist eine Warnschwelle der App,
 * kein gesetzliches Verbot – die Warnung blockiert nichts.
 */
export function guelleWinterWarnung(datum: string, art: string | undefined): boolean {
  if (art !== 'hofduenger_fluessig') return false;
  const monat = Number(datum.slice(5, 7));
  return monat >= 11 || monat <= 2;
}

/** Verdünnung als Verhältnis: 0 = unverdünnt, 1 = 1:1, 2 = 1:2. */
export const VERDUENNUNGEN = [0, 1, 2] as const;
export type Verduennung = (typeof VERDUENNUNGEN)[number];

/** Gülle ist zusätzlich mit Verdünnung gespeichert (Erweiterung der Düngungs-Details). */
export type DuengungErweitert = DuengungDetails & { verduennung?: number };

/** Nachkommastellen: ganze Zahlen ohne, sonst eine. */
export function zahlKurz(n: number): string {
  return zahl(n, Number.isInteger(n) ? 0 : n < 10 ? 1 : 0);
}

/** Zeigt Nährstoffe als Text, z. B. «N 45 · P₂O₅ 18 · K₂O 60 kg/ha». Leer, wenn keine bekannt. */
export function naehrstoffText(n: DuengungDetails['naehrstoffe']): string {
  if (!n) return '';
  const teile: string[] = [];
  const reihe: [keyof NonNullable<DuengungDetails['naehrstoffe']>, string][] = [
    ['n', t('naehrstoffN')], ['nVerfuegbar', t('naehrstoffVerfuegbar')], ['p2o5', 'P₂O₅'], ['k2o', 'K₂O'], ['mg', 'Mg'],
  ];
  for (const [k, name] of reihe) {
    const v = n[k];
    if (typeof v === 'number' && v > 0) teile.push(`${name} ${zahlKurz(v)}`);
  }
  return teile.length ? `${teile.join(' · ')} kg/ha` : '';
}

function verduennungText(v: number | undefined): string {
  return v && v > 0 ? t('verduennt', { v: `1:${v}` }) : '';
}

/** Kurztext einer Massnahme für Listen, z. B. «Rindvieh-Vollgülle 30 m³/ha · 45 kg N». */
export function massnahmeKurztext(m: Pick<Massnahme, 'typ' | 'details' | 'notiz'>): string {
  const d = m.details as unknown as Record<string, unknown>;
  const typName = t(`typ_${m.typ}`);
  const num = (k: string) => (typeof d[k] === 'number' ? (d[k] as number) : undefined);
  const str = (k: string) => (typeof d[k] === 'string' && d[k] ? (d[k] as string) : undefined);

  switch (m.typ) {
    case 'duengung': {
      const dd = m.details as DuengungErweitert;
      const kat = duengerHolen(dd.produkt);
      // Name immer aus Produktcode und Katalog (richtige Sprache); der gespeicherte Name gilt nur als Rückfall (z. B. «eigen»).
      const name = kat ? mehrsprachig(kat.name) : (dd.produktName ?? dd.produkt);
      const menge = typeof dd.menge === 'number' ? ` ${zahlKurz(dd.menge)} ${EINHEIT_SYMBOL[dd.einheit] ?? ''}` : '';
      const teile = [`${name}${menge}`.trim()];
      const v = verduennungText(dd.verduennung);
      if (v) teile[0] += ` ${v}`;
      const nTot = dd.naehrstoffe?.n;
      const nVerf = dd.naehrstoffe?.nVerfuegbar;
      if (typeof nTot === 'number' && nTot > 0) {
        // Eindeutig beschriften: «N total» ist der Gesamt-N, «verfügbar» der im Anwendungsjahr pflanzenverfügbare Teil (GRUD).
        teile.push(typeof nVerf === 'number' && nVerf > 0 && Math.abs(nVerf - nTot) >= 0.5
          ? t('nTotalMitVerfuegbar', { n: zahlKurz(nTot), v: zahlKurz(nVerf) })
          : t('nTotalKg', { n: zahlKurz(nTot) }));
      } else if (typeof nVerf === 'number' && nVerf > 0) teile.push(t('nVerfuegbarKg', { n: zahlKurz(nVerf) }));
      return teile.join(' · ');
    }
    case 'pflanzenschutz': {
      const p = m.details as PflanzenschutzDetails;
      return `${p.mittel}${typeof p.menge === 'number' ? ` ${zahlKurz(p.menge)} ${EINHEIT_SYMBOL[p.einheit] ?? ''}` : ''}`.trim();
    }
    case 'saat': {
      const s = m.details as SaatDetails;
      const teile = [`${typName} ${mehrsprachig(kulturHolen(s.kultur).name)}`];
      if (s.sorte) teile.push(s.sorte);
      if (typeof s.saatmenge === 'number') {
        const e = s.saatmengeEinheit === 'koerner_m2' ? t('einheitKoernerM2') : s.saatmengeEinheit === 'einheiten_ha' ? t('einheitEinheitenHa') : 'kg/ha';
        teile.push(`${zahlKurz(s.saatmenge)} ${e}`);
      }
      return teile.join(' · ');
    }
    case 'ernte':
    case 'schnitt': {
      const teile: string[] = [];
      const schnitt = num('schnitt');
      if (m.typ === 'schnitt') teile.push(schnitt ? t('schnittNr', { n: schnitt }) : typName);
      else teile.push(typName);
      const k = str('konservierung');
      if (k) teile.push(t(`konservierung_${k}` as 'konservierung_heu'));
      const e = num('ertragDtHa');
      const mg = num('mengeDt');
      if (e !== undefined) teile.push(`${zahlKurz(e)} dt/ha`);
      else if (mg !== undefined) teile.push(`${zahlKurz(mg)} dt`);
      return teile.join(' · ');
    }
    case 'beweidung': {
      const teile = [typName];
      const tiere = num('tiere');
      const tage = num('dauerTage');
      if (tiere) teile.push(t('tiereAnzahl', { n: tiere }));
      if (tage) teile.push(t('tageAnzahl', { n: tage }));
      return teile.join(' · ');
    }
    case 'notiz':
      return (m.notiz ?? '').split('\n')[0].slice(0, 60) || typName;
    default: {
      const teile = [typName];
      const g = str('geraet');
      if (g) teile.push(g);
      return teile.join(' · ');
    }
  }
}

/** Die `n` häufigsten Werte (nach Anzahl absteigend; bei Gleichstand gilt der zuerst genannte). */
export function haeufigste(werte: readonly (string | undefined | null)[], n: number): string[] {
  const zaehler = new Map<string, number>();
  for (const w of werte) {
    if (!w) continue;
    zaehler.set(w, (zaehler.get(w) ?? 0) + 1);
  }
  return [...zaehler.entries()]
    .map(([w, z], i) => ({ w, z, i }))
    .sort((a, b) => b.z - a.z || a.i - b.i)
    .slice(0, n)
    .map((x) => x.w);
}

/** Massnahmen, neueste zuerst. */
export function neuesteZuerst<T extends Pick<Massnahme, 'datum' | 'erstellt'>>(liste: readonly T[]): T[] {
  return [...liste].sort((a, b) => b.datum.localeCompare(a.datum) || b.erstellt - a.erstellt);
}

/** Nach Jahr gruppiert (neueste Jahre zuerst), innerhalb des Jahres neueste zuerst. */
export function nachJahrGruppieren<T extends Pick<Massnahme, 'datum' | 'erstellt'>>(liste: readonly T[]): { jahr: number; eintraege: T[] }[] {
  const gruppen = new Map<number, T[]>();
  for (const m of neuesteZuerst(liste)) {
    const j = jahrVon(m.datum);
    gruppen.set(j, [...(gruppen.get(j) ?? []), m]);
  }
  return [...gruppen.entries()].map(([jahr, eintraege]) => ({ jahr, eintraege })).sort((a, b) => b.jahr - a.jahr);
}

/** Häufig verwendete Düngerprodukte (Codes) aus bisherigen Düngungen. */
export function haeufigeProdukte(massnahmen: readonly Massnahme[], n = 4): string[] {
  return haeufigste(massnahmen.filter((m) => m.typ === 'duengung').map((m) => (m.details as DuengungDetails).produkt), n);
}

/** Bisher verwendete Pflanzenschutzmittel (Namen), häufigste zuerst. */
export function bekannteMittel(massnahmen: readonly Massnahme[], n = 20): string[] {
  return haeufigste(massnahmen.filter((m) => m.typ === 'pflanzenschutz').map((m) => (m.details as PflanzenschutzDetails).mittel?.trim()), n);
}

/** Letzter Eintrag zu einem Mittel (für Vorausfüllen von W-Nummer, Einheit usw.). */
export function letztesMittel(massnahmen: readonly Massnahme[], mittel: string): PflanzenschutzDetails | undefined {
  const q = mittel.trim().toLowerCase();
  const treffer = neuesteZuerst(massnahmen.filter((m) => m.typ === 'pflanzenschutz' && (m.details as PflanzenschutzDetails).mittel?.trim().toLowerCase() === q));
  return treffer[0]?.details as PflanzenschutzDetails | undefined;
}

/** Häufig verwendete Kulturen (Codes) aus Anbau-Einträgen und Saaten. */
export function haeufigeKulturen(anbauKulturen: readonly string[], n = 6): string[] {
  return haeufigste(anbauKulturen.filter((k) => k !== 'unbekannt'), n);
}

export interface DuengerGruppen {
  haeufig: Duenger[];
  hof: Duenger[];
  handel: Duenger[];
}

/** Dünger für die Auswahl: häufig verwendete zuoberst, dann Hofdünger, dann Handelsdünger. */
export function duengerGeordnet(haeufigeCodes: readonly string[], katalog: readonly Duenger[] = DUENGER): DuengerGruppen {
  const haeufig = haeufigeCodes.map((c) => katalog.find((d) => d.code === c)).filter((d): d is Duenger => !!d);
  const rest = katalog.filter((d) => !haeufig.includes(d));
  return {
    haeufig,
    hof: rest.filter((d) => d.art === 'hofduenger_fluessig' || d.art === 'hofduenger_fest'),
    handel: rest.filter((d) => d.art !== 'hofduenger_fluessig' && d.art !== 'hofduenger_fest'),
  };
}

/** Flache Reihenfolge der Auswahl (für Vorgabewert: erstes Element). */
export function duengerReihenfolge(haeufigeCodes: readonly string[], katalog: readonly Duenger[] = DUENGER): Duenger[] {
  const g = duengerGeordnet(haeufigeCodes, katalog);
  return [...g.haeufig, ...g.hof, ...g.handel];
}
