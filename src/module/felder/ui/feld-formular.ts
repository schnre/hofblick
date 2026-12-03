// Feld anlegen (von Hand) und bearbeiten; Bodenprobe erfassen.
import { heute, jahrVon } from '../../../kern/datum';
import { sammlung } from '../../../kern/speicher';
import type { Bodenprobe, Datum, Feld, Versorgungsklasse } from '../../../kern/typen';
import { navigieren } from '../../../app/registry';
import { tk } from '../../../i18n/kern';
import { h } from '../../../ui/dom';
import { gruppe, schalter, segmente } from '../../../ui/seite';
import { toast } from '../../../ui/toast';
import { anbauImJahr } from '../logik/anbau';
import {
  arenZuEingabe, eingabeZuAren, intensitaetFuerNutzungen, istGruenlandFeld, NUTZUNGSARTEN, NUTZUNGSINTENSITAETEN, nutzungenLesen,
  type FlaechenEinheit, FELDTYP_REIHENFOLGE,
} from '../logik/feld';
import { t } from '../texte';
import { blatt, fehlerBox, haken, neueDomId, textZeile, zahlZeile } from './bausteine';

function auswahlZeile<T extends string>(label: string, werte: { wert: T; name: string }[], aktuell: T | undefined, onWert: (w: T | undefined) => void): HTMLElement {
  const id = neueDomId('s');
  const sel = h('select', { id }, h('option', { value: '' }, '–'), werte.map((w) => h('option', { value: w.wert }, w.name))) as HTMLSelectElement;
  sel.value = aktuell ?? '';
  sel.addEventListener('change', () => onWert((sel.value || undefined) as T | undefined));
  return h('div', { class: 'feld-zeile' }, h('label', { for: id }, label), sel);
}

const BODENARTEN: NonNullable<Feld['bodenart']>[] = ['sand', 'lehmiger_sand', 'sandiger_lehm', 'lehm', 'toniger_lehm', 'ton', 'humus', 'unbekannt'];
const GRUENDIGKEITEN: NonNullable<Feld['gruendigkeit']>[] = ['flach', 'mittel', 'tief'];

/** Feld von Hand anlegen: Name, Fläche (a oder ha), Typ. */
export function feldAnlegen(): void {
  const z = { name: '', flaeche: undefined as number | undefined, einheit: 'ha' as FlaechenEinheit, typ: 'acker' as Feld['typ'] };
  const flaecheZeile = zahlZeile(t('flaeche'), undefined, { einheit: 'ha', onWert: (n) => { z.flaeche = n; } });
  const einheitSeg = segmente<FlaechenEinheit>([{ wert: 'a', name: t('einheitAren') }, { wert: 'ha', name: 'ha' }], z.einheit, (e) => { z.einheit = e; flaecheZeile.einheitEl.textContent = e === 'ha' ? 'ha' : 'a'; }, t('flaecheEinheit'));
  const typSel = auswahlZeile(t('typ'), FELDTYP_REIHENFOLGE.map((x) => ({ wert: x, name: t(`feldtyp_${x}`) })), z.typ, (w) => { if (w) z.typ = w; });
  (typSel.querySelector('option[value=""]') as HTMLElement).remove();
  const nameZeile = textZeile(t('name'), '', { platzhalter: t('namePlatzhalter'), onWert: (v) => { z.name = v; } });
  const fehler = fehlerBox();
  const b = blatt({
    titel: t('feldAnlegen'),
    links: { text: tk('abbrechen') },
    rechts: {
      text: tk('speichern'),
      fn: () => {
        if (!z.name.trim()) { fehler.zeigen(t('nameFehlt'), nameZeile.input); return false; }
        if (!z.flaeche || z.flaeche <= 0) { fehler.zeigen(t('flaecheFehlt'), flaecheZeile.input); return false; }
        void sammlung('felder').speichern({ name: z.name.trim(), flaecheAren: eingabeZuAren(z.flaeche, z.einheit), herkunft: 'gezeichnet', typ: z.typ, aktiv: true })
          .then((f) => navigieren('feld', f.id));
        return true;
      },
    },
    inhalt: [
      fehler.el,
      gruppe(null, [nameZeile.el, flaecheZeile.el, h('div', { class: 'feld-zeile' }, h('span', { class: 'feld-label' }, t('flaecheEinheit')), h('div', { class: 'feld-segmente' }, einheitSeg)), typSel]),
    ],
  });
  setTimeout(() => (b.koerper.querySelector('input') as HTMLElement | null)?.focus(), 380);
}

/** Auswahl der Nutzungsintensität: je Stufe eine Zeile mit einzeiliger Erklärung. */
function intensitaetWahl(aktuell: Feld['nutzungsintensitaet'], onWahl: (w: Feld['nutzungsintensitaet']) => void): HTMLElement {
  const el = h('div', { class: 'intensitaet-wahl', role: 'radiogroup', 'aria-label': t('nutzungsintensitaet') });
  const zeilen = NUTZUNGSINTENSITAETEN.map((stufe) => {
    const zeile = h('button', {
      type: 'button', class: 'zeile zeile-knopf intensitaet-zeile', role: 'radio', 'data-stufe': stufe,
      onClick: () => {
        const an = aktuell === stufe;
        aktuell = an ? undefined : stufe;
        onWahl(aktuell);
        zeichnen();
      },
    });
    return { stufe, zeile };
  });
  const zeichnen = () => {
    for (const { stufe, zeile } of zeilen) {
      const an = aktuell === stufe;
      zeile.classList.toggle('gewaehlt', an);
      zeile.setAttribute('aria-checked', String(an));
      zeile.replaceChildren(
        h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, t(`intensitaet_${stufe}`)), h('span', { class: 'zeile-unter' }, t(`intensitaetHilfe_${stufe}`))),
        haken(an));
    }
  };
  zeichnen();
  el.append(...zeilen.map((x) => x.zeile));
  return el;
}

/** Feld bearbeiten. */
export async function feldBearbeiten(feld: Feld): Promise<void> {
  const z = { ...feld };
  const anbauJetzt = anbauImJahr(await sammlung('anbau').filtern((a) => a.feldId === feld.id), jahrVon(heute()));
  const flaecheZeile = zahlZeile(t('flaeche'), arenZuEingabe(feld.flaecheAren, 'a'), { einheit: 'a', onWert: (n) => { if (n !== undefined) z.flaecheAren = n; } });
  const nameZeile = textZeile(t('name'), z.name, { onWert: (v) => { z.name = v; } });
  const fehler = fehlerBox();

  // Grünland: nur sichtbar, wenn das Feld Grünland ist (Typ oder Kunstwiese im laufenden Jahr).
  const nutzungHinweis = h('p', { class: 'gruppe-fuss' });
  const hinweisZeigen = () => {
    const v = intensitaetFuerNutzungen(z.nutzungenProJahr ?? 0);
    nutzungHinweis.textContent = v && v !== z.nutzungsintensitaet && z.nutzungenProJahr ? t('nutzungVorschlag', { n: z.nutzungenProJahr, stufe: t(`intensitaet_${v}`) }) : t('nutzungHilfe');
  };
  const artSeg = segmente<NonNullable<Feld['nutzungsart']> | ''>(
    [{ wert: '', name: '–' }, ...NUTZUNGSARTEN.map((a) => ({ wert: a, name: t(`nutzungsart_${a}`) }))], z.nutzungsart ?? '',
    (w) => { z.nutzungsart = w || undefined; }, t('nutzungsart'));
  const nutzungenZeile = zahlZeile(t('nutzungenProJahr'), z.nutzungenProJahr, { einheit: t('proJahr'), platzhalter: '2', onWert: (n) => { z.nutzungenProJahr = nutzungenLesen(n); hinweisZeigen(); } });
  nutzungenZeile.input.inputMode = 'numeric';
  const intensitaet = intensitaetWahl(z.nutzungsintensitaet, (w) => { z.nutzungsintensitaet = w; hinweisZeigen(); });
  hinweisZeigen();
  const gruenlandBlock = h('div', { class: 'gruenland-block' },
    gruppe(t('nutzung'), [
      h('div', { class: 'feld-zeile mehrzeilig' }, h('label', {}, t('nutzungsart')), h('div', { class: 'feld-segmente voll' }, artSeg)),
      nutzungenZeile.el,
    ]),
    h('h3', { class: 'gruppe-titel' }, t('nutzungsintensitaet')),
    gruppe(null, [intensitaet], undefined),
    nutzungHinweis);
  const gruenlandPruefen = () => gruenlandBlock.classList.toggle('versteckt', !istGruenlandFeld(z.typ, anbauJetzt));

  const typZeile = auswahlZeile(t('typ'), FELDTYP_REIHENFOLGE.map((x) => ({ wert: x, name: t(`feldtyp_${x}`) })), z.typ, (w) => { if (w) z.typ = w; gruenlandPruefen(); });
  gruenlandPruefen();

  blatt({
    titel: t('feldBearbeiten'),
    gross: true,
    links: { text: tk('abbrechen') },
    rechts: {
      text: tk('speichern'),
      fn: () => {
        if (!z.name.trim()) { fehler.zeigen(t('nameFehlt'), nameZeile.input); return false; }
        if (!(z.flaecheAren > 0)) { fehler.zeigen(t('flaecheFehlt'), flaecheZeile.input); return false; }
        void sammlung('felder').speichern({ ...z, name: z.name.trim(), notiz: z.notiz?.trim() || undefined });
        return true;
      },
    },
    inhalt: [
      fehler.el,
      gruppe(null, [nameZeile.el, flaecheZeile.el, typZeile]),
      gruenlandBlock,
      gruppe(null, [
        auswahlZeile(t('bodenart'), BODENARTEN.map((x) => ({ wert: x, name: t(`bodenart_${x}`) })), z.bodenart, (w) => { z.bodenart = w; }),
        auswahlZeile(t('gruendigkeit'), GRUENDIGKEITEN.map((x) => ({ wert: x, name: t(`gruendigkeit_${x}`) })), z.gruendigkeit, (w) => { z.gruendigkeit = w; }),
        zahlZeile(t('hangneigung'), z.hangneigungProzent, { einheit: '%', onWert: (n) => { z.hangneigungProzent = n; } }).el,
      ]),
      gruppe(null, [
        h('div', { class: 'feld-zeile' }, h('span', { class: 'feld-label' }, t('aktiv')), h('span', { class: 'feld-rechts' }, schalter(z.aktiv, (an) => { z.aktiv = an; }, t('aktiv')))),
      ], t('aktivHilfe')),
      gruppe(null, [textZeile(t('notiz'), z.notiz ?? '', { mehrzeilig: true, onWert: (v) => { z.notiz = v; } }).el]),
    ],
  });
}

// ------------------------------------------------------------------ Bodenprobe

const KLASSEN: (Versorgungsklasse | null)[] = [null, 'A', 'B', 'C', 'D', 'E'];

export function bodenprobeBearbeiten(feld: Feld, bestehend?: Bodenprobe): void {
  const z: { datum: Datum; labor: string; ph?: number; humus?: number; ton?: number; p?: number; k?: number; mg?: number; kp: Versorgungsklasse | null; kk: Versorgungsklasse | null; km: Versorgungsklasse | null } = {
    datum: bestehend?.datum ?? heute(), labor: bestehend?.labor ?? '', ph: bestehend?.ph, humus: bestehend?.humusProzent, ton: bestehend?.tonProzent,
    p: bestehend?.p, k: bestehend?.k, mg: bestehend?.mg, kp: bestehend?.klasseP ?? null, kk: bestehend?.klasseK ?? null, km: bestehend?.klasseMg ?? null,
  };
  const datumId = neueDomId('d');
  const datumEl = h('input', { id: datumId, type: 'date' }) as HTMLInputElement;
  datumEl.value = z.datum;
  datumEl.addEventListener('input', () => { if (datumEl.value) z.datum = datumEl.value; });
  const klasse = (label: string, aktuell: Versorgungsklasse | null, set: (k: Versorgungsklasse | null) => void) =>
    h('div', { class: 'feld-zeile klasse-zeile' }, h('span', { class: 'feld-label' }, label),
      h('div', { class: 'feld-segmente' }, segmente<Versorgungsklasse | ''>(KLASSEN.map((k) => ({ wert: k ?? '', name: k ?? '–' })), aktuell ?? '', (k) => set(k || null), label)));

  const b = blatt({
    titel: bestehend ? t('bodenprobeBearbeiten') : t('bodenprobeErfassen'),
    gross: true,
    links: { text: tk('abbrechen') },
    rechts: {
      text: tk('speichern'),
      fn: () => {
        const daten = {
          feldId: feld.id, datum: z.datum, labor: z.labor.trim() || undefined, ph: z.ph, humusProzent: z.humus, tonProzent: z.ton,
          p: z.p, k: z.k, mg: z.mg, klasseP: z.kp ?? undefined, klasseK: z.kk ?? undefined, klasseMg: z.km ?? undefined,
        };
        void sammlung('bodenproben').speichern(bestehend ? { ...bestehend, ...daten } : daten);
        return true;
      },
    },
    inhalt: [
      h('p', { class: 'blatt-info' }, feld.name),
      gruppe(null, [h('div', { class: 'feld-zeile' }, h('label', { for: datumId }, t('datum')), datumEl), textZeile(t('labor'), z.labor, { onWert: (v) => { z.labor = v; } }).el]),
      gruppe(t('messwerte'), [
        zahlZeile('pH', z.ph, { onWert: (n) => { z.ph = n; } }).el,
        zahlZeile(t('humus'), z.humus, { einheit: '%', onWert: (n) => { z.humus = n; } }).el,
        zahlZeile(t('ton'), z.ton, { einheit: '%', onWert: (n) => { z.ton = n; } }).el,
        zahlZeile(t('phosphor'), z.p, { onWert: (n) => { z.p = n; } }).el,
        zahlZeile(t('kalium'), z.k, { onWert: (n) => { z.k = n; } }).el,
        zahlZeile(t('magnesium'), z.mg, { onWert: (n) => { z.mg = n; } }).el,
      ]),
      gruppe(t('versorgung'), [
        klasse(t('phosphor'), z.kp, (k) => { z.kp = k; }),
        klasse(t('kalium'), z.kk, (k) => { z.kk = k; }),
        klasse(t('magnesium'), z.km, (k) => { z.km = k; }),
      ], t('klassenHilfe')),
      bestehend
        ? h('button', {
            class: 'text-knopf gefahr',
            onClick: () => {
              b.schliessen();
              const id = bestehend.id;
              void sammlung('bodenproben').loeschen(id);
              toast(tk('geloescht'), { text: tk('rueckgaengig'), fn: () => void sammlung('bodenproben').wiederherstellen(id) });
            },
          }, t('eintragLoeschen'))
        : null,
    ],
  });
}
