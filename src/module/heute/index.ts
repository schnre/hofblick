// Modul «heute»: Startseite mit Begrüssung, Übersicht und allen fälligen Arbeiten aus den Modulen.
import { modulRegistrieren, registry, type Ansicht } from '../../app/registry';
import { aktiverBetriebId } from '../../kern/betrieb';
import { heute } from '../../kern/datum';
import { flaecheText, zahl } from '../../kern/einheiten';
import { beobachten, sammlung } from '../../kern/speicher';
import type { HeuteEintrag } from '../../kern/typen';
import { sprache } from '../../i18n';
import { tk } from '../../i18n/kern';
import { h } from '../../ui/dom';
import { icon } from '../../ui/icons';
import { gruppe, leer, seite } from '../../ui/seite';
import { datumText } from './datumtext';
import { gruppieren, tageszeit, type HeuteGruppe, type HeuteGruppeSchluessel } from './gruppieren';
import { t } from './texte';
import './heute.css';

const GRUPPE_TITEL = {
  ueberfaellig: 'gruppeUeberfaellig',
  heute: 'gruppeHeute',
  woche: 'gruppeWoche',
  spaeter: 'gruppeSpaeter',
  hinweise: 'gruppeHinweise',
} as const satisfies Record<HeuteGruppeSchluessel, string>;

// ---------------------------------------------------------------- Ansicht

function bauen(): Ansicht {
  const begruessung = h('p', { class: 'heute-gruss' });
  const datumZeile = h('p', { class: 'titel-unter' });
  const s = seite(t('titel'), { untertitel: h('div', { class: 'heute-kopf' }, begruessung, datumZeile) });
  s.el.classList.add('mit-plus');
  const kacheln = h('div', { class: 'heute-kacheln' });
  const liste = h('div', { class: 'heute-liste', 'aria-live': 'polite' });
  s.inhalt.append(kacheln, liste);

  let lauf = 0;
  let abmelden: (() => void) | undefined;
  let zeitgeber: ReturnType<typeof setTimeout> | undefined;

  function kopf(name?: string) {
    const gruss = { morgen: t('grussMorgen'), tag: t('grussTag'), abend: t('grussAbend') }[tageszeit(new Date().getHours())];
    const datum = datumText(heute(), sprache(), { weekday: 'long', day: 'numeric', month: 'long' });
    begruessung.textContent = gruss;
    datumZeile.textContent = name ? t('datumZeile', { name, datum }) : datum;
  }

  function kachel(href: string, iconName: 'feld' | 'kuh', titel: string, wert: string, unter: string) {
    return h('a', { class: 'heute-kachel', href },
      h('span', { class: 'heute-kachel-kopf' }, icon(iconName, 'heute-kachel-icon'), titel),
      h('span', { class: 'heute-kachel-wert' }, wert),
      h('span', { class: 'heute-kachel-unter' }, unter));
  }

  async function kachelnLaden(): Promise<HTMLElement[]> {
    const [felder, tiere] = await Promise.all([sammlung('felder').alle(), sammlung('tiere').alle()]);
    const aktiveFelder = felder.filter((f) => f.aktiv);
    const aren = aktiveFelder.reduce((summe, f) => summe + f.flaecheAren, 0);
    const aktiveTiere = tiere.filter((x) => x.status === 'aktiv');
    const n = (x: number) => zahl(x, 0);
    return [
      kachel('#/felder', 'feld', t('kachelFelder'),
        aktiveFelder.length === 1 ? t('feldEin', { n: n(1) }) : t('feldMehr', { n: n(aktiveFelder.length) }),
        t('flaecheUnter', { flaeche: flaecheText(aren) })),
      kachel('#/stall', 'kuh', t('kachelTiere'),
        aktiveTiere.length === 1 ? t('tierEin', { n: n(1) }) : t('tierMehr', { n: n(aktiveTiere.length) }),
        t('tiereUnter')),
    ];
  }

  async function laden() {
    const mein = ++lauf;
    const id = aktiverBetriebId();
    if (!id) return;

    const [betrieb, kachelnNeu] = await Promise.all([sammlung('betriebe').holen(id), kachelnLaden()]);
    if (mein !== lauf) return;
    kopf(betrieb?.name);
    kacheln.replaceChildren(...kachelnNeu);

    let teilweise = false;
    const ergebnisse = await Promise.all(registry.heuteQuellen().map(async ([modul, quelle]) => {
      try {
        return await quelle();
      } catch (e) {
        teilweise = true;
        console.error(`Heute-Quelle ${modul}:`, e);
        return [] as HeuteEintrag[];
      }
    }));
    if (mein !== lauf) return;

    const gruppen = gruppieren(ergebnisse.flat(), heute());
    const teile: HTMLElement[] = gruppen.length === 0
      ? [leer('🌤️', t('leerTitel'), t('leerText'))]
      : gruppen.map(gruppeZeichnen);
    if (teilweise) teile.push(h('p', { class: 'heute-fehler' }, t('teilweiseFehler')));
    liste.replaceChildren(...teile);
  }

  const verzoegert = () => {
    clearTimeout(zeitgeber);
    zeitgeber = setTimeout(() => void laden(), 300);
  };

  return {
    el: s.el,
    titel: () => t('titel'),
    anzeigen() {
      kopf();
      void laden();
      abmelden ??= beobachten('*', verzoegert);
    },
    verlassen() {
      abmelden?.();
      abmelden = undefined;
      clearTimeout(zeitgeber);
    },
  };
}

// ---------------------------------------------------------------- Gruppen und Zeilen

function gruppeZeichnen(g: HeuteGruppe): HTMLElement {
  return gruppe(t(GRUPPE_TITEL[g.schluessel]), g.eintraege.map((e) => eintragZeile(e, g.schluessel)), undefined, `heute-gruppe-${g.schluessel}`);
}

function eintragZeile(e: HeuteEintrag, schluessel: HeuteGruppeSchluessel): HTMLElement {
  const inhalt = [
    h('span', { class: 'heute-emoji', 'aria-hidden': 'true' }, e.emoji ?? t('emojiStandard')),
    h('span', { class: 'zeile-text' },
      h('span', { class: 'zeile-titel' }, e.titel),
      e.text ? h('span', { class: 'zeile-unter' }, e.text) : null),
    e.faellig ? pille(e.faellig, schluessel) : null,
  ];
  if (!e.link) return h('div', { class: 'zeile' }, inhalt);
  const link = e.link;
  return h('button', { class: 'zeile zeile-knopf', onClick: () => { location.hash = link; } }, inhalt);
}

function pille(faellig: string, schluessel: HeuteGruppeSchluessel): HTMLElement {
  if (schluessel === 'heute') return h('span', { class: 'pille gelb' }, t('pilleHeute'));
  const farbe = schluessel === 'ueberfaellig' ? 'rot' : 'grau';
  return h('span', { class: `pille ${farbe}` }, datumText(faellig, sprache(), { day: 'numeric', month: 'short' }));
}

// ---------------------------------------------------------------- Registrierung

modulRegistrieren({
  name: 'heute',
  tabs: [{ name: 'heute', reihenfolge: 10, titel: () => tk('tabHeute'), icon: 'sonne', bauen }],
});
