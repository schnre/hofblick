// Milch-Schnellerfassung: alle laktierenden Kühe untereinander, ein Zahlenfeld je Kuh.
// Mit der Eingabetaste springt der Cursor zur nächsten Kuh.
import { heute as heuteDatum } from '../../kern/datum';
import type { Datum } from '../../kern/typen';
import { blattOeffnen } from '../../ui/blatt';
import { h, leeren } from '../../ui/dom';
import { toast } from '../../ui/toast';
import { tagesmengen, standLaden } from './daten';
import { ohrmarkeKurz, tierSortKey } from './ohrmarke';
import { tierTitel } from './anzeige';
import { feldDatum } from './formular';
import { zahl } from '../../kern/einheiten';
import { milchErfassen } from './tierereignis';
import { t } from './texte';

export async function milchErfassenOeffnen(opt: { onImport?: () => void } = {}): Promise<void> {
  const stand = await standLaden();
  const kuehe = stand.tiere.filter((x) => x.status === 'aktiv' && x.gruppe === 'laktierend').sort((a, b) => tierSortKey(a).localeCompare(tierSortKey(b), 'de-CH'));
  const heute = heuteDatum();
  const mengen = tagesmengen(stand.milch);
  const datum = feldDatum(t('datum'), heute);
  const eingaben = new Map<string, HTMLInputElement>();
  const zaehler = h('p', { class: 'blatt-info st-zaehler' });
  const liste = h('div', { class: 'gruppe' });
  const speichern = h('button', { class: 'knopf-primaer st-speichern', type: 'button' }, t('speichern')) as HTMLButtonElement;

  const zaehlen = () => {
    const n = [...eingaben.values()].filter((i) => i.value !== '').length;
    zaehler.textContent = t('milchErfasst', { n, m: kuehe.length });
  };
  const letzteMenge = (tierId: string, bis: Datum) => [...mengen].reverse().find((m) => m.tierId === tierId && m.datum < bis);
  const fuellen = () => {
    leeren(liste);
    eingaben.clear();
    const d = datum.wert() || heute;
    kuehe.forEach((k, i) => {
      const vorh = mengen.find((m) => m.tierId === k.id && m.datum === d);
      const frueher = letzteMenge(k.id, d);
      const input = h('input', {
        type: 'number', inputmode: 'decimal', step: '0.1', min: 0, class: 'st-milch-eingabe', 'aria-label': tierTitel(k), enterkeyhint: i === kuehe.length - 1 ? 'done' : 'next', placeholder: '–',
      }) as HTMLInputElement;
      if (vorh) input.value = String(vorh.mengeKg);
      input.addEventListener('input', zaehlen);
      input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const naechste = eingaben.get(kuehe[i + 1]?.id ?? '');
        if (naechste) {
          naechste.focus();
          naechste.select();
        } else speichern.focus();
      });
      input.addEventListener('focus', () => input.select());
      eingaben.set(k.id, input);
      liste.append(h('label', { class: 'zeile st-milchzeile' },
        h('span', { class: 'zeile-text' },
          h('span', { class: 'zeile-titel' }, tierTitel(k)),
          h('span', { class: 'zeile-unter' }, [ohrmarkeKurz(k.ohrmarke), frueher ? t('milchZuletzt', { n: zahl(frueher.mengeKg, 1) }) : ''].filter(Boolean).join(' · '))),
        input, h('span', { class: 'einheit' }, t('milchKg'))));
    });
    zaehlen();
  };
  datum.input?.addEventListener('change', fuellen);
  fuellen();

  const inhalt = kuehe.length
    ? [h('p', { class: 'blatt-info' }, t('milchHinweis')), h('div', { class: 'gruppe' }, datum.el), zaehler, liste, h('div', { class: 'st-fuss' }, speichern),
      opt.onImport ? h('button', { class: 'text-knopf st-link', type: 'button', onClick: () => { blatt.schliessen(); opt.onImport!(); } }, t('milchImportLink')) : null]
    : [h('p', { class: 'st-hinweis' }, t('milchKeineKuehe'))];
  const blatt = blattOeffnen({ titel: t('milchErfassenTitel'), inhalt, links: { text: t('abbrechen') }, rechts: null, gross: true });
  setTimeout(() => eingaben.values().next().value?.focus(), 400);

  speichern.addEventListener('click', async () => {
    const liste2 = [...eingaben.entries()].filter(([, i]) => i.value !== '' && !Number.isNaN(Number(i.value))).map(([tierId, i]) => ({ tierId, mengeKg: Number(i.value) }));
    if (!liste2.length) {
      blatt.schliessen();
      return;
    }
    speichern.disabled = true;
    const aenderung = await milchErfassen(liste2, datum.wert() || heute);
    blatt.schliessen();
    toast(t('milchGespeichert', { n: liste2.length }), { text: t('rueckgaengig'), fn: () => void aenderung.rueckgaengig().then(() => toast(t('rueckgaengigGemacht'))) });
  });
}
