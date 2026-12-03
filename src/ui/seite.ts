// Seitengerüst im iOS-Stil: Navigationsleiste mit kleinem Titel, der erscheint,
// sobald der grosse Titel aus dem Bild gescrollt ist.
import { tk } from '../i18n/kern';
import { h, type Kind } from './dom';

export interface Seite {
  el: HTMLElement;
  inhalt: HTMLElement;
  navbar: HTMLElement;
  titelSetzen(t: string): void;
}

export function seite(titel: string, opt: { links?: Kind; rechts?: Kind[]; untertitel?: Kind; klasse?: string } = {}): Seite {
  const kleinerTitel = h('div', { class: 'navbar-titel' }, titel);
  const navbar = h('header', { class: 'navbar' },
    h('div', { class: 'navbar-links' }, opt.links ?? null),
    kleinerTitel,
    h('div', { class: 'navbar-rechts' }, opt.rechts ?? []),
  );
  const grosserTitel = h('h1', { class: 'grosstitel' }, titel);
  const inhalt = h('div', { class: 'seite-inhalt' });
  const el = h('section', { class: `seite ${opt.klasse ?? ''}` }, navbar,
    h('div', { class: 'titelblock' }, grosserTitel, opt.untertitel ?? null), inhalt);

  const io = new IntersectionObserver(([e]) => {
    navbar.classList.toggle('kompakt', !e.isIntersecting);
  }, { rootMargin: '-52px 0px 0px 0px', threshold: 0 });
  io.observe(grosserTitel);

  return {
    el, inhalt, navbar,
    titelSetzen(t: string) {
      kleinerTitel.textContent = t;
      grosserTitel.textContent = t;
    },
  };
}

/** Gruppierte Liste (inset grouped) mit optionalem Titel und Fussnote. */
export function gruppe(titel: Kind, zeilen: Kind[], fuss?: Kind, klasse = ''): HTMLElement {
  return h('div', { class: `gruppe-block ${klasse}` },
    titel ? h('h3', { class: 'gruppe-titel' }, titel) : null,
    h('div', { class: 'gruppe' }, zeilen),
    fuss ? h('p', { class: 'gruppe-fuss' }, fuss) : null);
}

/** Segmentierte Auswahl (UISegmentedControl). */
export function segmente<T extends string | number | null>(
  werte: { wert: T; name: string }[], aktiv: T, onWahl: (w: T) => void, label = '',
): HTMLElement {
  const el = h('div', { class: 'segmente', role: 'radiogroup', 'aria-label': label });
  const knoepfe = werte.map((w) => {
    const b = h('button', {
      class: `segment${w.wert === aktiv ? ' aktiv' : ''}`, role: 'radio', 'aria-checked': String(w.wert === aktiv),
      onClick: () => {
        for (const k of knoepfe) {
          k.classList.remove('aktiv');
          k.setAttribute('aria-checked', 'false');
        }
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

/** Schalter (UISwitch). */
export function schalter(an: boolean, onWechsel: (an: boolean) => void, label: string): HTMLElement {
  const input = h('input', { type: 'checkbox', role: 'switch', 'aria-label': label, class: 'schalter' }) as HTMLInputElement;
  input.checked = an;
  input.addEventListener('change', () => onWechsel(input.checked));
  return input;
}

/** Stepper (− Zahl +). */
export function stepper(wert: number, min: number, max: number, onWert: (n: number) => void, format = (n: number) => String(n)): HTMLElement {
  const anzeige = h('span', { class: 'stepper-wert', 'aria-live': 'polite' }, format(wert));
  const setzen = (n: number) => {
    wert = Math.max(min, Math.min(max, n));
    anzeige.textContent = format(wert);
    minus.disabled = wert <= min;
    plus.disabled = wert >= max;
    onWert(wert);
  };
  const minus = h('button', { class: 'stepper-knopf', 'aria-label': tk('weniger'), onClick: () => setzen(wert - 1) }, '−') as HTMLButtonElement;
  const plus = h('button', { class: 'stepper-knopf', 'aria-label': tk('mehr'), onClick: () => setzen(wert + 1) }, '+') as HTMLButtonElement;
  minus.disabled = wert <= min;
  plus.disabled = wert >= max;
  return h('div', { class: 'stepper' }, minus, anzeige, plus);
}

export function suchfeld(platzhalter: string, wert: string, onEingabe: (s: string) => void): { el: HTMLElement; input: HTMLInputElement } {
  const input = h('input', { type: 'search', class: 'suchfeld-input', placeholder: platzhalter, 'aria-label': platzhalter, enterkeyhint: 'search' }) as HTMLInputElement;
  input.value = wert;
  const loeschen = h('button', { class: 'suchfeld-loeschen', 'aria-label': tk('sucheLoeschen'), onClick: () => { input.value = ''; input.dispatchEvent(new Event('input')); input.focus(); } }, '×');
  const pruefen = () => loeschen.classList.toggle('sichtbar', input.value.length > 0);
  input.addEventListener('input', () => { pruefen(); onEingabe(input.value); });
  pruefen();
  return { el: h('label', { class: 'suchfeld' }, input, loeschen), input };
}

export function leer(emoji: string, titel: string, text: Kind, aktion?: Kind): HTMLElement {
  return h('div', { class: 'leer' }, h('div', { class: 'leer-emoji' }, emoji), h('h3', {}, titel), h('p', {}, text), aktion ?? null);
}
