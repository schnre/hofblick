// Felder-Seite oben: kompakte ÖLN-Check-Karte (laufendes Jahr und, falls schon geplant, das nächste). Antippen öffnet #/oeln.
import type { Abschnitt } from '../../../app/registry';
import { heute } from '../../../kern/datum';
import { h } from '../../../ui/dom';
import { icon } from '../../../ui/icons';
import { bedarfAus, datenLaden } from '../logik/daten';
import { checkFuerJahr, hatAnbauImJahr, planungsZeilen, zusammenfassen } from '../logik/oeln';
import { istHerbst, laufendesJahr, naechstesJahr } from '../logik/zeit';
import { t } from '../texte';
import { ampelPille, nichtVerfuegbar } from './bausteine';

export const betriebAbschnitt: Abschnitt = {
  id: 'oeln-karte',
  reihenfolge: 10,
  async bauen() {
    const daten = await datenLaden();
    if (!daten) return null;
    if (!planungsZeilen(daten.felder, daten.anbau, 0).length) return null; // keine Ackerfelder
    try {
      const tag = heute();
      const bedarf = bedarfAus(daten.tiere);
      const jahre = [laufendesJahr(tag)];
      const next = naechstesJahr(tag);
      if (hatAnbauImJahr(daten.felder, daten.anbau, next)) jahre.push(next);
      const zeilen = jahre.map((jahr) => {
        const z = zusammenfassen(checkFuerJahr(daten, jahr, bedarf));
        return h('div', { class: 'oeln-karte-zeile' }, ampelPille(z.ampel), h('span', { class: 'oeln-karte-jahr' }, t('oelnKarteJahr', { jahr })), h('span', { class: 'oeln-karte-text' }, z.text));
      });
      if (!jahre.includes(next) && istHerbst(tag)) {
        zeilen.push(h('div', { class: 'oeln-karte-zeile' }, h('span', { class: 'pille grau' }, t('ampel_grau')), h('span', { class: 'oeln-karte-jahr' }, String(next)), h('span', { class: 'oeln-karte-text' }, `${t('nichtGeplantText')} · ${t('jetztPlanen')}`)));
      }
      return h('a', { class: 'oeln-karte', href: '#/oeln', 'aria-label': t('oelnTitel') },
        h('div', { class: 'oeln-karte-kopf' }, h('span', { class: 'oeln-karte-titel' }, t('oelnTitel')), icon('weiter', 'zeile-pfeil')),
        zeilen);
    } catch (e) {
      console.error('ÖLN-Karte:', e);
      return nichtVerfuegbar();
    }
  },
};
