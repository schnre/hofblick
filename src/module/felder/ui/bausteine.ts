// Kleine Bausteine, die mehrere Ansichten des Felder-Moduls teilen.
import { blattOeffnen, type BlattOptionen, type OffenesBlatt } from '../../../ui/blatt';
import { h, type Kind } from '../../../ui/dom';
import { icon } from '../../../ui/icons';
import { zahlLesen } from '../logik/feld';
import { t } from '../texte';
import { kulturFarbe } from '../../agronomie';

let zaehler = 0;
export const neueDomId = (präfix = 'f') => `${präfix}${++zaehler}`;

/** Wie blattOeffnen, hält aber die Seite gesperrt, solange noch ein anderes Blatt offen ist (verschachtelte Blätter). */
export function blatt(opt: BlattOptionen): OffenesBlatt {
  const vorher = opt.onZu;
  return blattOeffnen({
    ...opt,
    onZu: () => {
      vorher?.();
      setTimeout(() => {
        if (document.querySelector('.modal-huelle.offen')) document.documentElement.classList.add('modal-aktiv');
      }, 0);
    },
  });
}

export function kulturPunkt(code: string | undefined): HTMLElement {
  return h('span', { class: 'kultur-punkt', style: `--kultur:${code ? kulturFarbe(code) : '#9e9e9e'}` });
}

export function entprellen(fn: () => void, ms = 60): () => void {
  let t: ReturnType<typeof setTimeout> | undefined;
  return () => {
    clearTimeout(t);
    t = setTimeout(fn, ms);
  };
}

/** Zeile mit Beschriftung links und Zahleneingabe rechts. */
export function zahlZeile(
  label: string,
  wert: number | undefined,
  opt: { einheit?: Kind; platzhalter?: string; onWert: (n: number | undefined) => void },
): { el: HTMLElement; input: HTMLInputElement; setzen: (n: number | undefined) => void; einheitEl: HTMLElement } {
  const id = neueDomId('z');
  const input = h('input', { id, type: 'text', inputmode: 'decimal', autocomplete: 'off', class: 'zahl', placeholder: opt.platzhalter ?? '0' }) as HTMLInputElement;
  const setzen = (n: number | undefined) => {
    input.value = n === undefined ? '' : String(n);
  };
  setzen(wert);
  input.addEventListener('input', () => opt.onWert(zahlLesen(input.value)));
  input.addEventListener('focus', () => input.select());
  const einheitEl = h('span', { class: 'einheit' }, opt.einheit ?? null);
  return { el: h('div', { class: 'feld-zeile' }, h('label', { for: id }, label), input, einheitEl), input, setzen, einheitEl };
}

/** Zeile mit Beschriftung links und Texteingabe rechts (optional mit Vorschlagsliste). */
export function textZeile(
  label: string,
  wert: string | undefined,
  opt: { platzhalter?: string; vorschlaege?: string[]; onWert: (s: string) => void; mehrzeilig?: boolean; links?: boolean },
): { el: HTMLElement; input: HTMLInputElement | HTMLTextAreaElement; setzen: (s: string) => void } {
  const id = neueDomId('t');
  const input = (opt.mehrzeilig
    ? h('textarea', { id, rows: 3, placeholder: opt.platzhalter ?? '' })
    : h('input', { id, type: 'text', autocomplete: 'off', placeholder: opt.platzhalter ?? '', list: opt.vorschlaege?.length ? `${id}-liste` : undefined })) as HTMLInputElement | HTMLTextAreaElement;
  input.value = wert ?? '';
  input.addEventListener('input', () => opt.onWert(input.value));
  const liste = opt.vorschlaege?.length ? h('datalist', { id: `${id}-liste` }, opt.vorschlaege.map((v) => h('option', { value: v }))) : null;
  return {
    el: h('div', { class: `feld-zeile${opt.mehrzeilig ? ' mehrzeilig' : ''}` }, h('label', { for: id }, label), input, liste),
    input,
    setzen: (s) => { input.value = s; },
  };
}

/** Tippzeile: Beschriftung links, Wert und Pfeil rechts. */
export function wertZeile(label: string, wert: Kind, onTipp: () => void, vorne?: Kind): HTMLElement & { wertSetzen(w: Kind): void } {
  const wertEl = h('span', { class: 'zeile-wert' }, wert);
  const el = h('button', { class: 'zeile zeile-knopf wert-zeile', onClick: onTipp },
    vorne ?? null, h('span', { class: 'zeile-titel' }, label), wertEl, icon('weiter', 'zeile-pfeil')) as unknown as HTMLElement & { wertSetzen(w: Kind): void };
  el.wertSetzen = (w) => {
    wertEl.replaceChildren(...(w === null || w === undefined || w === false ? [] : [w instanceof Node ? w : document.createTextNode(String(w))]));
  };
  return el;
}

/** Eine Reihe grosser Auswahlknöpfe (Chips); `null` als Wert = nichts gewählt. */
export function chipAuswahl<T extends string | number | null>(
  werte: { wert: T; name: string }[],
  aktiv: T,
  onWahl: (w: T) => void,
  klasse = '',
): HTMLElement {
  const el = h('div', { class: `chip-wolke gross ${klasse}`, role: 'radiogroup' });
  const knoepfe = werte.map((w) => {
    const b = h('button', {
      type: 'button', class: `chip${w.wert === aktiv ? ' aktiv' : ''}`, role: 'radio', 'aria-checked': String(w.wert === aktiv),
      onClick: () => {
        for (const k of knoepfe) { k.classList.remove('aktiv'); k.setAttribute('aria-checked', 'false'); }
        b.classList.add('aktiv');
        b.setAttribute('aria-checked', 'true');
        onWahl(w.wert);
      },
    }, w.name);
    return b;
  });
  el.append(...knoepfe);
  return el;
}

/** Runder Haken für Mehrfachauswahl. */
export function haken(an: boolean): HTMLElement {
  return h('span', { class: `haken${an ? ' an' : ''}`, 'aria-hidden': 'true' }, an ? icon('haken') : null);
}

/** «1 Feld» / «3 Felder». */
export const felderText = (n: number): string => (n === 1 ? t('einFeld') : t('felderAnzahl', { n }));

/**
 * Sichtbare Fehlermeldung in Formularen: Text in einem roten Kasten (role=alert), das betroffene Feld wird in die
 * Mitte gescrollt und bekommt den Fokus. Ein Toast allein reicht nicht – er ist schnell weg und überdeckt den Knopf.
 */
export function fehlerBox(): { el: HTMLElement; zeigen(text: string, feld?: HTMLElement | null): void; verbergen(): void } {
  const el = h('p', { class: 'form-fehler', role: 'alert', hidden: true });
  return {
    el,
    zeigen(text, feld) {
      el.textContent = text;
      el.hidden = false;
      const ziel = feld ?? el;
      ziel.scrollIntoView({ block: 'center', behavior: 'smooth' });
      if (feld) {
        feld.classList.add('fehlerhaft');
        feld.closest('.feld-zeile, .zeile')?.classList.add('fehlerhaft');
        feld.focus({ preventScroll: true });
        feld.addEventListener('input', () => { feld.closest('.feld-zeile, .zeile')?.classList.remove('fehlerhaft'); feld.classList.remove('fehlerhaft'); }, { once: true });
      }
    },
    verbergen() {
      el.hidden = true;
      el.textContent = '';
    },
  };
}
