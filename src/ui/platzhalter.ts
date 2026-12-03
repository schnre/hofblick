// Vorläufige Ansicht für Module, die noch gebaut werden.
import type { Ansicht } from '../app/registry';
import { leer, seite } from './seite';

export function platzhalterAnsicht(titel: () => string, emoji = '🚧', text = 'Kommt bald.'): Ansicht {
  const s = seite(titel());
  s.inhalt.append(leer(emoji, titel(), text));
  return { el: s.el, titel, anzeigen() {} };
}
