import { beforeEach, describe, expect, it } from 'vitest';
import { einstellungenAendern } from '../src/kern/betrieb';
import { sammlung, sicherungEinspielen, sicherungErstellen, sicherungPruefen, speicherZuruecksetzen } from '../src/kern/speicher';
import { sicherungFaellig } from '../src/module/sicherung';

describe('Sicherung', () => {
  beforeEach(async () => {
    await speicherZuruecksetzen();
    einstellungenAendern({ aktiverBetriebId: 'b1', letzteSicherung: undefined });
  });

  it('erinnert ohne Sicherung und nach 14 Tagen', () => {
    const tag = 86_400_000;
    expect(sicherungFaellig(undefined, 100 * tag, true).faellig).toBe(true);
    expect(sicherungFaellig(undefined, 100 * tag, false).faellig).toBe(false);
    expect(sicherungFaellig(90 * tag, 100 * tag, true)).toEqual({ faellig: false, tage: 10 });
    expect(sicherungFaellig(80 * tag, 100 * tag, true)).toEqual({ faellig: true, tage: 20 });
  });

  it('prüft eine Sicherung und spielt nichts halb ein', async () => {
    await sammlung('felder').speichern({ name: 'A', flaecheAren: 10, herkunft: 'gezeichnet', typ: 'acker', aktiv: true });
    const s = await sicherungErstellen();
    expect(sicherungPruefen(s)).toEqual([]);
    expect(sicherungPruefen({ format: 'x' })).not.toEqual([]);
    const kaputt = structuredClone(s);
    kaputt.daten.tiere = [{ id: 'ok', betriebId: 'b1', erstellt: 1, geaendert: 1, ohrmarke: 'CH 1', geschlecht: 'w', gruppe: 'kalb', status: 'aktiv' }, { name: 'ohne id' } as never];
    await speicherZuruecksetzen();
    einstellungenAendern({ aktiverBetriebId: 'b1' });
    await expect(sicherungEinspielen(kaputt)).rejects.toThrow();
    expect(await sammlung('tiere').alle()).toHaveLength(0);
    expect(await sammlung('felder').alle()).toHaveLength(0);
    expect(await sicherungEinspielen(s)).toBe(1);
  });
});
