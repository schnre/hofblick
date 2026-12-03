// Tab «Stall»: Herdenliste mit Kennzahlen, Suche, Gruppen-Filter und Mehrfachauswahl.
import type { Ansicht } from '../../app/registry';
import { heute as heuteDatum } from '../../kern/datum';
import { zahl } from '../../kern/einheiten';
import { beobachten } from '../../kern/speicher';
import type { Tier, TierGruppe } from '../../kern/typen';
import { aktionen } from '../../ui/blatt';
import { h, leeren } from '../../ui/dom';
import { icon } from '../../ui/icons';
import { leer, seite, suchfeld } from '../../ui/seite';
import { toast } from '../../ui/toast';
import { gruppeName, pilleFuer, statusZeile, tierTitel } from './anzeige';
import { csvSchreiben } from './csv';
import { milchDurchschnitt, nachTier, standLaden, type Stand } from './daten';
import { ereignisErfassenOeffnen } from './erfassen';
import { tierStatus } from './fristen';
import { importOeffnen } from './importieren';
import { milchErfassenOeffnen } from './milch';
import { ohrmarkeKurz, tierPasst, tierSortKey } from './ohrmarke';
import { t } from './texte';
import { behandlungsjournalZeilen, gruppeWechseln } from './tierereignis';
import { tierFormularOeffnen } from './tierform';

type Filter = 'alle' | 'laktierend' | 'galt' | 'rind' | 'kalb' | 'stier' | 'uebrige';
const FILTER: Filter[] = ['laktierend', 'galt', 'rind', 'kalb', 'stier', 'uebrige', 'alle'];
const GRUPPEN: TierGruppe[] = ['laktierend', 'galt', 'rind', 'kalb', 'stier', 'mast', 'andere'];

const filterName = (f: Filter) => (f === 'alle' ? t('filterAlle') : f === 'uebrige' ? t('gruppeUebrige') : gruppeName(f));
const imFilter = (x: Tier, f: Filter) => f === 'alle' || (f === 'uebrige' ? x.gruppe === 'mast' || x.gruppe === 'andere' : x.gruppe === f);

export function herdeAnsicht(): Ansicht {
  const menue = h('button', { class: 'nav-icon', type: 'button', 'aria-label': t('menue') }, icon('ellipse'));
  const auswahlKnopf = h('button', { class: 'nav-knopf', type: 'button' }, t('auswaehlen'));
  const s = seite(t('titel'), { links: auswahlKnopf, rechts: [menue] });
  s.el.classList.add('stall-herde', 'mit-plus');

  let stand: Stand = { tiere: [], geloeschteTiere: [], ereignisse: [], milch: [] };
  let filter: Filter = 'alle';
  let filterGesetzt = false;
  let abgaenge = false;
  let auswahl = false;
  const gewaehlt = new Set<string>();
  let abmelden: (() => void)[] = [];

  const kennzahlen = h('div', { class: 'st-kennzahlen' });
  const such = suchfeld(t('suchen'), '', () => zeichneListe());
  const chips = h('div', { class: 'chip-leiste' });
  const liste = h('div');
  const leiste = h('div', { class: 'st-auswahlleiste', hidden: true });
  s.inhalt.append(kennzahlen, h('div', { class: 'such-bereich' }, such.el), chips, liste);
  document.body.append(leiste);

  const alsStall = () => importOeffnen('tiere');

  function auswahlUmschalten(an: boolean) {
    auswahl = an;
    gewaehlt.clear();
    auswahlKnopf.textContent = an ? t('fertig') : t('auswaehlen');
    document.body.classList.toggle('stall-auswahl', an);
    zeichneListe();
  }
  auswahlKnopf.addEventListener('click', () => auswahlUmschalten(!auswahl));

  menue.addEventListener('click', () => aktionen(t('titel'), [
    { text: t('importTierliste'), fn: alsStall },
    { text: t('importMilch'), fn: () => importOeffnen('milch') },
    { text: t('tierErfassen'), fn: () => void tierFormularOeffnen() },
    { text: t('plusMilch'), fn: () => void milchErfassenOeffnen({ onImport: () => importOeffnen('milch') }) },
    { text: t('journalExport'), fn: journalExport },
  ]));

  function journalExport() {
    const n = stand.ereignisse.filter((e) => e.typ === 'behandlung').length;
    if (!n) {
      toast(t('journalLeer'));
      return;
    }
    const texteMap: Record<string, string> = {
      datumVon: t('jrDatumVon'), datumBis: t('jrDatumBis'), tierNr: t('feldOhrmarke'), tierName: t('feldName'), grund: t('jrGrund'),
      praeparat: t('jrPraeparat'), menge: t('menge'), anwendung: t('anwendung'), fristMilchTage: t('jrFristMilch'), freigabeMilch: t('jrFreigabeMilch'),
      fristFleischTage: t('jrFristFleisch'), freigabeFleisch: t('jrFreigabeFleisch'), tierarzt: t('tierarzt'), herkunft: t('herkunft'),
      anwendung_oral: t('anwOral'), anwendung_injektion: t('anwInjektion'), anwendung_intramammaer: t('anwEuter'), anwendung_aeusserlich: t('anwAeusserlich'), anwendung_andere: t('anwAndere'),
    };
    const csv = csvSchreiben(behandlungsjournalZeilen([...stand.tiere, ...(stand.geloeschteTiere ?? [])], stand.ereignisse, texteMap));
    const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
    const a = h('a', { href: url, download: t('journalDatei', { datum: heuteDatum() }) });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function zeichneKennzahlen(aktive: Tier[], st: Map<string, ReturnType<typeof tierStatus>>) {
    const heute = heuteDatum();
    const laktierend = aktive.filter((x) => x.gruppe === 'laktierend').length;
    const galt = aktive.filter((x) => x.gruppe === 'galt').length;
    const traechtig = aktive.filter((x) => st.get(x.id)?.fortpflanzung === 'traechtig').length;
    const fristen = aktive.filter((x) => st.get(x.id)?.milchGesperrt || st.get(x.id)?.fleischGesperrt).length;
    const ids = new Set(aktive.filter((x) => x.gruppe === 'laktierend').map((x) => x.id));
    const d7 = milchDurchschnitt(stand.milch.filter((m) => ids.has(m.tierId)), heute, 7);
    const kachel = (zahlText: string, beschriftung: string, opt: { klasse?: string; filter?: Filter; unter?: string } = {}) => {
      const inhalt = [h('div', { class: 'st-kachel-zahl' }, zahlText), h('div', { class: 'st-kachel-text' }, beschriftung), opt.unter ? h('div', { class: 'st-kachel-unter' }, opt.unter) : null];
      return opt.filter
        ? h('button', { class: `st-kennzahl ${opt.klasse ?? ''}`, type: 'button', onClick: () => { filter = opt.filter!; filterGesetzt = true; zeichnen(); } }, inhalt)
        : h('div', { class: `st-kennzahl ${opt.klasse ?? ''}` }, inhalt);
    };
    leeren(kennzahlen);
    kennzahlen.append(
      kachel(String(laktierend), t('kennzahlLaktierend'), { filter: 'laktierend' }),
      kachel(String(galt), t('kennzahlGalt'), { filter: 'galt' }),
      kachel(String(traechtig), t('kennzahlTraechtig')),
      kachel(d7 === undefined ? '–' : zahl(d7, 1), t('kennzahlMilch'), { unter: t('kennzahlMilchEinheit') }),
      kachel(String(fristen), t('kennzahlFristen'), { klasse: fristen ? 'rot' : '' }),
    );
  }

  function zeichneChips(aktive: Tier[]) {
    leeren(chips);
    for (const f of FILTER) {
      const n = aktive.filter((x) => imFilter(x, f)).length;
      if (f === 'uebrige' && !n) continue;
      chips.append(h('button', {
        class: `chip${filter === f ? ' aktiv' : ''}`, type: 'button', 'aria-pressed': String(filter === f),
        onClick: () => { filter = f; filterGesetzt = true; zeichnen(); },
      }, `${filterName(f)} ${n}`));
    }
  }

  let statusKarte = new Map<string, ReturnType<typeof tierStatus>>();

  function zeile(tier: Tier): HTMLElement {
    const heute = heuteDatum();
    const st = statusKarte.get(tier.id) ?? tierStatus(tier, [], heute);
    const pille = pilleFuer(tier, st, heute);
    const text = h('span', { class: 'zeile-text' },
      h('span', { class: 'zeile-titel st-name' }, tierTitel(tier), tier.name ? h('span', { class: 'st-ohr' }, ohrmarkeKurz(tier.ohrmarke)) : null),
      h('span', { class: 'zeile-unter' }, statusZeile(tier, st, heute)),
      pille ? h('span', { class: `pille ${pille.farbe} st-pille` }, pille.text) : null);
    const rechts = null;
    if (auswahl) {
      const an = gewaehlt.has(tier.id);
      return h('button', {
        class: `zeile zeile-knopf st-tierzeile-gross${an ? ' gewaehlt' : ''}`, type: 'button', 'aria-pressed': String(an),
        onClick: () => { if (an) gewaehlt.delete(tier.id); else gewaehlt.add(tier.id); zeichneListe(); },
      }, h('span', { class: `st-haken${an ? ' an' : ''}` }, an ? icon('haken') : null), text, rechts);
    }
    return h('a', { class: 'zeile st-tierzeile-gross', href: `#/tier/${tier.id}` }, text, rechts, icon('weiter', 'zeile-pfeil'));
  }

  function zeichneAuswahlleiste(sichtbar: Tier[]) {
    leeren(leiste);
    leiste.hidden = !auswahl;
    if (!auswahl) return;
    const ids = [...gewaehlt];
    leiste.append(
      h('div', { class: 'st-auswahl-info' }, h('strong', {}, t('nGewaehlt', { n: ids.length })),
        h('button', { class: 'text-knopf', type: 'button', onClick: () => { if (ids.length === sichtbar.length) gewaehlt.clear(); else sichtbar.forEach((x) => gewaehlt.add(x.id)); zeichneListe(); } },
          ids.length === sichtbar.length && ids.length ? t('keineWaehlen') : t('alleWaehlen'))),
      h('div', { class: 'st-auswahl-knoepfe' },
        h('button', { class: 'knopf-primaer', type: 'button', disabled: !ids.length, onClick: () => { void ereignisErfassenOeffnen({ tierIds: ids }); } }, t('ereignisErfassen')),
        h('button', { class: 'knopf-sekundaer', type: 'button', disabled: !ids.length, onClick: () => aktionen(t('gruppeWechselnTitel'), GRUPPEN.map((g) => ({
          text: gruppeName(g),
          fn: async () => {
            const a = await gruppeWechseln(ids, g, heuteDatum(), (von, nach) => t('umgestalltNotiz', { von, nach }), gruppeName);
            const eins = ids.length === 1 ? stand.tiere.find((x) => x.id === ids[0]) : undefined;
            toast(eins ? t('gruppeGewechseltEins', { name: tierTitel(eins), gruppe: gruppeName(g) }) : t('gruppeGewechselt', { n: ids.length, gruppe: gruppeName(g) }),
              { text: t('rueckgaengig'), fn: () => void a.rueckgaengig() });
            auswahlUmschalten(false);
          },
        }))) }, t('gruppeWechseln'))),
    );
  }

  function zeichneListe() {
    leeren(liste);
    const q = such.input.value;
    const aktive = stand.tiere.filter((x) => x.status === 'aktiv');
    const sortiere = (a: Tier, b: Tier) => tierSortKey(a).localeCompare(tierSortKey(b), 'de-CH');
    const sichtbar = aktive.filter((x) => imFilter(x, filter) && tierPasst(x, q)).sort(sortiere);
    if (!stand.tiere.length) {
      liste.append(leer('🐄', t('leerTitel'), t('leerText'), h('div', { class: 'st-leer-knoepfe' },
        h('button', { class: 'knopf-primaer', type: 'button', onClick: alsStall }, t('importTierliste')),
        h('button', { class: 'knopf-sekundaer', type: 'button', onClick: () => void tierFormularOeffnen() }, t('tierErfassen')))));
    } else if (!sichtbar.length) {
      liste.append(leer('🔍', t('keineTreffer'), q ? t('keineTrefferText', { q }) : ''));
    } else {
      liste.append(h('div', { class: 'gruppe' }, sichtbar.map(zeile)));
    }
    const weg = stand.tiere.filter((x) => x.status === 'abgang' && tierPasst(x, q)).sort(sortiere);
    if (weg.length) {
      liste.append(h('button', { class: 'text-knopf st-abgaenge', type: 'button', onClick: () => { abgaenge = !abgaenge; zeichneListe(); } },
        abgaenge ? t('abgaengeVerbergen') : t('abgaengeAnzeigen', { n: weg.length })));
      if (abgaenge) liste.append(h('div', { class: 'gruppe' }, weg.map(zeile)));
    }
    zeichneAuswahlleiste(sichtbar);
  }

  async function zeichnen() {
    stand = await standLaden();
    const heute = heuteDatum();
    const evs = nachTier(stand.ereignisse);
    statusKarte = new Map(stand.tiere.map((x) => [x.id, tierStatus(x, evs.get(x.id) ?? [], heute)]));
    const aktive = stand.tiere.filter((x) => x.status === 'aktiv');
    // Ohne gewählten Filter: «Laktierend», falls es Kühe gibt, sonst «Alle»
    if (!filterGesetzt) filter = aktive.some((x) => x.gruppe === 'laktierend') ? 'laktierend' : 'alle';
    zeichneKennzahlen(aktive, statusKarte);
    zeichneChips(aktive);
    zeichneListe();
  }

  return {
    el: s.el,
    titel: () => t('titel'),
    anzeigen() {
      for (const f of abmelden) f();
      abmelden = ['tiere', 'tierereignisse', 'milch'].map((n) => beobachten(n as 'tiere', () => void zeichnen()));
      return zeichnen();
    },
    verlassen() {
      for (const f of abmelden) f();
      abmelden = [];
      auswahl = false;
      gewaehlt.clear();
      leiste.hidden = true;
      auswahlKnopf.textContent = t('auswaehlen');
      document.body.classList.remove('stall-auswahl');
    },
  };
}
