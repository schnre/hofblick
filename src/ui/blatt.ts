// Modales Blatt im iOS-Stil: gleitet von unten herein, mit Griff zum Herunterziehen.
// Auf breiten Bildschirmen erscheint es als zentrierter Dialog.
import { tk } from '../i18n/kern';
import { h, type Kind } from './dom';

export interface BlattOptionen {
  titel: string;
  inhalt: Kind | Kind[];
  links?: { text: string; fn?: () => void };
  rechts?: { text: string; fn?: () => void | boolean; fett?: boolean } | null;
  gross?: boolean;
  onZu?: () => void;
}

export interface OffenesBlatt {
  schliessen(): void;
  el: HTMLElement;
  koerper: HTMLElement;
}

// Offene Blätter als Stapel: Escape schliesst nur das oberste, die Seitensperre bleibt,
// solange noch ein Blatt offen ist (verschachtelte Blätter).
const stapel: (() => void)[] = [];

export function blattOeffnen(opt: BlattOptionen): OffenesBlatt {
  const vorher = document.activeElement as HTMLElement | null;
  const koerper = h('div', { class: 'modal-koerper' }, opt.inhalt as Kind[]);
  const griff = h('div', { class: 'modal-griff', 'aria-hidden': 'true' });
  const kopf = h('header', { class: 'modal-kopf' },
    opt.links
      ? h('button', { class: 'nav-knopf', onClick: () => { opt.links!.fn?.(); schliessen(); } }, opt.links.text)
      : h('span'),
    h('h2', { class: 'modal-titel' }, opt.titel),
    opt.rechts
      ? h('button', {
          class: `nav-knopf${opt.rechts.fett !== false ? ' fett' : ''}`,
          onClick: () => { if (opt.rechts!.fn?.() !== false) schliessen(); },
        }, opt.rechts.text)
      : opt.rechts === null ? h('span') : h('button', { class: 'nav-knopf fett', onClick: () => schliessen() }, tk('fertig')),
  );
  const blatt = h('div', { class: `modal${opt.gross ? ' modal-gross' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': opt.titel },
    griff, kopf, koerper);
  const huelle = h('div', { class: 'modal-huelle' }, blatt);
  huelle.addEventListener('click', (e) => { if (e.target === huelle) schliessen(); });

  let zu = false;
  function schliessen() {
    if (zu) return;
    zu = true;
    huelle.classList.remove('offen');
    document.removeEventListener('keydown', taste);
    const i = stapel.indexOf(schliessen);
    if (i >= 0) stapel.splice(i, 1);
    window.removeEventListener('pointermove', ziehen);
    window.removeEventListener('pointerup', ziehEnde);
    window.removeEventListener('pointercancel', ziehEnde);
    setTimeout(() => huelle.remove(), 320);
    if (!stapel.length) document.documentElement.classList.remove('modal-aktiv');
    opt.onZu?.();
    vorher?.focus?.();
  }
  const taste = (e: KeyboardEvent) => { if (e.key === 'Escape' && stapel[stapel.length - 1] === schliessen) schliessen(); };
  document.addEventListener('keydown', taste);

  // Herunterziehen zum Schliessen (am Griff oder Kopf, oder wenn der Inhalt oben ist)
  let start: { y: number; t: number } | undefined;
  const ziehStart = (e: PointerEvent) => {
    if ((e.target as Element).closest('button, input, textarea, select, a, label')) return;
    if (!(e.target as Element).closest('.modal-griff, .modal-kopf') && koerper.scrollTop > 0) return;
    start = { y: e.clientY, t: e.timeStamp };
  };
  const ziehen = (e: PointerEvent) => {
    if (!start) return;
    const dy = Math.max(0, e.clientY - start.y);
    if (dy > 4) {
      blatt.style.transition = 'none';
      blatt.style.transform = `translateY(${dy}px)`;
    }
  };
  const ziehEnde = (e: PointerEvent) => {
    if (!start) return;
    const dy = e.clientY - start.y;
    const v = dy / Math.max(1, e.timeStamp - start.t);
    start = undefined;
    blatt.style.transition = '';
    blatt.style.transform = '';
    if (dy > 140 || (dy > 40 && v > 0.6)) schliessen();
  };
  blatt.addEventListener('pointerdown', ziehStart);
  window.addEventListener('pointermove', ziehen);
  window.addEventListener('pointerup', ziehEnde);
  window.addEventListener('pointercancel', ziehEnde);

  stapel.push(schliessen);
  document.body.append(huelle);
  document.documentElement.classList.add('modal-aktiv');
  requestAnimationFrame(() => requestAnimationFrame(() => huelle.classList.add('offen')));
  setTimeout(() => (koerper.querySelector('input[autofocus]') as HTMLElement | null)?.focus(), 350);
  return { schliessen, el: blatt, koerper };
}

/** Kurze Auswahl als Aktionsblatt (wie UIAlertController .actionSheet). */
export function aktionen(titel: string, liste: { text: string; fn: () => void; gefahr?: boolean }[]): void {
  const b = blattOeffnen({
    titel,
    inhalt: h('div', { class: 'gruppe' }, liste.map((a) =>
      h('button', { class: `zeile zeile-knopf${a.gefahr ? ' gefahr' : ''}`, onClick: () => { b.schliessen(); a.fn(); } }, a.text))),
    rechts: { text: tk('abbrechen'), fett: false },
  });
}
