import { beforeEach, describe, expect, it } from 'vitest';
import { einstellungenAendern } from '../../src/kern/betrieb';
import { sammlung, speicherZuruecksetzen } from '../../src/kern/speicher';
import { arbeitErfassen, erfassungRueckgaengig, massnahmeAendern } from '../../src/module/felder/speichern';

describe('Arbeit erfassen', () => {
  beforeEach(async () => {
    await speicherZuruecksetzen();
    einstellungenAendern({ aktiverBetriebId: 'b1' });
  });
  const felderAnlegen = () =>
    sammlung('felder').speichernViele([
      { name: 'A', flaecheAren: 100, herkunft: 'gezeichnet', typ: 'acker', aktiv: true },
      { name: 'B', flaecheAren: 200, herkunft: 'gezeichnet', typ: 'acker', aktiv: true },
    ]);

  it('speichert pro Feld mit gemeinsamer gruppeId und macht rückgängig', async () => {
    const [a, b] = await felderAnlegen();
    const e = await arbeitErfassen({ felder: [a, b], datum: '2026-04-01', typ: 'pflege', details: { typ: 'pflege', geraet: 'Striegel' } });
    const alle = await sammlung('massnahmen').alle();
    expect(alle).toHaveLength(2);
    expect(new Set(alle.map((m) => m.gruppeId)).size).toBe(1);
    expect(alle[0].betriebId).toBe('b1');
    await erfassungRueckgaengig(e);
    expect(await sammlung('massnahmen').alle()).toHaveLength(0);
  });

  it('Herbstsaat legt Anbau fürs Folgejahr an; Rückgängig entfernt ihn', async () => {
    const [a] = await felderAnlegen();
    const e = await arbeitErfassen({ felder: [a], datum: '2026-10-10', typ: 'saat', details: { typ: 'saat', kultur: 'winterweizen', sorte: 'Runal' } });
    const anbau = await sammlung('anbau').alle();
    expect(anbau).toHaveLength(1);
    expect(anbau[0]).toMatchObject({ jahr: 2027, kultur: 'winterweizen', saat: '2026-10-10' });
    expect((await sammlung('massnahmen').alle())[0].anbauId).toBe(anbau[0].id);
    await erfassungRueckgaengig(e);
    expect(await sammlung('anbau').alle()).toHaveLength(0);
  });

  it('Ernte führt Ertrag im Anbau nach, Schnitte summieren sich', async () => {
    const [a] = await felderAnlegen();
    const anbau = await sammlung('anbau').speichern({ feldId: a.id, jahr: 2026, kultur: 'naturwiese', art: 'haupt' });
    await arbeitErfassen({ felder: [a], datum: '2026-05-20', typ: 'schnitt', details: { typ: 'ernte', schnitt: 1, ertragDtHa: 50 } });
    await arbeitErfassen({ felder: [a], datum: '2026-07-10', typ: 'schnitt', details: { typ: 'ernte', schnitt: 2, ertragDtHa: 30 } });
    expect((await sammlung('anbau').holen(anbau.id))?.ertragDtHa).toBe(80);
    const m = (await sammlung('massnahmen').alle())[0];
    expect((m.details as { mengeDt?: number }).mengeDt).toBeGreaterThan(0);
  });

  it('Bearbeiten ändert eine Massnahme', async () => {
    const [a] = await felderAnlegen();
    await arbeitErfassen({ felder: [a], datum: '2026-04-01', typ: 'pflege', details: { typ: 'pflege', geraet: 'Striegel' } });
    const m = (await sammlung('massnahmen').alle())[0];
    await massnahmeAendern(m, { datum: '2026-04-02', details: { typ: 'pflege', geraet: 'Hacke' } }, a);
    const neu = (await sammlung('massnahmen').alle())[0];
    expect(neu).toMatchObject({ datum: '2026-04-02', details: { geraet: 'Hacke' } });
  });
});
