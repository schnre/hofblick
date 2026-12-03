import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Tier } from '../../src/kern/typen';
import { dekodieren, tabelleLesen } from '../../src/module/stall/csv';
import {
  MILCH_SYNONYME, TIER_SYNONYME, geschlechtParsen, gruppeParsen, milchVorbereiten, spaltenVorschlagen, tierSucheBauen, tierlisteVorbereiten,
} from '../../src/module/stall/importe';

const lesen = (n: string) => tabelleLesen(dekodieren(readFileSync(new URL(`../fixtures/stall/${n}`, import.meta.url))));
const tier = (teil: Partial<Tier>): Tier => ({
  id: teil.ohrmarke ?? 'x', betriebId: 'b', erstellt: 0, geaendert: 0, ohrmarke: 'CH 120.0000.0000.0', geschlecht: 'w', gruppe: 'laktierend', status: 'aktiv', ...teil,
});

describe('Spaltenvorschlag Tierliste', () => {
  it('Deutsch', () => {
    const z = spaltenVorschlagen(lesen('agate-tierliste.csv').kopf, TIER_SYNONYME);
    expect(z).toMatchObject({ ohrmarke: 0, name: 1, geburt: 2, geschlecht: 3, rasse: 4, mutter: 5, vater: 6, zugang: 7, abgang: 8 });
  });
  it('Französisch (Windows-1252)', () => {
    const z = spaltenVorschlagen(lesen('agate-tierliste-fr-windows1252.csv').kopf, TIER_SYNONYME);
    expect(z).toMatchObject({ ohrmarke: 0, name: 1, geburt: 2, geschlecht: 3, rasse: 4, mutter: 5, vater: 6, zugang: 7 });
    expect(z.abgang).toBeUndefined();
  });
  it('Italienisch (Komma, BOM)', () => {
    const t = lesen('agate-tierliste-it-komma.csv');
    expect(t.trenner).toBe(',');
    expect(spaltenVorschlagen(t.kopf, TIER_SYNONYME)).toMatchObject({ ohrmarke: 0, name: 1, geburt: 2, geschlecht: 3, rasse: 4, mutter: 5, vater: 6 });
  });
});

describe('Werte', () => {
  it('Geschlecht', () => {
    expect(geschlechtParsen('W')).toBe('w');
    expect(geschlechtParsen('f')).toBe('w');
    expect(geschlechtParsen('weiblich')).toBe('w');
    expect(geschlechtParsen('femmina')).toBe('w');
    expect(geschlechtParsen('männlich')).toBe('m');
    expect(geschlechtParsen('mâle')).toBe('m');
    expect(geschlechtParsen('c')).toBe('mk');
    expect(geschlechtParsen('Kastrat')).toBe('mk');
    expect(geschlechtParsen('?')).toBeUndefined();
  });
  it('Gruppe', () => {
    expect(gruppeParsen('Laktierend')).toBe('laktierend');
    expect(gruppeParsen('Galt')).toBe('galt');
    expect(gruppeParsen('Kalbin')).toBe('rind');
    expect(gruppeParsen('Kalb')).toBe('kalb');
    expect(gruppeParsen('Stier')).toBe('stier');
    expect(gruppeParsen('')).toBeUndefined();
  });
});

describe('Tierliste importieren', () => {
  const t = lesen('agate-tierliste.csv');
  const zu = spaltenVorschlagen(t.kopf, TIER_SYNONYME);

  it('legt neue Tiere an, normalisiert Ohrmarken und meldet Fehler', () => {
    const plan = tierlisteVorbereiten(t.zeilen, zu, [], '2026-12-02');
    expect(plan.neu.map((x) => x.ohrmarke)).toEqual([
      'CH 120.1234.5678.9', 'CH 120.1234.5678.0', 'CH 120.1234.5681.2', 'CH 120.1234.5682.5', 'CH 120.1234.5683.8',
    ]);
    expect(plan.fehler.map((f) => f.grund)).toEqual(['ohrmarkeFehlt', 'doppelt']);
    const bella = plan.neu[0];
    expect(bella).toMatchObject({ name: 'Bella', geburt: '2019-03-14', geschlecht: 'w', rasse: 'BS', mutterOhrmarke: 'CH 120.1111.2222.3', vater: 'Jago', gruppe: 'laktierend', status: 'aktiv' });
    expect(plan.neu[2]).toMatchObject({ name: 'Rösli "Zwei"', geburt: '2021-05-30', geschlecht: 'w', rasse: 'OB' });
    expect(plan.neu[3]).toMatchObject({ geschlecht: 'm', gruppe: 'kalb', zugang: { datum: '2026-09-01', grund: 'geburt' } });
    expect(plan.neu[4]).toMatchObject({ status: 'abgang', abgang: { datum: '2026-10-12', grund: 'andere' } });
    expect('laktation' in bella).toBe(false);
  });

  it('aktualisiert vorhandene Tiere statt zu doppeln und behält Gruppe/Laktation', () => {
    const bestand = [
      tier({ id: 'T1', ohrmarke: 'CH 120.1234.5678.9', name: 'Bella', gruppe: 'galt', laktation: 4, vater: 'Jago', geburt: '2019-03-14', geschlecht: 'w', rasse: 'BS', mutterOhrmarke: 'CH 120.1111.2222.3' }),
      tier({ id: 'T2', ohrmarke: 'CH 120.1234.5678.0', name: 'Lotti', geburt: '2020-11-02', rasse: 'HO' }),
    ];
    const plan = tierlisteVorbereiten(t.zeilen, zu, bestand, '2026-12-02');
    expect(plan.neu).toHaveLength(3);
    const lotte = plan.aktualisiert.find((a) => a.id === 'T2')!;
    expect(lotte.teil).toMatchObject({ name: 'Lotte', mutterOhrmarke: 'CH 120.1111.2222.3', vater: 'Ray' });
    expect(lotte.teil.gruppe).toBeUndefined();
    // Bella: nur Zugang neu, sonst gleich
    const bella = plan.aktualisiert.find((a) => a.id === 'T1')!;
    expect(Object.keys(bella.teil)).toEqual(['zugang']);
  });

  it('erkennt vorhandene Tiere auch bei anderer Schreibweise der Ohrmarke', () => {
    const bestand = [tier({ id: 'T1', ohrmarke: 'CH120123456789' })];
    const plan = tierlisteVorbereiten(t.zeilen, zu, bestand, '2026-12-02');
    expect(plan.neu.map((x) => x.ohrmarke)).not.toContain('CH 120.1234.5678.9');
    expect(plan.aktualisiert.some((a) => a.id === 'T1')).toBe(true);
  });

  it('französische Datei: Geschlecht c = kastriert', () => {
    const f = lesen('agate-tierliste-fr-windows1252.csv');
    const plan = tierlisteVorbereiten(f.zeilen, spaltenVorschlagen(f.kopf, TIER_SYNONYME), [], '2026-12-02');
    expect(plan.neu.map((x) => x.name)).toEqual(['Étoile', 'Bœuf', 'Fleur']);
    expect(plan.neu[1]).toMatchObject({ geschlecht: 'mk', gruppe: 'mast' }); // 17 Monate, kastriert
  });
});

describe('Melkstand importieren', () => {
  const t = lesen('melkstand.csv');
  const zu = spaltenVorschlagen(t.kopf, MILCH_SYNONYME);
  const tiere = [
    tier({ id: 'T1', ohrmarke: 'CH 120.1234.5678.9', name: 'Bella' }),
    tier({ id: 'T2', ohrmarke: 'CH 120.1234.5678.0', name: 'Lotte' }),
    tier({ id: 'T3', ohrmarke: 'CH 120.1234.5681.2', name: 'Rösli' }),
  ];

  it('schlägt Spalten vor', () => {
    expect(zu).toMatchObject({ tier: 0, datum: 1, menge: 3, fett: 4, eiweiss: 5, zellzahl: 6 });
  });

  it('fasst Melkungen pro Tier und Tag zusammen und meldet Probleme', () => {
    const plan = milchVorbereiten(t.zeilen, zu, tierSucheBauen(tiere));
    const bella = plan.zeilen.find((z) => z.tierId === 'T1' && z.datum === '2026-12-01')!;
    expect(bella.mengeKg).toBe(23.2);
    expect(bella.fettProzent).toBeCloseTo(4.19, 1);
    expect(bella.zellzahl).toBe(88);
    const lotte = plan.zeilen.find((z) => z.tierId === 'T2')!;
    expect(lotte.mengeKg).toBe(33.5);
    // «5681» wird über das Ende der Ohrmarke gefunden
    expect(plan.zeilen.find((z) => z.tierId === 'T3')!.mengeKg).toBe(9.5);
    expect(plan.unbekannt.get('Unbekannt 77')).toBe(1);
    expect(plan.fehler.map((f) => f.grund).sort()).toEqual(['datumFehlt', 'mengeFehlt', 'tierUnbekannt']);
  });

  it('von Hand zugeordnete Tiere (Alias) werden gefunden', () => {
    const plan = milchVorbereiten(t.zeilen, zu, tierSucheBauen(tiere, { unbekannt77: 'T3' }));
    expect(plan.unbekannt.size).toBe(0);
    expect(plan.zeilen.filter((z) => z.tierId === 'T3')[0].mengeKg).toBe(16.5);
  });

  it('Milchkontrolle mit Tabulator und Ohrmarke', () => {
    const m = lesen('milchkontrolle-tab.csv');
    const z = spaltenVorschlagen(m.kopf, MILCH_SYNONYME);
    expect(z).toMatchObject({ tier: 0, datum: 1, menge: 2, fett: 3, eiweiss: 4, zellzahl: 5 });
    const plan = milchVorbereiten(m.zeilen, z, tierSucheBauen(tiere));
    expect(plan.zeilen).toHaveLength(1);
    expect(plan.zeilen[0]).toMatchObject({ tierId: 'T1', datum: '2026-11-20', mengeKg: 23.4, eiweissProzent: 3.3, zellzahl: 95 });
    expect(plan.unbekannt.size).toBe(1);
  });

  it('ohne Datumsspalte gilt das Standarddatum', () => {
    const plan = milchVorbereiten([['Bella', '20,5']], { tier: 0, menge: 1 }, tierSucheBauen(tiere), { standardDatum: '2026-12-02' });
    expect(plan.zeilen).toEqual([{ tierId: 'T1', datum: '2026-12-02', mengeKg: 20.5 }]);
  });
});
