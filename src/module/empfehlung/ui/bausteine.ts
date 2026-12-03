// Gemeinsame Bausteine der Empfehlungs-Ansichten: Pillen, aufklappbare Begründungen, Kulturliste.
import { mehrsprachig } from '../../../i18n';
import { h, type Kind } from '../../../ui/dom';
import { icon } from '../../../ui/icons';
import type { Begruendung } from '../../../kern/typen';
import { kulturFarbe, type Ampel, type Eignung, type KulturVorschlag } from '../../agronomie';
import { begruendungenSortiert } from '../logik/vorschlag';
import { t, tx } from '../texte';

export const pille = (farbe: 'gruen' | 'gelb' | 'rot' | 'grau', text: Kind): HTMLElement => h('span', { class: `pille ${farbe}` }, text);

export const ampelPille = (a: Ampel): HTMLElement => pille(a, tx(`ampel_${a}`));

const EIGNUNG_FARBE: Record<Eignung, 'gruen' | 'gelb' | 'rot'> = { gut: 'gruen', moeglich: 'gelb', nicht_erlaubt: 'rot' };
export const eignungPille = (e: Eignung): HTMLElement => pille(EIGNUNG_FARBE[e], tx(`eignung_${e}`));

const WIRKUNG_FARBE: Record<Begruendung['wirkung'], 'gruen' | 'gelb' | 'rot' | 'grau'> = { plus: 'gruen', abzug: 'gelb', ausschluss: 'rot', info: 'grau' };

export function kulturPunkt(code: string | undefined): HTMLElement {
  return h('span', { class: 'kultur-punkt', style: `--kultur:${code ? kulturFarbe(code) : '#9e9e9e'}` });
}

/** Eine Begründung: der Satz ist sichtbar, beim Antippen klappen Wirkung, Quelle und Unsicherheit auf. */
export function begruendungZeile(b: Begruendung & { unsicher?: boolean }): HTMLElement {
  const quelle = b.quelle
    ? h('p', { class: 'begr-quelle' }, `${t('quelleLabel')}: `,
      b.quelle.url ? h('a', { href: b.quelle.url, target: '_blank', rel: 'noopener noreferrer' }, b.quelle.kurz, ' ', icon('link', 'begr-link')) : b.quelle.kurz)
    : null;
  return h('details', { class: `begr ${b.wirkung}` },
    h('summary', {}, h('span', { class: 'begr-marke', 'aria-hidden': 'true' }), h('span', { class: 'begr-text' }, b.text)),
    h('div', { class: 'begr-detail' },
      h('div', { class: 'begr-pillen' }, pille(WIRKUNG_FARBE[b.wirkung], tx(`wirkung_${b.wirkung}`)), b.unsicher ? pille('gelb', t('unsicherLabel')) : null),
      b.unsicher ? h('p', { class: 'begr-unsicher' }, t('unsicherHilfe')) : null,
      quelle));
}

export const begruendungListe = (liste: readonly (Begruendung & { unsicher?: boolean })[]): HTMLElement =>
  h('div', { class: 'begr-liste' }, liste.map(begruendungZeile));

/** Dezenter Hinweis, wenn ein Abschnitt nicht gebaut werden konnte. */
export const nichtVerfuegbar = (): HTMLElement => h('p', { class: 'empf-fehler' }, t('nichtVerfuegbar'));

export const fussnote = (text: string): HTMLElement => h('p', { class: 'empf-fuss' }, text);

/**
 * Liste aller bewerteten Kulturen, gruppiert nach Eignung. Antippen einer Kultur ruft `onWahl` auf;
 * «Warum?» klappt die Begründungen mit Quelle auf.
 */
export function kulturListe(liste: readonly KulturVorschlag[], opt: { geplantCode?: string; onWahl: (code: string) => void }): HTMLElement {
  const gruppen: [Eignung, string][] = [['gut', 'gruppeGut'], ['moeglich', 'gruppeMoeglich'], ['nicht_erlaubt', 'gruppeNichtErlaubt']];
  const bloecke = gruppen.flatMap(([e, titelKey]) => {
    const teil = liste.filter((v) => v.eignung === e);
    if (!teil.length) return [];
    const zeilen = teil.map((v) => {
      const begr = begruendungenSortiert(v);
      const gewaehlt = v.kultur.code === opt.geplantCode;
      return h('div', { class: `empf-zeile ${e}${gewaehlt ? ' gewaehlt' : ''}`, 'data-kultur': v.kultur.code },
        h('button', { class: 'empf-haupt', onClick: () => opt.onWahl(v.kultur.code) },
          kulturPunkt(v.kultur.code),
          h('span', { class: 'zeile-text' },
            h('span', { class: 'zeile-titel' }, mehrsprachig(v.kultur.name)),
            begr[0] ? h('span', { class: 'zeile-unter empf-kurz' }, begr[0].text) : null),
          gewaehlt ? pille('gruen', t('geplantPille')) : eignungPille(v.eignung)),
        begr.length ? h('details', { class: 'empf-warum' }, h('summary', {}, t('warum')), begruendungListe(begr)) : null);
    });
    return [h('div', { class: 'gruppe-block' }, h('h3', { class: 'gruppe-titel' }, tx(titelKey)), h('div', { class: 'gruppe empf-gruppe' }, zeilen))];
  });
  return h('div', { class: 'empf-kulturliste' }, bloecke);
}
