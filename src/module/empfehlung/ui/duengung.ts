// Feldakte, Abschnitt «Düngung»: Bedarf, Ausgebrachtes und Rest als Balken, Vorschlag in Alltagssprache, Gaben, Hinweise.
import { befehl } from '../../../app/registry';
import { heute } from '../../../kern/datum';
import { zahl } from '../../../kern/einheiten';
import type { Feld } from '../../../kern/typen';
import { mehrsprachig } from '../../../i18n';
import { h } from '../../../ui/dom';
import { duengeplan, kulturHolen, neuesteBodenprobe, type Duengeplan } from '../../agronomie';
import { duengerHolen } from '../../agronomie';
import { hofduengerBestimmen, type BetriebsDaten } from '../logik/daten';
import { balkenDaten, terminText, vorschlagFormulieren, type BalkenDaten, type DuengSchritt } from '../logik/duengtext';
import { duengAnbauWaehlen, minZieljahr } from '../logik/zeit';
import { t, tx } from '../texte';
import { begruendungListe, begruendungZeile } from './bausteine';

function balken(b: BalkenDaten): HTMLElement {
  const keinBedarf = b.bedarf <= 0;
  const status = keinBedarf
    ? t('balkenKeinBedarf')
    : b.ueberschuss > 0 && b.rest === 0
      ? (b.ueberschuss >= 5 ? t('balkenZuviel', { menge: zahl(b.ueberschuss) }) : t('balkenGedeckt'))
      : b.rest === 0 ? t('balkenGedeckt') : t('balkenRest', { rest: zahl(b.rest) });
  const klasse = b.ueberschuss >= 5 ? ' ueber' : b.rest === 0 && !keinBedarf ? ' voll' : '';
  return h('div', { class: 'nahr-zeile', 'data-nahr': b.schluessel },
    h('div', { class: 'nahr-kopf' }, h('span', { class: 'nahr-name' }, tx(`nahr_${b.schluessel}`)), h('span', { class: `nahr-status${klasse}` }, status)),
    h('div', { class: `balken${klasse}`, role: 'img', 'aria-label': `${tx(`nahr_${b.schluessel}`)}: ${t('balkenText', { ausgebracht: zahl(b.ausgebracht), bedarf: zahl(b.bedarf) })}` },
      h('i', { style: `width:${Math.round(b.anteil * 100)}%` })),
    h('div', { class: 'nahr-zahlen' }, t('balkenText', { ausgebracht: zahl(b.ausgebracht), bedarf: zahl(b.bedarf) })));
}

function gabeZeile(g: Duengeplan['teilgaben'][number], schritt: DuengSchritt | undefined): HTMLElement {
  const termin = terminText(g.von, g.bis);
  const status = g.nOffen < 10 ? t('gabeGedeckt') : t('gabeOffen', { n: zahl(Math.round(g.nOffen / 5) * 5) });
  return h('div', { class: `gabe${g.nOffen < 10 ? ' erledigt' : ''}` },
    h('div', { class: 'gabe-kopf' }, h('span', { class: 'gabe-nr' }, t('gabeNr', { nr: g.nr })), h('span', { class: 'gabe-status' }, status)),
    h('div', { class: 'gabe-stadium' }, [g.stadium, termin].filter(Boolean).join(' · ')),
    schritt ? h('div', { class: 'gabe-produkt' }, t('gabeProdukt', { text: schritt.text }), schritt.detail ? h('span', { class: 'gabe-detail' }, ` (${schritt.detail})`) : null) : null);
}

/** Grasland ohne erfasste Nutzungsintensität: deutlicher Hinweis mit Knopf zum Feld (dort wird die Intensität eingetragen). */
function intensitaetHinweis(feld: Feld): HTMLElement {
  return h('div', { class: 'empf-info empf-intensitaet', role: 'note' },
    h('strong', {}, t('intensitaetHinweis')),
    h('p', { class: 'empf-leise' }, t('intensitaetHilfe')),
    h('button', { class: 'knopf-sekundaer empf-feld-bearbeiten', type: 'button', onClick: () => { location.hash = `#/feld/${feld.id}`; } }, t('feldBearbeiten')));
}

/** `null`, wenn es für dieses Feld keine Düngung zu zeigen gibt (z. B. Spezialkultur ohne Norm). */
export function duengungBlock(daten: BetriebsDaten, feld: Feld): HTMLElement | null {
  const anbauFeld = daten.anbau.filter((a) => a.feldId === feld.id);
  const tag = heute();
  const wahl = duengAnbauWaehlen(anbauFeld, tag, feld.typ !== 'acker');
  const kopf = h('div', { class: 'abschnitt-kopf' }, h('h3', { class: 'gruppe-titel' }, t('duengungTitel')));

  if (!wahl) {
    if (feld.typ !== 'acker') return null;
    return h('div', { class: 'empf-block empf-duengung' }, kopf, h('p', { class: 'empf-leise' }, t('duengungKein', { jahr: minZieljahr(tag) })));
  }
  const kultur = kulturHolen(wahl.anbau.kultur);
  const kulturName = mehrsprachig(kultur.name);
  const hof = hofduengerBestimmen(daten.lager, daten.tiere);
  const proben = daten.bodenproben.filter((p) => p.feldId === feld.id);
  const plan = duengeplan({
    feld,
    anbau: wahl.anbau,
    betrieb: daten.betrieb,
    massnahmen: daten.massnahmen.filter((m) => m.feldId === feld.id),
    bodenproben: proben,
    historie: anbauFeld,
    hofduenger: hof.vorrat,
    stichtag: tag,
  });
  const unter = h('p', { class: 'empf-unter' }, t('duengungUnter', { kultur: kulturName, jahr: wahl.anbau.jahr }));
  if (plan.keineNorm) {
    if (feld.typ !== 'acker') return null;
    return h('div', { class: 'empf-block empf-duengung' }, kopf, unter, h('p', { class: 'empf-leise' }, t('duengungKeineNorm', { kultur: kulturName })));
  }
  const keinBedarf = Object.values(plan.bedarf).every((x) => x <= 0);
  if (keinBedarf && !plan.ausgebracht.n) {
    return h('div', { class: 'empf-block empf-duengung' }, kopf, unter, h('p', { class: 'empf-leise' }, t('duengungNichtNoetig')));
  }

  const text = vorschlagFormulieren(plan);
  const hinweise = plan.hinweise.filter((x) => x.regel !== 'hinweis.keine_bodenprobe' && x.regel !== 'hinweis.intensitaet_fehlt');
  const wichtig = hinweise.filter((x) => x.wirkung === 'abzug');
  const weitere = hinweise.filter((x) => x.wirkung !== 'abzug');
  const probeFehlt = !neuesteBodenprobe(proben, feld.id);
  const hofNamen = hof.vorrat.map((v) => mehrsprachig(duengerHolen(v.code)?.name) + (v.verduennung ? ` 1:${v.verduennung}` : '')).join(', ');
  const nGaben = plan.teilgaben.length ? plan.teilgaben : [];

  return h('div', { class: 'empf-block empf-duengung' },
    kopf, unter,
    plan.intensitaetAngenommen ? intensitaetHinweis(feld) : null,
    probeFehlt ? h('p', { class: 'empf-info empf-probe' }, t('ohneProbe')) : null,
    h('div', { class: 'gruppe empf-balken' }, h('div', { class: 'empf-balken-inhalt' }, balkenDaten(plan).map(balken))),
    h('p', { class: 'empf-leise empf-n-hinweis' }, t('nVerfuegbarHinweis')),
    h('div', { class: 'empf-vorschlag' },
      h('h4', {}, t('vorschlagTitel')),
      h('p', { class: 'empf-vorschlag-text' }, text.zusammenfassung),
      text.zusatz.length ? h('div', { class: 'empf-zusatz' }, h('h5', {}, t('zusatzTitel')), h('ul', {}, text.zusatz.map((z) => h('li', {}, z.text)))) : null,
      hof.angenommen ? h('p', { class: 'empf-leise' }, t('hofAnnahme')) : hof.vorrat.length ? h('p', { class: 'empf-leise' }, t('hofLager', { namen: hofNamen })) : h('p', { class: 'empf-leise' }, t('hofKein'))),
    nGaben.length ? h('div', { class: 'empf-gaben' }, h('h4', {}, t('gabenTitel')), nGaben.map((g) => gabeZeile(g, text.schritte.find((s) => s.nr === g.nr)))) : null,
    wichtig.length ? h('div', { class: 'empf-hinweise' }, h('h4', {}, t('hinweiseTitel')), wichtig.map(begruendungZeile)) : null,
    weitere.length ? h('details', { class: 'empf-weitere' }, h('summary', {}, t('hinweiseWeitere', { n: weitere.length })), begruendungListe(weitere)) : null,
    h('button', { class: 'knopf-primaer empf-erfassen', onClick: () => void befehl('massnahme-erfassen', { feldIds: [feld.id], typ: 'duengung' }) }, `🧪  ${t('duengungErfassen')}`));
}
