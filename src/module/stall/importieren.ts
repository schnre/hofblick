// Import-Blatt: Datei wählen → Vorschau → Spalten zuordnen → importieren (mit «Rückgängig»).
// Gilt für die Tierliste aus Agate/TVD und für Milchdaten aus Melkstand oder Milchkontrolle.
import { zuletztLesen, zuletztMerken } from '../../kern/betrieb';
import { heute as heuteDatum } from '../../kern/datum';
import type { Datum, Tier } from '../../kern/typen';
import { blattOeffnen } from '../../ui/blatt';
import { anhaengen, h, leeren } from '../../ui/dom';
import { segmente } from '../../ui/seite';
import { toast } from '../../ui/toast';
import { Aenderung } from './aenderung';
import { dekodieren, normalisiereName, tabelleLesen, type Tabelle } from './csv';
import { standLaden, type Stand } from './daten';
import { feldDatum } from './formular';
import {
  MILCH_FELDER, MILCH_SYNONYME, TIER_FELDER, TIER_SYNONYME, milchMessung, milchVorbereiten, spaltenVorschlagen, tierSucheBauen, tierlisteVorbereiten,
  type MilchFeld, type MilchPlan, type TierFeld, type TierPlan, type ZeilenFehler, type Zuordnung,
} from './importe';
import { tierTitel } from './anzeige';
import { ohrmarkeKurz, tierSortKey } from './ohrmarke';
import { t } from './texte';

export type ImportArt = 'tiere' | 'milch';

function feldName(f: TierFeld | MilchFeld): string {
  const k = {
    ohrmarke: 'feldOhrmarke', name: 'feldName', geburt: 'feldGeburt', geschlecht: 'feldGeschlecht', rasse: 'feldRasse', mutter: 'feldMutter', vater: 'feldVater',
    herdebuchNr: 'feldHerdebuch', gruppe: 'feldGruppe', laktation: 'feldLaktation', zugang: 'feldZugang', abgang: 'feldAbgang',
    tier: 'feldTier', datum: 'feldDatum', menge: 'feldMenge', fett: 'feldFett', eiweiss: 'feldEiweiss', zellzahl: 'feldZellzahl',
  } as const;
  return t(k[f]);
}

function fehlerText(f: ZeilenFehler): string {
  const k = {
    ohrmarkeFehlt: 'fehlerOhrmarkeFehlt', ohrmarkeUngueltig: 'fehlerOhrmarkeUngueltig', datumFehlt: 'fehlerDatumFehlt', mengeFehlt: 'fehlerMengeFehlt',
    tierUnbekannt: 'fehlerTierUnbekannt', doppelt: 'fehlerDoppelt',
  } as const;
  return t('importFehlerZeile', { zeile: f.zeile, grund: t(k[f.grund], { wert: f.wert ?? '' }) });
}

function trennerName(z: string): string {
  return z === ';' ? t('trennerSemikolon') : z === ',' ? t('trennerKomma') : t('trennerTab');
}

/** Gemerkte Zuordnung (Spaltenname je Feld) auf die neue Kopfzeile anwenden. */
function zuordnungMitMerkzettel<F extends string>(kopf: string[], vorschlag: Zuordnung<F>, merk: Partial<Record<F, string>> | undefined): Zuordnung<F> {
  if (!merk) return vorschlag;
  const r: Zuordnung<F> = { ...vorschlag };
  const norm = kopf.map(normalisiereName);
  for (const [feld, name] of Object.entries(merk) as [F, string][]) {
    const i = norm.indexOf(normalisiereName(name));
    if (i >= 0) r[feld] = i;
  }
  return r;
}

export function importOeffnen(art: ImportArt, opt: { onFertig?: () => void } = {}): void {
  const koerper = h('div', { class: 'st-import' });
  const blatt = blattOeffnen({
    titel: t(art === 'tiere' ? 'importTitelTiere' : 'importTitelMilch'), inhalt: koerper, links: { text: t('abbrechen') }, rechts: null, gross: true,
  });

  function schrittDatei(fehler?: string) {
    const input = h('input', { type: 'file', accept: '.csv,.txt,.tsv,text/csv,text/plain,text/tab-separated-values', class: 'versteckt' }) as HTMLInputElement;
    input.addEventListener('change', async () => {
      const datei = input.files?.[0];
      if (!datei) return;
      try {
        const tabelle = tabelleLesen(dekodieren(await datei.arrayBuffer()));
        if (!tabelle.kopf.length || !tabelle.zeilen.length) return schrittDatei(t('importLeer'));
        await schrittZuordnen(datei.name, tabelle);
      } catch {
        schrittDatei(t('importLeseFehler'));
      }
    });
    leeren(koerper);
    anhaengen(koerper, [
      h('p', { class: 'blatt-info' }, t(art === 'tiere' ? 'importHinweisTiere' : 'importHinweisMilch')),
      fehler ? h('p', { class: 'st-fehler', role: 'alert' }, fehler) : null,
      h('label', { class: 'knopf-primaer st-datei' }, t('importDateiWaehlen'), input),
    ]);
  }

  async function schrittZuordnen(dateiname: string, tabelle: Tabelle) {
    const stand = await standLaden();
    const { kopf, zeilen } = tabelle;
    const felder: (TierFeld | MilchFeld)[] = art === 'tiere' ? TIER_FELDER : MILCH_FELDER;
    const schluessel = art === 'tiere' ? 'stall.tierSpalten' : 'stall.milchSpalten';
    const vorschlag = art === 'tiere' ? spaltenVorschlagen(kopf, TIER_SYNONYME) : spaltenVorschlagen(kopf, MILCH_SYNONYME);
    const zu = zuordnungMitMerkzettel(kopf, vorschlag as Zuordnung<string>, zuletztLesen<Record<string, string>>(schluessel)) as Zuordnung<string>;

    // Milch: Quelle, Standarddatum, Zuordnung unbekannter Bezeichnungen
    let quelle: 'melkstand' | 'milchkontrolle' = 'melkstand';
    const standardDatum = feldDatum(t('importStandardDatum'), heuteDatum());
    const alias: Record<string, string> = { ...(zuletztLesen<Record<string, string>>('stall.milchAlias') ?? {}) };
    const bekanntUnbekannt = new Set<string>();

    const vorschauEl = h('div', { class: 'st-vorschau' });
    const unbekanntEl = h('div');
    const startKnopf = h('button', { class: 'knopf-primaer st-speichern', type: 'button' }, t('importStarten')) as HTMLButtonElement;
    let aktuellerPlan: TierPlan | MilchPlan | undefined;

    const pflichtOk = () => (art === 'tiere'
      ? zu.ohrmarke !== undefined
      : zu.tier !== undefined && zu.menge !== undefined && (zu.datum !== undefined || !!standardDatum.wert()));

    function berechnen() {
      if (!pflichtOk()) return undefined;
      if (art === 'tiere') return tierlisteVorbereiten(zeilen, zu as Zuordnung<TierFeld>, stand.tiere, heuteDatum());
      const plan = milchVorbereiten(zeilen, zu as Zuordnung<MilchFeld>, tierSucheBauen(stand.tiere.filter((x) => x.status === 'aktiv'), alias), { standardDatum: standardDatum.wert() as Datum });
      for (const b of plan.unbekannt.keys()) bekanntUnbekannt.add(b);
      return plan;
    }

    function pille(text: string, farbe: string) {
      return h('span', { class: `pille ${farbe}` }, text);
    }

    function zeichnen() {
      const plan = berechnen();
      aktuellerPlan = plan;
      leeren(vorschauEl);
      if (!plan) {
        startKnopf.disabled = true;
        return;
      }
      const pillen: HTMLElement[] = [];
      let anzahl = 0;
      if ('neu' in plan) {
        anzahl = plan.neu.length + plan.aktualisiert.length;
        pillen.push(pille(t('importNeu', { n: plan.neu.length }), 'gruen'), pille(t('importAktualisiert', { n: plan.aktualisiert.length }), 'gelb'), pille(t('importUnveraendert', { n: plan.unveraendert }), 'grau'));
      } else {
        anzahl = plan.zeilen.length;
        pillen.push(pille(t('importMessungen', { n: plan.zeilen.length }), 'gruen'));
      }
      const fehler = plan.fehler;
      if (fehler.length) pillen.push(pille(t('importFehler', { n: fehler.length }), 'rot'));
      startKnopf.disabled = anzahl === 0;
      anhaengen(vorschauEl, [
        h('h3', { class: 'gruppe-titel' }, t('importVorschau')),
        h('div', { class: 'st-pillen' }, pillen),
        h('div', { class: 'st-tabelle-huelle' }, tabelleBauen()),
        'neu' in plan && plan.neu.length ? h('p', { class: 'gruppe-fuss' }, t('importGruppenHinweis')) : null,
        fehler.length ? h('ul', { class: 'st-fehlerliste' }, [...fehler, ...('warnungen' in plan ? plan.warnungen : [])].slice(0, 6).map((f) => h('li', {}, fehlerText(f)))) : null,
      ]);
      if (art === 'milch') unbekannteZeichnen();
    }

    function tabelleBauen() {
      const gewaehlt = new Set(Object.values(zu).filter((i): i is number => i !== undefined));
      const spalten = kopf.map((_, i) => i);
      return h('table', { class: 'st-tabelle' },
        h('thead', {}, h('tr', {}, spalten.map((i) => h('th', { class: gewaehlt.has(i) ? 'an' : '' }, kopf[i])))),
        h('tbody', {}, zeilen.slice(0, 4).map((z) => h('tr', {}, spalten.map((i) => h('td', { class: gewaehlt.has(i) ? 'an' : '' }, z[i] ?? ''))))));
    }

    function unbekannteZeichnen() {
      leeren(unbekanntEl);
      if (!bekanntUnbekannt.size) return;
      const tiere = [...stand.tiere].filter((x) => x.status === 'aktiv').sort((a, b) => tierSortKey(a).localeCompare(tierSortKey(b), 'de-CH'));
      anhaengen(unbekanntEl, [
        h('h3', { class: 'gruppe-titel' }, t('importUnbekannteTiere')),
        h('div', { class: 'gruppe' }, [...bekanntUnbekannt].slice(0, 12).map((bez) => {
          const sel = h('select', { 'aria-label': bez }, h('option', { value: '' }, t('importNichtZuordnen')),
            tiere.map((x: Tier) => h('option', { value: x.id }, `${tierTitel(x)} · ${ohrmarkeKurz(x.ohrmarke)}`))) as HTMLSelectElement;
          sel.value = alias[normalisiereName(bez)] ?? '';
          sel.addEventListener('change', () => {
            if (sel.value) alias[normalisiereName(bez)] = sel.value;
            else delete alias[normalisiereName(bez)];
            zeichnen();
          });
          return h('div', { class: 'feld-zeile' }, h('label', {}, bez), sel);
        })),
        h('p', { class: 'gruppe-fuss' }, t('importUnbekanntHinweis')),
      ]);
    }

    // Zuordnung der Spalten
    const beispiel = zeilen[0] ?? [];
    const zuordnungsZeilen = felder.map((f) => {
      const pflicht = art === 'tiere' ? f === 'ohrmarke' : f === 'tier' || f === 'menge';
      const sel = h('select', { 'aria-label': feldName(f) },
        h('option', { value: '-1' }, t('importKeine')),
        kopf.map((k, i) => h('option', { value: String(i) }, `${k}${beispiel[i] ? ` · ${beispiel[i].slice(0, 16)}` : ''}`))) as HTMLSelectElement;
      sel.value = String(zu[f] ?? -1);
      sel.addEventListener('change', () => {
        if (sel.value === '-1') delete zu[f];
        else zu[f] = Number(sel.value);
        zeichnen();
      });
      return h('div', { class: 'feld-zeile' }, h('label', {}, `${feldName(f)}${pflicht ? ' *' : ''}`), sel);
    });
    standardDatum.input?.addEventListener('change', zeichnen);

    startKnopf.addEventListener('click', async () => {
      const plan = aktuellerPlan;
      if (!plan) return;
      startKnopf.disabled = true;
      const aenderung = new Aenderung();
      let text: string;
      if ('neu' in plan) {
        await aenderung.anlegenViele('tiere', plan.neu);
        for (const a of plan.aktualisiert) await aenderung.aendern('tiere', a.alt, a.teil);
        text = t('importFertigTiere', { neu: plan.neu.length, akt: plan.aktualisiert.length });
      } else {
        const stand2: Stand = await standLaden();
        const neu = [];
        for (const z of plan.zeilen) {
          const vorh = stand2.milch.find((m) => m.tierId === z.tierId && m.datum === z.datum && m.quelle === quelle);
          const m = milchMessung(z, quelle);
          if (vorh) await aenderung.aendern('milch', vorh, m);
          else neu.push(m);
        }
        await aenderung.anlegenViele('milch', neu);
        text = t('importFertigMilch', { n: plan.zeilen.length });
        zuletztMerken('stall.milchAlias', alias);
      }
      const namen: Record<string, string> = {};
      for (const [f, i] of Object.entries(zu)) if (i !== undefined) namen[f] = kopf[i];
      zuletztMerken(schluessel, namen);
      blatt.schliessen();
      toast(text, { text: t('rueckgaengig'), fn: () => void aenderung.rueckgaengig().then(() => toast(t('rueckgaengigGemacht'))) });
      opt.onFertig?.();
    });

    leeren(koerper);
    anhaengen(koerper, [
      h('p', { class: 'blatt-info' }, t('importDatei', { datei: dateiname, zeilen: zeilen.length, trenner: trennerName(tabelle.trenner) })),
      h('button', { class: 'text-knopf', type: 'button', onClick: () => schrittDatei() }, t('importAndereDatei')),
      art === 'milch' ? h('div', { class: 'feld-zeile st-segmente-zeile' }, h('span', { class: 'feld-label' }, t('importQuelle')),
        segmente([{ wert: 'melkstand', name: t('quelleMelkstand') }, { wert: 'milchkontrolle', name: t('quelleMilchkontrolle') }], quelle, (w) => { quelle = w; }, t('importQuelle'))) : null,
      h('h3', { class: 'gruppe-titel' }, t('importSpalten')),
      h('div', { class: 'gruppe' }, zuordnungsZeilen),
      art === 'milch' ? h('div', { class: 'gruppe st-gruppe' }, standardDatum.el) : null,
      vorschauEl,
      unbekanntEl,
      h('div', { class: 'st-fuss' }, startKnopf),
    ]);
    zeichnen();
  }

  schrittDatei();
}
