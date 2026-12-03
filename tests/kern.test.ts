import { beforeEach, describe, expect, it } from 'vitest';
import { einstellungenAendern } from '../src/kern/betrieb';
import { plusTage, tageZwischen, istGueltigesDatum } from '../src/kern/datum';
import { beobachten, sammlung, sicherungErstellen, sicherungEinspielen, speicherZuruecksetzen } from '../src/kern/speicher';
import { einsetzen, spracheFuerTestsSetzen, texte } from '../src/i18n';

describe('Speicher', () => {
  beforeEach(async () => {
    await speicherZuruecksetzen();
    einstellungenAendern({ aktiverBetriebId: 'b1' });
  });

  it('speichert pro Betrieb und löscht mit Grabstein', async () => {
    const felder = sammlung('felder');
    const f = await felder.speichern({ name: 'Hinter dem Stall', flaecheAren: 120, herkunft: 'gezeichnet', typ: 'acker', aktiv: true });
    expect(f.betriebId).toBe('b1');
    expect(await felder.alle()).toHaveLength(1);
    expect(await sammlung('felder', 'b2').alle()).toHaveLength(0);
    await felder.loeschen(f.id);
    expect(await felder.alle()).toHaveLength(0);
    expect((await felder.roh())[0].geloescht).toBe(true);
    await felder.wiederherstellen(f.id);
    expect(await felder.holen(f.id)).toBeDefined();
  });

  it('meldet Änderungen und spielt Sicherungen ein', async () => {
    let gemeldet = 0;
    const weg = beobachten('tiere', () => gemeldet++);
    const t = await sammlung('tiere').speichern({ ohrmarke: 'CH 120.0000.0001.1', geschlecht: 'w', gruppe: 'laktierend', status: 'aktiv' });
    expect(gemeldet).toBe(1);
    weg();
    const s = await sicherungErstellen();
    await speicherZuruecksetzen();
    einstellungenAendern({ aktiverBetriebId: 'b1' });
    expect(await sicherungEinspielen(s)).toBe(1);
    expect((await sammlung('tiere').holen(t.id))?.ohrmarke).toBe('CH 120.0000.0001.1');
  });
});

describe('Datum', () => {
  it('rechnet mit Tagen', () => {
    expect(plusTage('2026-12-30', 3)).toBe('2027-01-02');
    expect(tageZwischen('2026-03-01', '2026-12-16')).toBe(290);
    expect(istGueltigesDatum('2026-02-30')).toBe(false);
  });
});

describe('Texte', () => {
  it('fällt auf Deutsch zurück und setzt Werte ein', () => {
    const t = texte('test', { de: { a: '{n} Felder', b: 'Kuh' }, fr: { b: 'Vache' }, it: {} });
    spracheFuerTestsSetzen('fr');
    expect(t('a', { n: 3 })).toBe('3 Felder');
    expect(t('b')).toBe('Vache');
    spracheFuerTestsSetzen(undefined);
    expect(einsetzen('{x}', {})).toBe('{x}');
  });
});
