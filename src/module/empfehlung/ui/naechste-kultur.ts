// Feldakte, Abschnitt «Was als Nächstes?»: die besten Kulturen für das nächste Erntejahr, mit Begründung und «Planen»-Knopf.
import { heute } from '../../../kern/datum';
import { mehrsprachig } from '../../../i18n';
import { tk } from '../../../i18n/kern';
import { blattOeffnen } from '../../../ui/blatt';
import { h } from '../../../ui/dom';
import { toast } from '../../../ui/toast';
import { kulturHolen, kulturVorschlaege, type KulturVorschlag } from '../../agronomie';
import type { Feld } from '../../../kern/typen';
import { bedarfAus, type BetriebsDaten } from '../logik/daten';
import { kulturPlanen } from '../logik/planen';
import { besteVorschlaege, historieVorJahr, kulturHaeufigkeit, wichtigsteBegruendungen } from '../logik/vorschlag';
import { zieljahrFuerFeld } from '../logik/zeit';
import { t } from '../texte';
import { begruendungListe, eignungPille, kulturListe, kulturPunkt, pille } from './bausteine';

/** Vorschläge des Felds für ein Erntejahr (ohne den Anbau dieses Felds im Zieljahr selbst als Historie). */
export function vorschlaegeFuerFeld(daten: BetriebsDaten, feld: Feld, jahr: number): KulturVorschlag[] {
  return kulturVorschlaege({
    feld,
    historie: historieVorJahr(daten.anbau, feld.id, jahr),
    betrieb: daten.betrieb,
    jahr,
    felder: daten.felder,
    anbauAlle: daten.anbau,
    bedarf: bedarfAus(daten.tiere),
  });
}

/** Legt die Planung an und zeigt «Rückgängig». */
export async function planenMitToast(daten: BetriebsDaten, feldId: string, jahr: number, code: string): Promise<void> {
  const r = await kulturPlanen(feldId, jahr, code, daten.anbau);
  if (!r) return;
  toast(t('geplantToast', { kultur: mehrsprachig(kulturHolen(code).name), jahr }), { text: tk('rueckgaengig'), fn: () => void r.fn() });
}

export function naechsteKulturBlock(daten: BetriebsDaten, feld: Feld): HTMLElement {
  const anbauFeld = daten.anbau.filter((a) => a.feldId === feld.id);
  const { jahr, geplant } = zieljahrFuerFeld(anbauFeld, heute());
  const liste = vorschlaegeFuerFeld(daten, feld, jahr);
  const beste = besteVorschlaege(liste, 3, kulturHaeufigkeit(daten.anbau));

  const karte = (v: KulturVorschlag): HTMLElement => {
    const istGeplant = geplant?.kultur === v.kultur.code;
    return h('div', { class: `empf-karte ${v.eignung}`, 'data-kultur': v.kultur.code },
      h('div', { class: 'empf-karte-kopf' }, kulturPunkt(v.kultur.code), h('span', { class: 'empf-karte-name' }, mehrsprachig(v.kultur.name)), eignungPille(v.eignung)),
      wichtigsteBegruendungen(v, 2).length ? begruendungListe(wichtigsteBegruendungen(v, 2)) : h('p', { class: 'empf-leise' }, t('keineBegruendung')),
      istGeplant
        ? h('div', { class: 'empf-geplant' }, pille('gruen', `✓ ${t('geplantPille')}`))
        : h('button', { class: 'knopf-sekundaer empf-planen', onClick: () => void planenMitToast(daten, feld.id, jahr, v.kultur.code) }, t('planen', { jahr })));
  };

  const alleKnopf = h('button', {
    class: 'knopf-sekundaer empf-alle',
    onClick: () => {
      const b = blattOeffnen({
        titel: t('alleTitel', { jahr }), gross: true,
        inhalt: [
          h('p', { class: 'blatt-info' }, t('alleHilfe', { jahr })),
          kulturListe(liste, { geplantCode: geplant?.kultur, onWahl: (code) => { b.schliessen(); void planenMitToast(daten, feld.id, jahr, code); } }),
        ],
      });
    },
  }, t('alleAnzeigen'));

  return h('div', { class: 'empf-block empf-naechste' },
    h('div', { class: 'abschnitt-kopf' }, h('h3', { class: 'gruppe-titel' }, t('naechsteTitel'))),
    h('p', { class: 'empf-unter' }, t('naechsteUnter', { jahr })),
    geplant ? h('p', { class: 'empf-info' }, t('geplantInfo', { jahr, kultur: mehrsprachig(kulturHolen(geplant.kultur).name) })) : null,
    beste.length ? h('div', { class: 'empf-karten' }, beste.map(karte)) : h('p', { class: 'empf-leise' }, t('naechsteLeer', { jahr })),
    alleKnopf);
}
