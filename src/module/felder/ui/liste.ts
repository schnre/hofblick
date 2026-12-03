// Tab «Felder»: Zusammenfassung, Suche, nach Typ gruppierte Liste.
import { abschnitteEinfuegen, navigieren, type Ansicht } from '../../../app/registry';
import { heute } from '../../../kern/datum';
import { flaecheText } from '../../../kern/einheiten';
import { beobachten, sammlung } from '../../../kern/speicher';
import type { Anbau, Feld } from '../../../kern/typen';
import { mehrsprachig } from '../../../i18n';
import { h } from '../../../ui/dom';
import { icon } from '../../../ui/icons';
import { gruppe, leer, segmente, seite, suchfeld } from '../../../ui/seite';
import { kulturFarbe, kulturHolen } from '../../agronomie';
import { anbauImJahr, anzeigeJahr } from '../logik/anbau';
import { feldZusammenfassung, felderGruppieren, felderSortieren, felderSuchen, type Sortierung } from '../logik/feld';
import { t } from '../texte';
import { entprellen, felderText } from './bausteine';
import { feldAnlegen } from './feld-formular';

export function felderListeAnsicht(): Ansicht {
  let felder: Feld[] = [];
  let anbau: Anbau[] = [];
  let suche = '';
  let sortierung: Sortierung = 'name';
  let inaktivZeigen = false;
  let abmelden: (() => void)[] = [];
  let geladen = false;

  const s = seite(t('titel'), {
    rechts: [h('button', { class: 'nav-icon', 'aria-label': t('feldAnlegen'), onClick: () => feldAnlegen() }, icon('plus'))],
  });
  s.el.classList.add('felder-liste', 'mit-plus');
  const betriebBox = h('div', { class: 'abschnitte' });
  const zusammenBox = h('div');
  const suchEl = suchfeld(t('suchePlatzhalter'), '', (v) => { suche = v; zeichnen(); });
  const werkzeuge = h('div', { class: 'werkzeuge' },
    h('div', { class: 'such-bereich' }, suchEl.el),
    h('div', { class: 'sortierung' }, segmente<Sortierung>(
      [{ wert: 'name', name: t('sortName') }, { wert: 'flaeche', name: t('sortFlaeche') }, { wert: 'kultur', name: t('sortKultur') }], sortierung,
      (v) => { sortierung = v; zeichnen(); }, t('sortierung'))));
  const listeBox = h('div');
  s.inhalt.append(zusammenBox, betriebBox, werkzeuge, listeBox);

  const istWinter = (code: string) => !!kulturHolen(code).winter;
  /** Erntejahr der gezeigten Kultur: im Herbst/Winter schon die gesäte Kultur des nächsten Erntejahres. */
  const jahrFuer = (f: Feld) => anzeigeJahr(anbau.filter((a) => a.feldId === f.id), heute(), istWinter);
  const hauptAnbau = (f: Feld) => anbauImJahr(anbau.filter((a) => a.feldId === f.id), jahrFuer(f));
  const kulturName = (f: Feld) => {
    const a = hauptAnbau(f)[0];
    return a ? mehrsprachig(kulturHolen(a.kultur).name) : '';
  };

  function zeile(f: Feld): HTMLElement {
    const eintraege = hauptAnbau(f);
    const kulturen = eintraege.map((a) => mehrsprachig(kulturHolen(a.kultur).name));
    const unter = [kulturen.length ? kulturen.join(' + ') : t('keineKulturJahr', { jahr: jahrFuer(f) }), flaecheText(f.flaecheAren)].join(' · ');
    return h('a', { class: `zeile feld-zeile-liste${f.aktiv ? '' : ' inaktiv'}`, href: `#/feld/${encodeURIComponent(f.id)}`, 'data-feld': f.id },
      h('span', { class: 'kultur-punkt', style: `--kultur:${eintraege[0] ? kulturFarbe(eintraege[0].kultur) : '#9e9e9e'}` }),
      h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, f.name), h('span', { class: 'zeile-unter' }, unter)),
      icon('weiter', 'zeile-pfeil'));
  }

  function zeichnen() {
    if (!geladen) return;
    if (!felder.length) {
      zusammenBox.replaceChildren();
      werkzeuge.classList.add('versteckt');
      betriebBox.replaceChildren();
      listeBox.replaceChildren(leer('🌾', t('leerTitel'), t('leerText'),
        h('div', { class: 'leer-knoepfe' },
          h('button', { class: 'knopf-primaer', onClick: () => navigieren('hof') }, t('vonKarte')),
          h('button', { class: 'knopf-sekundaer', onClick: () => feldAnlegen() }, t('vonHand')))));
      return;
    }
    const z = feldZusammenfassung(felder);
    werkzeuge.classList.remove('versteckt');
    zusammenBox.replaceChildren(
      h('div', { class: 'zusammenfassung', role: 'group', 'aria-label': t('zusammenfassung') },
        h('div', { class: 'zahl-karte' }, h('span', { class: 'zahl-gross' }, flaecheText(z.totalAren)), h('span', { class: 'zahl-klein' }, felderText(z.anzahl))),
        h('div', { class: 'zahl-karte' }, h('span', { class: 'zahl-gross' }, flaecheText(z.ackerAren)), h('span', { class: 'zahl-klein' }, t('feldtyp_acker'))),
        h('div', { class: 'zahl-karte' }, h('span', { class: 'zahl-gross' }, flaecheText(z.gruenlandAren)), h('span', { class: 'zahl-klein' }, t('gruenland')))));

    const aktive = felderSuchen(felder.filter((f) => f.aktiv), suche, kulturName);
    const inaktive = felderSuchen(felder.filter((f) => !f.aktiv), suche, kulturName);
    const bloecke: HTMLElement[] = felderGruppieren(felderSortieren(aktive, sortierung, kulturName)).map((g) =>
      gruppe(`${t(`feldtyp_${g.typ}`)} · ${flaecheText(g.felder.reduce((a, f) => a + f.flaecheAren, 0))}`, g.felder.map(zeile)));
    if (!aktive.length && suche) bloecke.push(h('p', { class: 'blatt-info zentriert' }, t('keineTreffer')));
    if (inaktive.length || (!suche && felder.some((f) => !f.aktiv))) {
      bloecke.push(h('button', { class: 'text-knopf inaktiv-umschalter', onClick: () => { inaktivZeigen = !inaktivZeigen; zeichnen(); } },
        inaktivZeigen ? t('inaktiveAusblenden') : t('inaktiveAnzeigen', { n: felder.filter((f) => !f.aktiv).length })));
      if (inaktivZeigen) bloecke.push(gruppe(t('inaktiv'), felderSortieren(inaktive, 'name').map(zeile)));
    }
    listeBox.replaceChildren(...bloecke);
  }

  async function laden() {
    try {
      [felder, anbau] = await Promise.all([sammlung('felder').alle(), sammlung('anbau').alle()]);
    } catch {
      felder = []; anbau = []; // noch kein Betrieb
    }
    geladen = true;
    zeichnen();
  }
  const betriebAbschnitte = () => abschnitteEinfuegen('betrieb', betriebBox, {});
  const geaendert = entprellen(() => { void laden().then(betriebAbschnitte); });

  return {
    el: s.el,
    titel: () => t('titel'),
    async anzeigen() {
      if (!abmelden.length) abmelden = (['felder', 'anbau', 'massnahmen'] as const).map((n) => beobachten(n, geaendert));
      await laden();
      void betriebAbschnitte();
    },
    verlassen() {
      abmelden.forEach((f) => f());
      abmelden = [];
    },
  };
}
