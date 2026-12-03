// Kulturwahl für die Planung eines Felds: die Vorschläge des Felds stehen oben (gut, möglich, nicht erlaubt).
import { mehrsprachig } from '../../../i18n';
import { tk } from '../../../i18n/kern';
import { blattOeffnen } from '../../../ui/blatt';
import { h } from '../../../ui/dom';
import { toast } from '../../../ui/toast';
import { kulturHolen } from '../../agronomie';
import type { Feld } from '../../../kern/typen';
import type { BetriebsDaten } from '../logik/daten';
import { planungEntfernen } from '../logik/planen';
import { istNurPlan } from '../logik/zeit';
import { t } from '../texte';
import { kulturListe } from './bausteine';
import { planenMitToast, vorschlaegeFuerFeld } from './naechste-kultur';

export function planungOeffnen(daten: BetriebsDaten, feld: Feld, jahr: number): void {
  const geplant = daten.anbau.find((a) => !a.geloescht && a.feldId === feld.id && a.art === 'haupt' && a.jahr === jahr);
  const liste = vorschlaegeFuerFeld(daten, feld, jahr);
  const b = blattOeffnen({
    titel: t('wahlTitel', { feld: feld.name, jahr }),
    gross: true,
    inhalt: [
      h('p', { class: 'blatt-info' }, t('wahlHilfe')),
      geplant && istNurPlan(geplant)
        ? h('div', { class: 'gruppe' }, h('button', {
          class: 'zeile zeile-knopf gefahr',
          onClick: async () => {
            b.schliessen();
            const r = await planungEntfernen(geplant);
            if (r) toast(`${t('planungEntfernt', { jahr })} (${mehrsprachig(kulturHolen(geplant.kultur).name)})`, { text: tk('rueckgaengig'), fn: () => void r.fn() });
          },
        }, t('planungEntfernen')))
        : null,
      kulturListe(liste, { geplantCode: geplant?.kultur, onWahl: (code) => { b.schliessen(); void planenMitToast(daten, feld.id, jahr, code); } }),
    ],
  });
}
