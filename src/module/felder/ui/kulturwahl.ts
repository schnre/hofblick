// Wiederverwendbares Blatt: Kultur wählen. Suche, zuerst häufig verwendete, dann nach Kategorie.
import { sammlung } from '../../../kern/speicher';
import { mehrsprachig } from '../../../i18n';
import { tk } from '../../../i18n/kern';
import { gruppe, suchfeld } from '../../../ui/seite';
import { h } from '../../../ui/dom';
import { icon } from '../../../ui/icons';
import { KULTUREN, kulturHolen, type Kultur, type KulturKategorie } from '../../agronomie';
import { haeufigeKulturen } from '../logik/massnahme';
import { t } from '../texte';
import { blatt, kulturPunkt } from './bausteine';

export const KATEGORIE_REIHENFOLGE: KulturKategorie[] = [
  'getreide', 'mais', 'hackfrucht', 'oelsaat', 'leguminose', 'kunstwiese', 'dauergruen', 'gemuese', 'spezial', 'bff', 'zwischenkultur', 'andere',
];

/** Kulturen, die auf dem Betrieb am häufigsten vorkommen (aus Anbau und Saaten). */
export async function haeufigeKulturenLaden(n = 6): Promise<string[]> {
  const [anbau, massnahmen] = await Promise.all([sammlung('anbau').alle(), sammlung('massnahmen').filtern((m) => m.typ === 'saat')]);
  const codes = [...anbau.map((a) => a.kultur), ...massnahmen.map((m) => (m.details as { kultur?: string }).kultur ?? '')];
  return haeufigeKulturen(codes, n);
}

export interface KulturwahlOptionen {
  titel?: string;
  /** Aktuell gewählte Kultur (bekommt einen Haken). */
  aktuell?: string;
  /** Wird mit dem Code aufgerufen; das Blatt schliesst sich danach selbst. */
  onWahl: (code: string) => void;
  /** Zusätzlicher Knopf, z. B. «Keine Kultur» zum Entfernen. */
  entfernen?: { text: string; fn: () => void };
  /** Zusätzlicher Knopf «Überspringen» (für das Nachtragen mehrerer Jahre). */
  ueberspringen?: { text: string; fn: () => void };
  /** Das Blatt wurde ohne Wahl geschlossen. */
  onAbbruch?: () => void;
}

export async function kulturWaehlen(opt: KulturwahlOptionen): Promise<void> {
  const haeufig = await haeufigeKulturenLaden().catch(() => [] as string[]);
  let suche = '';
  let fertig = false;
  const liste = h('div', { class: 'kulturwahl-liste' });

  const zeile = (k: Kultur) =>
    h('button', {
      class: `zeile zeile-knopf${k.code === opt.aktuell ? ' gewaehlt' : ''}`, 'data-kultur': k.code,
      onClick: () => { fertig = true; b.schliessen(); opt.onWahl(k.code); },
    }, kulturPunkt(k.code), h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, mehrsprachig(k.name))), k.code === opt.aktuell ? icon('haken', 'zeile-icon') : null);

  const zeichnen = () => {
    const q = suche.trim().toLowerCase();
    const passt = (k: Kultur) => !q || mehrsprachig(k.name).toLowerCase().includes(q) || k.name.de.toLowerCase().includes(q);
    const bloecke: HTMLElement[] = [];
    if (!q && haeufig.length) {
      bloecke.push(gruppe(t('haeufigVerwendet'), haeufig.map((c) => zeile(kulturHolen(c)))));
    }
    for (const kat of KATEGORIE_REIHENFOLGE) {
      const ks = KULTUREN.filter((k) => k.kategorie === kat && passt(k));
      if (ks.length) bloecke.push(gruppe(t(`kategorie_${kat}`), ks.map(zeile)));
    }
    if (!bloecke.length) bloecke.push(h('p', { class: 'blatt-info' }, t('keineKultur')));
    liste.replaceChildren(...bloecke);
  };

  const s = suchfeld(tk('suchen'), '', (v) => { suche = v; zeichnen(); });
  zeichnen();
  const b = blatt({
    titel: opt.titel ?? t('kulturWaehlen'),
    gross: true,
    rechts: { text: tk('abbrechen'), fett: false },
    onZu: () => { if (!fertig) opt.onAbbruch?.(); },
    inhalt: [
      h('div', { class: 'such-bereich' }, s.el),
      opt.ueberspringen ? h('div', { class: 'gruppe' }, h('button', { class: 'zeile zeile-knopf akzent', onClick: () => { fertig = true; b.schliessen(); opt.ueberspringen!.fn(); } }, opt.ueberspringen.text)) : null,
      opt.entfernen ? h('div', { class: 'gruppe' }, h('button', { class: 'zeile zeile-knopf gefahr', onClick: () => { fertig = true; b.schliessen(); opt.entfernen!.fn(); } }, opt.entfernen.text)) : null,
      liste,
    ],
  });
}
