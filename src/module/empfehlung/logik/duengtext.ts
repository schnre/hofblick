// Düngungsvorschlag in Alltagssprache: Zahlen runden, Gaben mit Terminen formulieren. Reine Funktionen.
import { zahl } from '../../../kern/einheiten';
import type { Datum } from '../../../kern/typen';
import { duengerHolen, type Bilanz, type Duengeplan, type ProduktVorschlag, type TeilgabeVorschlag } from '../../agronomie';
import { mehrsprachig } from '../../../i18n';
import { t, tx } from '../texte';

/** kg auf 5 runden (unter 10 auf 1, damit kleine Werte nicht zu 0 werden). */
export const rundeKg = (x: number): number => (x >= 10 ? Math.round(x / 5) * 5 : Math.round(x));

type Einheit = ProduktVorschlag['einheit'];

export function einheitText(e: Einheit): string {
  return { m3_ha: 'm³/ha', t_ha: 't/ha', kg_ha: 'kg/ha', l_ha: 'l/ha' }[e];
}

/** Menge in der üblichen Rundung: m³ und t auf 1, kg auf 5. */
export function mengeRund(menge: number, e: Einheit): number {
  return e === 'kg_ha' ? rundeKg(menge) : Math.max(1, Math.round(menge));
}

export function monatName(datum: Datum): string {
  return tx(`monat${Number(datum.slice(5, 7))}`);
}

export function terminText(von?: Datum, bis?: Datum): string | undefined {
  if (!von && !bis) return undefined;
  const a = von ?? bis!;
  const b = bis ?? von!;
  return a.slice(5, 7) === b.slice(5, 7) ? t('terminIm', { monat: monatName(a) }) : t('terminVonBis', { von: monatName(a), bis: monatName(b) });
}

function produktName(code: string, verduennung?: number): string {
  const d = duengerHolen(code);
  const basis = d ? mehrsprachig(d.name) : code;
  return verduennung && verduennung > 0 ? `${basis} ${t('verduennung', { n: verduennung })}` : basis;
}

export interface DuengSchritt {
  /** Stadium, z. B. «Schossbeginn bis 1 Knoten» (nur bei N-Gaben). */
  stadium?: string;
  termin?: string;
  nr?: number;
  /** z. B. «ca. 25 m³/ha Rindvieh-Vollgülle 1:1». */
  text: string;
  /** Produktcode und pflanzenverfügbarer Stickstoff (kg N/ha, ungerundet) der Gabe; Menge in der Einheit des Produkts. */
  code?: string;
  nKg?: number;
  menge?: number;
  einheit?: Einheit;
  von?: Datum;
  bis?: Datum;
  /** Zusatzangabe zur Menge, z. B. «ca. 280 kg Dünger pro ha» (nur bei Handelsdünger). */
  detail?: string;
  /** Hofdünger und Handelsdünger in derselben Gabe (dann nicht mit anderen Gaben zusammenfassen). */
  gemischt?: boolean;
  /** Mit Termin, für den Satz: «ca. 25 m³/ha Rindvieh-Vollgülle 1:1 im März». */
  kurz: string;
}

const schritt = (text: string, termin?: string, extra: Partial<DuengSchritt> = {}): DuengSchritt => ({ text, termin, kurz: termin ? `${text} ${termin}` : text, ...extra });

function mineralNText(p: { code: string; menge: number; naehrstoffe: { nVerfuegbar?: number; n?: number } }): { text: string; detail: string; n: number } {
  const n = p.naehrstoffe.nVerfuegbar ?? p.naehrstoffe.n ?? 0;
  return { text: t('mengeMineralN', { n: zahl(rundeKg(n)), name: produktName(p.code) }), detail: t('mengeMineralMenge', { menge: zahl(rundeKg(p.menge)) }), n };
}

function produktSchritt(g: TeilgabeVorschlag, plan: Duengeplan): DuengSchritt | undefined {
  const p = g.produkt;
  if (!p) return undefined;
  const termin = terminText(g.von, g.bis);
  const d = duengerHolen(p.code);
  const hof = d?.art.startsWith('hofduenger');
  const meta = { stadium: g.stadium, nr: g.nr, code: p.code, nKg: p.naehrstoffe.nVerfuegbar ?? p.naehrstoffe.n ?? 0, menge: p.menge, einheit: p.einheit, von: g.von, bis: g.bis };
  if (hof) {
    const verd = p.verduennung ?? plan.hofduenger.find((x) => x.code === p.code)?.verduennung;
    const hofText = t('mengeHof', { menge: zahl(mengeRund(p.menge, p.einheit)), einheit: einheitText(p.einheit), name: produktName(p.code, verd) });
    if (g.ergaenzung) {
      const m = mineralNText(g.ergaenzung);
      return schritt(t('hofUndMineral', { hof: hofText, mineral: `${m.text} (${m.detail})` }), termin, { ...meta, nKg: meta.nKg + m.n, gemischt: true });
    }
    return schritt(hofText, termin, meta);
  }
  const m = mineralNText(p);
  return { ...schritt(m.text, termin, meta), detail: m.detail };
}

function hofSchritt(p: ProduktVorschlag): DuengSchritt {
  const menge = zahl(mengeRund(p.menge, p.einheit));
  const einheit = einheitText(p.einheit);
  const name = produktName(p.code, p.verduennung);
  if (p.gaben > 1) return schritt(t('mengeHofGaben', { menge, einheit, name, gaben: p.gaben, proGabe: zahl(mengeRund(p.mengeProGabe, p.einheit)) }));
  return schritt(t('mengeHof', { menge, einheit, name }));
}

function mineralSchritt(p: ProduktVorschlag): DuengSchritt {
  const nahr = (['p2o5', 'k2o', 'mg'] as const).filter((k) => (p.naehrstoffe[k] ?? 0) > 0).map((k) => tx(`nahrKurz_${k}`));
  const grund = nahr.length ? ` (${t('fuerNahrstoff', { nahr: nahr.join(', ') })})` : '';
  const text = p.gaben > 1 ? t('mengeMineralGaben', { menge: zahl(rundeKg(p.menge)), name: produktName(p.code), gaben: p.gaben, proGabe: zahl(rundeKg(p.mengeProGabe)) }) : t('mengeMineral', { menge: zahl(rundeKg(p.menge)), name: produktName(p.code) });
  return schritt(text + grund);
}

/** Gleiche Produkte in aufeinanderfolgenden Gaben (ab 3, z. B. Wiesen): zusammenfassen statt jede Gabe aufzuzählen. */
function schritteBuendeln(schritte: DuengSchritt[], plan: Duengeplan): string {
  const teile: string[] = [];
  for (let i = 0; i < schritte.length; ) {
    const s = schritte[i];
    let j = i + 1;
    while (j < schritte.length && s.code && !s.gemischt && schritte[j].code === s.code && !schritte[j].gemischt) j++;
    const lauf = schritte.slice(i, j);
    teile.push(lauf.length >= 3 && lauf.every((x) => x.menge !== undefined && x.einheit) ? laufText(lauf, plan) : lauf.map((x) => x.kurz).join(t('folgeTrenner')));
    i = j;
  }
  return teile.join(t('folgeTrenner'));
}

function laufText(schritte: DuengSchritt[], plan: Duengeplan): string {
  const code = schritte[0].code!;
  const einheit = schritte[0].einheit!;
  const summe = schritte.reduce((a, x) => a + (x.menge ?? 0), 0);
  const nSumme = schritte.reduce((a, x) => a + (x.nKg ?? 0), 0);
  const d = duengerHolen(code);
  const name = produktName(code, plan.hofduenger.find((x) => x.code === code)?.verduennung);
  const termin = terminText(schritte[0].von, schritte[schritte.length - 1].bis);
  const text = d?.art.startsWith('hofduenger')
    ? t('mengeHofGebuendelt', { menge: zahl(mengeRund(summe, einheit)), einheit: einheitText(einheit), name, gaben: schritte.length })
    : t('mengeMineralGebuendelt', { n: zahl(rundeKg(nSumme)), name, gaben: schritte.length, menge: zahl(rundeKg(summe)) });
  return termin ? `${text}, ${termin}` : text;
}

export interface DuengVorschlagText {
  /** Hauptsatz, z. B. «Noch ca. 25 m³/ha Gülle 1:1 im März, dann …». */
  zusammenfassung: string;
  /** N-Gaben mit Terminen (Ackerbau) oder Gaben je Produkt. */
  schritte: DuengSchritt[];
  /** P, K, Mg und weitere Produkte ohne festen Termin. */
  zusatz: DuengSchritt[];
  gedeckt: boolean;
}

/** Formuliert den Vorschlag eines Düngeplans in Alltagssprache. */
export function vorschlagFormulieren(plan: Duengeplan): DuengVorschlagText {
  const nGaben = plan.teilgaben.map((g) => produktSchritt(g, plan)).filter((x): x is DuengSchritt => !!x);
  const schritte: DuengSchritt[] = [...nGaben];
  const zusatz: DuengSchritt[] = [];

  if (!nGaben.length) {
    for (const h of plan.hofduenger) schritte.push(hofSchritt(h));
  }
  for (const m of plan.handelsduenger) {
    const nur = (m.naehrstoffe.nVerfuegbar ?? 0) > 0;
    if (nur && nGaben.length) continue; // schon in den N-Gaben
    (nur ? schritte : zusatz).push(mineralSchritt(m));
  }

  if (!schritte.length && !zusatz.length) return { zusammenfassung: t('vorschlagGedeckt'), schritte, zusatz, gedeckt: true };
  // Der Satz nennt die N-Gaben und den Hofdünger; P, K und Mg stehen in einer eigenen Liste. Gibt es nur diese, bilden sie den Satz.
  const satz = schritteBuendeln(schritte.length ? schritte : zusatz, plan);
  return { zusammenfassung: t('vorschlagNoch', { text: satz }), schritte, zusatz: schritte.length ? zusatz : [], gedeckt: false };
}

export interface BalkenDaten {
  schluessel: keyof Bilanz;
  bedarf: number;
  ausgebracht: number;
  rest: number;
  ueberschuss: number;
  /** Anteil des Bedarfs, der schon ausgebracht ist (0–1). */
  anteil: number;
}

/** Bedarf, Ausgebrachtes und Rest je Nährstoff, gerundet (kg auf 5). */
export function balkenDaten(plan: Duengeplan): BalkenDaten[] {
  return (['n', 'p2o5', 'k2o', 'mg'] as const).map((k) => {
    const bedarf = rundeKg(plan.bedarf[k]);
    const ausgebracht = rundeKg(plan.ausgebracht[k]);
    const rest = rundeKg(plan.rest[k]);
    const ueberschuss = rundeKg(plan.ueberschuss[k]);
    return { schluessel: k, bedarf, ausgebracht, rest, ueberschuss, anteil: plan.bedarf[k] > 0 ? Math.min(1, plan.ausgebracht[k] / plan.bedarf[k]) : 0 };
  });
}
