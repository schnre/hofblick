// Modul «demo»: Beispielhof zum Ausprobieren (Felder mit Fruchtfolge, Massnahmen, Bodenproben, Herde).
// Nutzt die Testdaten der Module felder und stall; die werden erst beim Antippen geladen.
import { abschnittRegistrieren, modulRegistrieren } from '../../app/registry';
import { aktiverBetriebId } from '../../kern/betrieb';
import { sammlung } from '../../kern/speicher';
import { h } from '../../ui/dom';
import { toast } from '../../ui/toast';
import { t } from './texte';
import './demo.css';

export async function beispielhofAnlegen(): Promise<void> {
  const { testdatenAnlegen } = await import('../felder/testdaten');
  const { stallTestdatenAnlegen } = await import('../stall/testdaten');
  const { betriebId } = await testdatenAnlegen();
  await stallTestdatenAnlegen();
  await sammlung('betriebe').aendern(betriebId, { name: t('name') });
}

modulRegistrieren({ name: 'demo' });

abschnittRegistrieren('einrichten-start', {
  id: 'beispielhof',
  reihenfolge: 10,
  bauen: () => {
    const knopf = h('button', { class: 'knopf-sekundaer' }, '🐄 ', t('ausprobieren')) as HTMLButtonElement;
    knopf.addEventListener('click', async () => {
      knopf.disabled = true;
      knopf.textContent = t('wirdAngelegt');
      try {
        await beispielhofAnlegen();
        if (aktiverBetriebId()) location.replace('#/heute');
      } catch (e) {
        console.error(e);
        toast(t('fehler'));
        knopf.disabled = false;
        knopf.textContent = t('ausprobieren');
      }
    });
    return h('div', { class: 'demo-einstieg' }, knopf, h('p', { class: 'gruppe-fuss' }, t('ausprobierenText')));
  },
});
