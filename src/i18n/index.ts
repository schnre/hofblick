// Mehrsprachigkeit: Deutsch ist die Grundsprache, Französisch und Italienisch werden ergänzt.
// Fehlt eine Übersetzung, erscheint der deutsche Text.
//
// Jedes Modul hat eine eigene Datei `texte.ts`:
//
//   export const t = texte('karte', {
//     de: { titel: 'Hof', felderGefunden: '{n} Felder gefunden' },
//     fr: { titel: 'Ferme' },
//     it: { titel: 'Fattoria' },
//   });
//   t('felderGefunden', { n: 3 })  →  '3 Felder gefunden'
//
// Schlüssel sind kurz und sprechend (camelCase). Platzhalter in geschweiften Klammern.

import { einstellungen } from '../kern/betrieb';
import type { Sprache } from '../kern/typen';

export type Woerterbuch = Record<string, string>;
export interface TexteDefinition<D extends Woerterbuch> {
  de: D;
  fr: Partial<Record<keyof D, string>>;
  it: Partial<Record<keyof D, string>>;
}
export type Uebersetzer<D extends Woerterbuch> = (schluessel: keyof D & string, werte?: Record<string, string | number>) => string;

/** Alle registrierten Texte (für die Prüfung auf fehlende Übersetzungen). */
export const REGISTER = new Map<string, TexteDefinition<Woerterbuch>>();

export const SPRACHEN: { code: Sprache; name: string }[] = [
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'it', name: 'Italiano' },
];

let spracheFest: Sprache | undefined;
/** Nur für Tests. */
export function spracheFuerTestsSetzen(s: Sprache | undefined) {
  spracheFest = s;
}

export function sprache(): Sprache {
  return spracheFest ?? einstellungen().sprache ?? 'de';
}

export function einsetzen(text: string, werte?: Record<string, string | number>): string {
  if (!werte) return text;
  return text.replace(/\{(\w+)\}/g, (_, k: string) => (k in werte ? String(werte[k]) : `{${k}}`));
}

export function texte<D extends Woerterbuch>(namensraum: string, def: TexteDefinition<D>): Uebersetzer<D> {
  if (REGISTER.has(namensraum)) throw new Error(`Texte-Namensraum doppelt: ${namensraum}`);
  REGISTER.set(namensraum, def as unknown as TexteDefinition<Woerterbuch>);
  return (schluessel, werte) => {
    const s = sprache();
    const roh = (s !== 'de' ? def[s][schluessel] : undefined) ?? def.de[schluessel] ?? schluessel;
    return einsetzen(roh, werte);
  };
}

/** Wählt aus einem mehrsprachigen Objekt ({de, fr?, it?}) die passende Sprache. */
export function mehrsprachig(m: { de: string; fr?: string; it?: string } | undefined): string {
  if (!m) return '';
  const s = sprache();
  return (s !== 'de' ? m[s] : undefined) ?? m.de;
}

/** Fehlende Übersetzungen auflisten: [namensraum, sprache, schluessel]. */
export function fehlendeUebersetzungen(): [string, Sprache, string][] {
  const fehlt: [string, Sprache, string][] = [];
  for (const [ns, def] of REGISTER) {
    for (const k of Object.keys(def.de)) {
      for (const s of ['fr', 'it'] as const) if (!def[s][k]) fehlt.push([ns, s, k]);
    }
  }
  return fehlt;
}
