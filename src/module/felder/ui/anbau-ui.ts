// Anbau (Fruchtfolge) erfassen: Zeitleisten-Kacheln, Jahresblatt, Formular, «Vorjahre nachtragen».
import { heute } from '../../../kern/datum';
import { sammlung } from '../../../kern/speicher';
import type { Anbau, AnbauArt, Datum, Feld } from '../../../kern/typen';
import { mehrsprachig } from '../../../i18n';
import { tk } from '../../../i18n/kern';
import { h } from '../../../ui/dom';
import { icon } from '../../../ui/icons';
import { gruppe, segmente } from '../../../ui/seite';
import { toast } from '../../../ui/toast';
import { kulturHolen } from '../../agronomie';
import { anbauImJahr, artFuerKultur } from '../logik/anbau';
import { zahlKurz } from '../logik/massnahme';
import { t } from '../texte';
import { blatt, chipAuswahl, fehlerBox, kulturPunkt, neueDomId, textZeile, wertZeile, zahlZeile } from './bausteine';
import { kulturWaehlen } from './kulturwahl';

function datumZeile(label: string, wert: Datum | undefined, onWert: (d: Datum | undefined) => void): HTMLElement {
  const id = neueDomId('d');
  const input = h('input', { id, type: 'date' }) as HTMLInputElement;
  input.value = wert ?? '';
  input.addEventListener('input', () => onWert(input.value || undefined));
  return h('div', { class: 'feld-zeile' }, h('label', { for: id }, label), input);
}

/** Formular für einen Anbau-Eintrag (neu oder bestehend). */
export function anbauBearbeiten(feld: Feld, jahr: number, bestehend?: Anbau, vorgabe?: { kultur?: string; art?: AnbauArt }): void {
  const z = {
    kultur: bestehend?.kultur ?? vorgabe?.kultur,
    art: bestehend?.art ?? vorgabe?.art ?? 'haupt',
    sorte: bestehend?.sorte ?? '',
    saat: bestehend?.saat,
    ernte: bestehend?.ernte,
    ertrag: bestehend?.ertragDtHa,
    ziel: bestehend?.zielertragDtHa,
    mais: bestehend?.maisAnbauform,
    stroh: bestehend?.stroh,
  };
  const fehler = fehlerBox();
  // Zusatzangaben, die nur zu bestimmten Kulturen passen: Mais → Anbauform (KIP-Anbaupausen), Getreide/Raps → Stroh (GRUD Tab. 13).
  const kulturArt = (): 'mais' | 'stroh' | undefined => {
    if (!z.kultur) return undefined;
    const k = kulturHolen(z.kultur);
    if (k.kategorie === 'mais') return 'mais';
    if (k.kategorie === 'getreide' || k.ffGruppe === 'raps') return 'stroh';
    return undefined;
  };
  const maisZeile = h('div', { class: 'feld-zeile verd-zeile' }, h('span', { class: 'feld-label' }, t('maisAnbauform')),
    chipAuswahl<NonNullable<Anbau['maisAnbauform']> | null>(
      (['uebrige', 'maiswiese', 'untersaat', 'mulch_direktsaat'] as const).map((w) => ({ wert: w, name: t(`mais_${w}`) })), z.mais ?? null,
      (w) => { z.mais = w ?? undefined; }, 'verd-chips'));
  const maisHilfe = h('p', { class: 'gruppe-fuss' }, t('maisAnbauformHilfe'));
  const strohZeile = h('div', { class: 'feld-zeile verd-zeile' }, h('span', { class: 'feld-label' }, t('stroh')),
    chipAuswahl<NonNullable<Anbau['stroh']> | null>(
      [{ wert: 'eingearbeitet', name: t('stroh_eingearbeitet') }, { wert: 'abgefuehrt', name: t('stroh_abgefuehrt') }], z.stroh ?? null,
      (w) => { z.stroh = w ?? undefined; }, 'verd-chips'));
  const strohHilfe = h('p', { class: 'gruppe-fuss' }, t('strohHilfe'));
  const zusatzBlock = h('div', { class: 'zusatz-block' }, gruppe(null, [maisZeile, strohZeile]));
  const zusatzFuss = h('div', {}, maisHilfe, strohHilfe);
  const zusatzZeigen = () => {
    const a = kulturArt();
    maisZeile.classList.toggle('versteckt', a !== 'mais');
    maisHilfe.classList.toggle('versteckt', a !== 'mais');
    strohZeile.classList.toggle('versteckt', a !== 'stroh');
    strohHilfe.classList.toggle('versteckt', a !== 'stroh');
    zusatzBlock.classList.toggle('versteckt', !a);
    zusatzFuss.classList.toggle('versteckt', !a);
  };
  const kulturWert = () => (z.kultur ? mehrsprachig(kulturHolen(z.kultur).name) : t('waehlen'));
  const kulturZeile = wertZeile(t('kultur'), kulturWert(), () => {
    void kulturWaehlen({
      aktuell: z.kultur,
      onWahl: (c) => {
        z.kultur = c;
        kulturZeile.wertSetzen(kulturWert());
        kulturZeile.querySelector('.kultur-punkt')?.setAttribute('style', kulturPunkt(c).getAttribute('style') ?? '');
        zusatzZeigen();
      },
    });
  }, kulturPunkt(z.kultur));

  const artSegmente = segmente<AnbauArt>(
    [{ wert: 'haupt', name: t('art_haupt') }, { wert: 'zwischenfutter', name: t('art_zwischenfutter') }, { wert: 'gruenduengung', name: t('art_gruenduengung') }],
    z.art, (a) => { z.art = a; }, t('art'));

  zusatzZeigen();
  const b = blatt({
    titel: `${t('anbauTitel', { jahr })}`,
    gross: true,
    links: { text: tk('abbrechen') },
    rechts: {
      text: tk('speichern'),
      fn: () => {
        if (!z.kultur) { fehler.zeigen(t('kulturFehlt'), kulturZeile); return false; }
        const art = kulturArt();
        const daten = {
          feldId: feld.id, jahr, kultur: z.kultur, art: z.art,
          sorte: z.sorte.trim() || undefined, saat: z.saat, ernte: z.ernte,
          ertragDtHa: z.ertrag, zielertragDtHa: z.ziel,
          maisAnbauform: art === 'mais' ? z.mais : undefined,
          stroh: art === 'stroh' ? z.stroh : undefined,
        };
        void sammlung('anbau').speichern(bestehend ? { ...bestehend, ...daten } : daten);
        return true;
      },
    },
    inhalt: [
      h('p', { class: 'blatt-info' }, `${feld.name} · ${t('erntejahr')} ${jahr}`),
      fehler.el,
      gruppe(null, [kulturZeile, h('div', { class: 'feld-zeile' }, h('span', { class: 'feld-label' }, t('art')), h('div', { class: 'feld-segmente' }, artSegmente))]),
      zusatzBlock,
      zusatzFuss,
      gruppe(null, [
        textZeile(t('sorte'), z.sorte, { onWert: (s) => { z.sorte = s; } }).el,
        datumZeile(t('saat'), z.saat, (d) => { z.saat = d; }),
        datumZeile(t('ernte'), z.ernte, (d) => { z.ernte = d; }),
        zahlZeile(t('ertrag'), z.ertrag, { einheit: 'dt/ha', onWert: (n) => { z.ertrag = n; } }).el,
        zahlZeile(t('zielertrag'), z.ziel, { einheit: 'dt/ha', onWert: (n) => { z.ziel = n; } }).el,
      ]),
      bestehend
        ? h('button', {
            class: 'text-knopf gefahr',
            onClick: () => {
              b.schliessen();
              const id = bestehend.id;
              void sammlung('anbau').loeschen(id);
              toast(tk('geloescht'), { text: tk('rueckgaengig'), fn: () => void sammlung('anbau').wiederherstellen(id) });
            },
          }, t('eintragLoeschen'))
        : null,
    ],
  });
}

/** Schnell: Kultur wählen und sofort als Eintrag des Jahres speichern. */
export function anbauSchnell(feld: Feld, jahr: number, vorhandene: Anbau[]): void {
  const hatHaupt = vorhandene.some((a) => a.art === 'haupt');
  void kulturWaehlen({
    titel: `${jahr}`,
    onWahl: async (code) => {
      let art = artFuerKultur(code);
      if (art === 'haupt' && hatHaupt) art = 'zwischenfutter';
      const neu = await sammlung('anbau').speichern({ feldId: feld.id, jahr, kultur: code, art });
      toast(t('anbauGespeichert', { kultur: mehrsprachig(kulturHolen(code).name), jahr }), {
        text: t('details'),
        fn: () => anbauBearbeiten(feld, jahr, neu),
      });
    },
  });
}

/** Kachel antippen: leeres Jahr → schnell erfassen; sonst Jahresblatt mit allen Einträgen. */
export function jahrOeffnen(feld: Feld, jahr: number, alle: Anbau[]): void {
  const eintraege = anbauImJahr(alle, jahr);
  if (!eintraege.length) return anbauSchnell(feld, jahr, []);

  const zeilen = eintraege.map((a) =>
    h('button', { class: 'zeile zeile-knopf', onClick: () => { b.schliessen(); anbauBearbeiten(feld, jahr, a); } },
      kulturPunkt(a.kultur),
      h('span', { class: 'zeile-text' },
        h('span', { class: 'zeile-titel' }, mehrsprachig(kulturHolen(a.kultur).name)),
        h('span', { class: 'zeile-unter' }, [t(`art_${a.art}`), a.sorte, a.ertragDtHa !== undefined ? `${zahlKurz(a.ertragDtHa)} dt/ha` : undefined].filter(Boolean).join(' · '))),
      icon('weiter', 'zeile-pfeil')));
  const b = blatt({
    titel: t('erntejahrTitel', { jahr }),
    inhalt: [
      h('p', { class: 'blatt-info' }, feld.name),
      gruppe(null, zeilen),
      gruppe(null, [h('button', { class: 'zeile zeile-knopf akzent', onClick: () => { b.schliessen(); weitereKultur(feld, jahr, eintraege); } }, `＋  ${t('weitereKultur')}`)]),
    ],
  });
}

function weitereKultur(feld: Feld, jahr: number, vorhandene: Anbau[]): void {
  void kulturWaehlen({
    titel: t('weitereKultur'),
    onWahl: (code) => {
      const art = artFuerKultur(code);
      anbauBearbeiten(feld, jahr, undefined, { kultur: code, art: art === 'haupt' && vorhandene.some((a) => a.art === 'haupt') ? 'zwischenfutter' : art });
    },
  });
}

/** Jahre ohne Eintrag (letzte 5 vor dem laufenden Jahr, neueste zuerst). */
export function fehlendeVorjahre(alle: Anbau[], aktuellesJahr = Number(heute().slice(0, 4)), anzahl = 5): number[] {
  const l: number[] = [];
  for (let j = aktuellesJahr - 1; j >= aktuellesJahr - anzahl; j--) if (!alle.some((a) => a.jahr === j)) l.push(j);
  return l;
}

/** «Vorjahre nachtragen»: Jahr für Jahr nur die Kultur antippen. */
export async function vorjahreNachtragen(feld: Feld): Promise<void> {
  const alle = (await sammlung('anbau').alle()).filter((a) => a.feldId === feld.id);
  const jahre = fehlendeVorjahre(alle);
  if (!jahre.length) { toast(t('vorjahreVollstaendig')); return; }
  let gespeichert = 0;
  for (const jahr of jahre) {
    const weiter = await new Promise<'weiter' | 'ende'>((ok) => {
      void kulturWaehlen({
        titel: t('vorjahrWelche', { jahr }),
        onWahl: async (code) => {
          await sammlung('anbau').speichern({ feldId: feld.id, jahr, kultur: code, art: artFuerKultur(code) });
          gespeichert++;
          ok('weiter');
        },
        ueberspringen: { text: t('ueberspringen', { jahr }), fn: () => ok('weiter') },
        onAbbruch: () => ok('ende'),
      });
    });
    if (weiter === 'ende') break;
  }
  if (gespeichert) toast(t('vorjahreGespeichert', { n: gespeichert }));
}
