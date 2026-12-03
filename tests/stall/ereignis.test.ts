import { beforeEach, describe, expect, it } from 'vitest';
import { einstellungenAendern } from '../../src/kern/betrieb';
import { sammlung, speicherZuruecksetzen } from '../../src/kern/speicher';
import { abgangErfassen, behandlungMitFristen, behandlungsjournalZeilen, ereignisErfassen, gruppeWechseln, milchErfassen } from '../../src/module/stall/tierereignis';

async function kuh(teil = {}) {
  return sammlung('tiere').speichern({ ohrmarke: 'CH 120.1234.5678.9', name: 'Bella', geschlecht: 'w', rasse: 'BS', gruppe: 'galt', status: 'aktiv', laktation: 2, ...teil });
}

beforeEach(async () => {
  await speicherZuruecksetzen();
  einstellungenAendern({ aktiverBetriebId: 'b1' });
});

describe('Ereignisse erfassen', () => {
  it('Abkalbung: Laktation +1, Gruppe laktierend, Kalb mit Mutter und Vater, rückgängig', async () => {
    const k = await kuh();
    await sammlung('tierereignisse').speichern({ tierId: k.id, datum: '2026-03-01', typ: 'besamung', besamung: { stier: 'Jago' } });
    const r = await ereignisErfassen({
      tierIds: [k.id], typ: 'abkalbung', datum: '2026-12-01', abkalbung: { verlauf: 'leicht' },
      kalb: { ohrmarke: 'CH 120.1234.9999.1', geschlecht: 'w', rasse: 'BS' },
    });
    const nach = (await sammlung('tiere').holen(k.id))!;
    expect(nach.laktation).toBe(3);
    expect(nach.gruppe).toBe('laktierend');
    expect(r.kalb).toMatchObject({ ohrmarke: 'CH 120.1234.9999.1', mutterOhrmarke: k.ohrmarke, vater: 'Jago', gruppe: 'kalb', geburt: '2026-12-01', rasse: 'BS' });
    expect(r.ereignisse[0].abkalbung?.kalbOhrmarke).toBe('CH 120.1234.9999.1');
    expect(await sammlung('tiere').alle()).toHaveLength(2);

    await r.aenderung.rueckgaengig();
    const zurueck = (await sammlung('tiere').holen(k.id))!;
    expect(zurueck.laktation).toBe(2);
    expect(zurueck.gruppe).toBe('galt');
    expect(await sammlung('tiere').alle()).toHaveLength(1);
    expect((await sammlung('tierereignisse').alle()).filter((e) => e.typ === 'abkalbung')).toHaveLength(0);
  });

  it('Totgeburt legt kein Kalb an', async () => {
    const k = await kuh();
    const r = await ereignisErfassen({ tierIds: [k.id], typ: 'abkalbung', datum: '2026-12-01', abkalbung: { totgeburt: true }, kalb: { ohrmarke: 'CH 120.1.1.1', geschlecht: 'm' } });
    expect(r.kalb).toBeUndefined();
    expect(await sammlung('tiere').alle()).toHaveLength(1);
  });

  it('Trockenstellen setzt Gruppe galt', async () => {
    const k = await kuh({ gruppe: 'laktierend' });
    await ereignisErfassen({ tierIds: [k.id], typ: 'trockenstellen', datum: '2026-12-01' });
    expect((await sammlung('tiere').holen(k.id))!.gruppe).toBe('galt');
  });

  it('mehrere Tiere: gemeinsame gruppeId, Notiz', async () => {
    const a = await kuh();
    const b = await kuh({ ohrmarke: 'CH 120.1234.5679.2', name: 'Lotte' });
    const r = await ereignisErfassen({ tierIds: [a.id, b.id], typ: 'klauenpflege', datum: '2026-12-01', notiz: 'Klauenpfleger Frei' });
    expect(r.ereignisse).toHaveLength(2);
    expect(r.ereignisse[0].gruppeId).toBeTruthy();
    expect(r.ereignisse[0].gruppeId).toBe(r.ereignisse[1].gruppeId);
    expect(r.ereignisse[0].notiz).toBe('Klauenpfleger Frei');
  });

  it('Behandlung speichert Journal-Angaben und Wartefristen bis und mit', async () => {
    const k = await kuh();
    const b = behandlungMitFristen({ diagnose: 'Mastitis', medikament: 'Mastijet', menge: '1 Tube', anwendung: 'intramammaer', tierarzt: 'Dr. Meier', herkunft: 'Tierarztpraxis Meier', behandlungEnde: '2026-12-03' }, '2026-12-01', 5, 10);
    expect(b.wartefristMilchBis).toBe('2026-12-08'); // ab letzter Gabe
    expect(b.wartefristFleischBis).toBe('2026-12-13');
    const r = await ereignisErfassen({ tierIds: [k.id], typ: 'behandlung', datum: '2026-12-01', behandlung: b });
    expect(r.ereignisse[0].behandlung).toMatchObject({ diagnose: 'Mastitis', medikament: 'Mastijet', tierarzt: 'Dr. Meier' });

    const text = Object.fromEntries(['datumVon', 'datumBis', 'tierNr', 'tierName', 'grund', 'praeparat', 'menge', 'anwendung', 'fristMilchTage', 'freigabeMilch', 'fristFleischTage', 'freigabeFleisch', 'tierarzt', 'herkunft'].map((x) => [x, x]));
    const z = behandlungsjournalZeilen([k], r.ereignisse, text);
    expect(z).toHaveLength(2);
    expect(z[1]).toEqual(['2026-12-01', '2026-12-03', 'CH 120.1234.5678.9', 'Bella', 'Mastitis', 'Mastijet', '1 Tube', 'intramammaer', '5', '2026-12-09', '10', '2026-12-14', 'Dr. Meier', 'Tierarztpraxis Meier']);
  });

  it('Umstallen und Abgang sind rückgängig machbar', async () => {
    const k = await kuh();
    const a = await gruppeWechseln([k.id], 'laktierend', '2026-12-01', (v, n) => `${v}→${n}`, (g) => g);
    expect((await sammlung('tiere').holen(k.id))!.gruppe).toBe('laktierend');
    expect((await sammlung('tierereignisse').alle())[0].notiz).toBe('galt→laktierend');
    await a.rueckgaengig();
    expect((await sammlung('tiere').holen(k.id))!.gruppe).toBe('galt');

    const ab = await abgangErfassen(k.id, { datum: '2026-12-02', grund: 'verkauf', an: 'Viehhändler' });
    expect((await sammlung('tiere').holen(k.id))!).toMatchObject({ status: 'abgang', abgang: { grund: 'verkauf' } });
    await ab.rueckgaengig();
    expect((await sammlung('tiere').holen(k.id))!.status).toBe('aktiv');
  });

  it('Milch von Hand: ersetzt Messung desselben Tages', async () => {
    const k = await kuh();
    await milchErfassen([{ tierId: k.id, mengeKg: 20 }], '2026-12-01');
    const a = await milchErfassen([{ tierId: k.id, mengeKg: 22.5 }], '2026-12-01');
    let alle = await sammlung('milch').alle();
    expect(alle).toHaveLength(1);
    expect(alle[0].mengeKg).toBe(22.5);
    await a.rueckgaengig();
    alle = await sammlung('milch').alle();
    expect(alle[0].mengeKg).toBe(20);
  });
});
