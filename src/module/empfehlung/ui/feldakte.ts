// Abschnitte der Feldakte: «Was als Nächstes?» (Acker) und «Düngung».
import type { Abschnitt } from '../../../app/registry';
import { h } from '../../../ui/dom';
import { tk } from '../../../i18n/kern';
import { datenLaden } from '../logik/daten';
import { fussnote, nichtVerfuegbar } from './bausteine';
import { duengungBlock } from './duengung';
import { naechsteKulturBlock } from './naechste-kultur';

/** Baut einen Block; bei einem Fehler erscheint nur der dezente Hinweis, die Feldakte bleibt heil. */
function sicher(fn: () => HTMLElement | null): HTMLElement | null {
  try {
    return fn();
  } catch (e) {
    console.error('Empfehlung:', e);
    return nichtVerfuegbar();
  }
}

export const feldakteAbschnitt: Abschnitt = {
  id: 'empfehlung',
  reihenfolge: 10,
  async bauen(kontext) {
    const daten = await datenLaden();
    if (!daten) return null;
    const feld = daten.felder.find((f) => f.id === kontext.feldId);
    if (!feld) return null;
    const bloecke = [
      feld.typ === 'acker' ? sicher(() => naechsteKulturBlock(daten, feld)) : null,
      sicher(() => duengungBlock(daten, feld)),
    ].filter((x): x is HTMLElement => !!x);
    if (!bloecke.length) return null;
    return h('div', { class: 'empf-abschnitt' }, bloecke, fussnote(tk('hinweisEmpfehlung')));
  },
};
