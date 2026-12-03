// Kleine Formular-Bausteine im Stil der App (.feld-zeile). Jede Funktion liefert die Zeile und eine Lesefunktion.
import { h } from '../../ui/dom';
import { schalter, segmente } from '../../ui/seite';

export interface Feld<T> {
  el: HTMLElement;
  wert(): T;
  setzen(w: T): void;
  /** Eingabefeld (für Fokus und Ereignisse). */
  input?: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
}

let laufnummer = 0;
const neueId = (p: string) => `${p}-${++laufnummer}`;

export function feldText(label: string, wert = '', opt: { platzhalter?: string; vorschlaege?: string[]; inputmode?: string; autocapitalize?: string; mehrzeilig?: boolean } = {}): Feld<string> {
  const id = neueId('f');
  const liste = opt.vorschlaege?.length ? neueId('dl') : undefined;
  const input = (opt.mehrzeilig ? h('textarea', { id, rows: 3, placeholder: opt.platzhalter ?? '' }) : h('input', {
    id, type: 'text', placeholder: opt.platzhalter ?? '', list: liste, inputmode: opt.inputmode, autocapitalize: opt.autocapitalize ?? 'sentences', autocomplete: 'off', enterkeyhint: 'next',
  })) as HTMLInputElement;
  input.value = wert;
  const el = h('div', { class: 'feld-zeile' }, h('label', { for: id }, label), input,
    liste ? h('datalist', { id: liste }, opt.vorschlaege!.map((v) => h('option', { value: v }))) : null);
  return { el, input, wert: () => input.value.trim(), setzen: (w) => { input.value = w; } };
}

export function feldDatum(label: string, wert: string): Feld<string> {
  const id = neueId('f');
  const input = h('input', { id, type: 'date' }) as HTMLInputElement;
  input.value = wert;
  const el = h('div', { class: 'feld-zeile' }, h('label', { for: id }, label), input);
  return { el, input, wert: () => input.value, setzen: (w) => { input.value = w; } };
}

export function feldZahl(label: string, wert: number | undefined, opt: { einheit?: string; schritt?: string; min?: number; platzhalter?: string } = {}): Feld<number | undefined> {
  const id = neueId('f');
  const input = h('input', { id, type: 'number', inputmode: 'decimal', step: opt.schritt ?? 'any', min: opt.min ?? 0, placeholder: opt.platzhalter ?? '' }) as HTMLInputElement;
  input.value = wert === undefined ? '' : String(wert);
  const el = h('div', { class: 'feld-zeile' }, h('label', { for: id }, label), input, opt.einheit ? h('span', { class: 'einheit' }, opt.einheit) : null);
  return {
    el, input,
    wert: () => (input.value === '' || Number.isNaN(Number(input.value)) ? undefined : Number(input.value)),
    setzen: (w) => { input.value = w === undefined ? '' : String(w); },
  };
}

export function feldAuswahl<T extends string>(label: string, optionen: { wert: T; name: string }[], wert: T): Feld<T> {
  const id = neueId('f');
  const sel = h('select', { id }, optionen.map((o) => h('option', { value: o.wert }, o.name))) as HTMLSelectElement;
  sel.value = wert;
  const el = h('div', { class: 'feld-zeile' }, h('label', { for: id }, label), sel);
  return { el, input: sel, wert: () => sel.value as T, setzen: (w) => { sel.value = w; } };
}

export function feldSchalter(label: string, an: boolean, onWechsel?: (an: boolean) => void): Feld<boolean> {
  const s = schalter(an, (a) => onWechsel?.(a), label) as HTMLInputElement;
  const el = h('div', { class: 'feld-zeile' }, h('span', { class: 'feld-label' }, label), h('span', { style: 'flex:1' }), s);
  return { el, input: s, wert: () => s.checked, setzen: (w) => { s.checked = w; } };
}

export function feldSegmente<T extends string>(label: string, werte: { wert: T; name: string }[], aktiv: T, onWahl?: (w: T) => void): Feld<T> {
  let aktuell = aktiv;
  const el = h('div', { class: 'feld-zeile st-segmente-zeile' }, h('span', { class: 'feld-label' }, label),
    segmente(werte, aktiv, (w) => { aktuell = w; onWahl?.(w); }, label));
  return { el, wert: () => aktuell, setzen: (w) => { aktuell = w; } };
}

/** Zeile mit Text, z. B. Hinweis oder Fehler. */
export const hinweisZeile = (text: string, klasse = '') => h('p', { class: `st-hinweis ${klasse}` }, text);

/**
 * Sichtbare Fehlermeldung: Das Element gehört in den festen Fuss neben «Speichern» (dort ist es immer im Bild). Das betroffene
 * Feld wird in die Mitte gescrollt, rot markiert und bekommt den Fokus – sonst tippt man wiederholt auf «Speichern», ohne den Grund zu sehen.
 */
export function fehlerAnzeige(): { el: HTMLElement; zeigen(text: string, feld?: HTMLElement | null): void; verbergen(): void } {
  const el = h('p', { class: 'st-fehler', role: 'alert', hidden: true });
  const reihe = (feld: HTMLElement) => feld.closest('.feld-zeile');
  return {
    el,
    zeigen(text, feld) {
      el.textContent = text;
      el.hidden = false;
      if (!feld) return;
      reihe(feld)?.classList.add('fehlerhaft');
      feld.scrollIntoView({ block: 'center', behavior: 'smooth' });
      feld.focus({ preventScroll: true });
      feld.addEventListener('input', () => reihe(feld)?.classList.remove('fehlerhaft'), { once: true });
    },
    verbergen() {
      el.hidden = true;
      el.textContent = '';
    },
  };
}
