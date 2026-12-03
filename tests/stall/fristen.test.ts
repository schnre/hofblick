import { describe, expect, it } from 'vitest';
import type { Tier, Tierereignis, TierereignisTyp } from '../../src/kern/typen';
import { FRISTEN, TRAGZEIT_TAGE, TRAGZEIT_STANDARD, alterInMonaten, gruppeVorschlagen, rasseCode, tierStatus, tragzeitTage, wartefristBis } from '../../src/module/stall/fristen';

const kuh = (teil: Partial<Tier> = {}): Tier => ({
  id: 'k1', betriebId: 'b', erstellt: 0, geaendert: 0, ohrmarke: 'CH 120.0000.0001.1', geschlecht: 'w', gruppe: 'laktierend', status: 'aktiv', rasse: 'BS', ...teil,
});
let zaehler = 0;
const ev = (typ: TierereignisTyp, datum: string, teil: Partial<Tierereignis> = {}): Tierereignis => ({
  id: `e${++zaehler}`, betriebId: 'b', erstellt: zaehler, geaendert: 0, tierId: 'k1', datum, typ, ...teil,
});

describe('Rassen und Tragzeit', () => {
  it('erkennt Kürzel und Namen', () => {
    expect(rasseCode('bs')).toBe('BS');
    expect(rasseCode('Original Braunvieh')).toBe('OB');
    expect(rasseCode('Red Holstein')).toBe('RH');
    expect(rasseCode('Holstein Friesian')).toBe('HO');
    expect(rasseCode('Fleckvieh')).toBe('SI');
    expect(rasseCode('SF')).toBe('SI');
    expect(rasseCode('Dexter')).toBeUndefined();
    expect(rasseCode('')).toBeUndefined();
  });
  it('Tragzeit je Rasse mit Standard', () => {
    expect(tragzeitTage('BS')).toBe(TRAGZEIT_TAGE.BS);
    expect(tragzeitTage('HO')).toBeLessThan(tragzeitTage('BS'));
    expect(tragzeitTage(undefined)).toBe(TRAGZEIT_STANDARD);
    expect(tragzeitTage('Dexter')).toBe(TRAGZEIT_STANDARD);
  });
});

describe('Alter und Gruppe', () => {
  it('rechnet Monate', () => {
    expect(alterInMonaten('2026-01-31', '2026-03-01')).toBe(1);
    expect(alterInMonaten('2020-12-02', '2026-12-02')).toBe(72);
  });
  it('schlägt Gruppen vor', () => {
    expect(gruppeVorschlagen('w', '2026-10-01', '2026-12-02')).toBe('kalb');
    expect(gruppeVorschlagen('w', '2025-06-01', '2026-12-02')).toBe('rind');
    expect(gruppeVorschlagen('w', '2020-06-01', '2026-12-02')).toBe('laktierend');
    expect(gruppeVorschlagen('m', '2020-06-01', '2026-12-02')).toBe('stier');
    expect(gruppeVorschlagen('mk', '2025-06-01', '2026-12-02')).toBe('mast');
    expect(gruppeVorschlagen('w', undefined, '2026-12-02')).toBe('laktierend');
  });
});

describe('tierStatus', () => {
  const heute = '2026-12-02';

  it('Tage seit Abkalbung und frühester Besamungstermin', () => {
    const s = tierStatus(kuh(), [ev('abkalbung', '2026-11-02')], heute);
    expect(s.tageSeitAbkalbung).toBe(30);
    expect(s.fortpflanzung).toBe('offen');
    expect(s.fruehestensBesamung).toBe('2026-12-22'); // + 50 Tage
    expect(s.letzteBesamung).toBeUndefined();
  });

  it('besamt: erwartete Abkalbung, Trächtigkeitsuntersuchung, Brunst nach 21 Tagen', () => {
    const s = tierStatus(kuh(), [ev('abkalbung', '2026-01-10'), ev('besamung', '2026-11-14', { besamung: { stier: 'Jago' } })], heute);
    expect(s.fortpflanzung).toBe('besamt');
    expect(s.tageSeitBesamung).toBe(18);
    expect(s.erwarteteAbkalbung).toBe('2027-08-31'); // 14.11.2026 + 290
    expect(s.traechtigkeitsuntersuchungFaellig).toBe('2026-12-19'); // + 35
    expect(s.erwarteteBrunst).toBe('2026-12-05'); // + 21
    expect(s.trockenstellenFaellig).toBe('2027-07-06'); // Abkalbung − 56
    expect(s.besamungenSeitAbkalbung).toBe(1);
  });

  it('trächtig bei positivem Befund, Holstein mit kürzerer Tragzeit', () => {
    const s = tierStatus(kuh({ rasse: 'HO' }), [
      ev('besamung', '2026-07-10', { besamung: { stier: 'Ray' } }),
      ev('traechtigkeit', '2026-08-15', { traechtigkeit: { ergebnis: 'positiv' } }),
    ], heute);
    expect(s.fortpflanzung).toBe('traechtig');
    expect(s.tageTraechtig).toBe(145);
    expect(s.erwarteteAbkalbung).toBe('2027-04-15'); // 10.7. + 279
    expect(s.traechtigkeitsuntersuchungFaellig).toBeUndefined();
    expect(s.erwarteteBrunst).toBeUndefined();
  });

  it('Brunst nach Besamung bedeutet nicht trächtig', () => {
    const s = tierStatus(kuh(), [
      ev('besamung', '2026-10-01', { besamung: { stier: 'A' } }),
      ev('brunst', '2026-10-23'),
    ], heute);
    expect(s.fortpflanzung).toBe('offen');
    expect(s.letzteBrunst).toBe('2026-10-23');
    // 13.11. liegt mehr als 3 Tage zurück: nächster Zyklus 04.12.
    expect(s.erwarteteBrunst).toBe('2026-12-04');
  });

  it('negative Untersuchung = offen, unklare = besamt', () => {
    const basis = ev('besamung', '2026-09-01', { besamung: { stier: 'A' } });
    expect(tierStatus(kuh(), [basis, ev('traechtigkeit', '2026-10-10', { traechtigkeit: { ergebnis: 'negativ' } })], heute).fortpflanzung).toBe('offen');
    expect(tierStatus(kuh(), [basis, ev('traechtigkeit', '2026-10-10', { traechtigkeit: { ergebnis: 'unklar' } })], heute).fortpflanzung).toBe('besamt');
  });

  it('positiver Befund nach späterer Brunst bleibt trächtig, Brunst nach Befund nicht', () => {
    const bes = ev('besamung', '2026-08-01', { besamung: { stier: 'A' } });
    const b = ev('brunst', '2026-08-20');
    const tu = ev('traechtigkeit', '2026-09-10', { traechtigkeit: { ergebnis: 'positiv' } });
    expect(tierStatus(kuh(), [bes, b, tu], heute).fortpflanzung).toBe('traechtig');
    expect(tierStatus(kuh(), [bes, tu, ev('brunst', '2026-10-01')], heute).fortpflanzung).toBe('offen');
  });

  it('Besamungen vor der letzten Abkalbung zählen nicht mehr', () => {
    const s = tierStatus(kuh(), [
      ev('besamung', '2026-01-01', { besamung: { stier: 'A' } }),
      ev('traechtigkeit', '2026-02-10', { traechtigkeit: { ergebnis: 'positiv' } }),
      ev('abkalbung', '2026-10-12'),
    ], heute);
    expect(s.fortpflanzung).toBe('offen');
    expect(s.besamungenSeitAbkalbung).toBe(0);
    expect(s.tageSeitAbkalbung).toBe(51);
  });

  it('Trockenstellen: fällig, erledigt oder gruppe galt', () => {
    const bes = ev('besamung', '2026-04-01', { besamung: { stier: 'A' } });
    const tu = ev('traechtigkeit', '2026-05-10', { traechtigkeit: { ergebnis: 'positiv' } });
    const offen = tierStatus(kuh(), [bes, tu], heute);
    expect(offen.erwarteteAbkalbung).toBe('2027-01-16');
    expect(offen.trockenstellenFaellig).toBe('2026-11-21');
    expect(offen.trockenGestellt).toBe(false);
    const erledigt = tierStatus(kuh({ gruppe: 'galt' }), [bes, tu, ev('trockenstellen', '2026-11-25')], heute);
    expect(erledigt.trockenGestellt).toBe(true);
    expect(erledigt.trockenstellenFaellig).toBeUndefined();
  });

  it('Wartefristen: aktiv bis und mit, danach nicht mehr', () => {
    const e = ev('behandlung', '2026-11-30', { behandlung: { diagnose: 'Mastitis', medikament: 'X', wartefristMilchBis: '2026-12-04', wartefristFleischBis: '2026-12-10' } });
    let s = tierStatus(kuh(), [e], '2026-12-04');
    expect(s.milchGesperrt).toBe(true);
    expect(s.fleischGesperrt).toBe(true);
    s = tierStatus(kuh(), [e], '2026-12-05');
    expect(s.milchGesperrt).toBe(false);
    expect(s.wartefristMilchBis).toBe('2026-12-04');
    expect(s.fleischGesperrt).toBe(true);
  });

  it('Zwischenkalbezeit aus den letzten beiden Abkalbungen', () => {
    const s = tierStatus(kuh(), [ev('abkalbung', '2025-01-01'), ev('abkalbung', '2026-02-05')], heute);
    expect(s.zwischenkalbezeit).toBe(400);
  });

  it('Kälber und Stiere haben keinen Fortpflanzungsstatus, Behandlungen aber schon', () => {
    const k = kuh({ gruppe: 'kalb' });
    const s = tierStatus(k, [ev('behandlung', '2026-12-01', { behandlung: { diagnose: 'D', medikament: 'M', wartefristFleischBis: '2026-12-20' } })], heute);
    expect(s.fortpflanzung).toBe('keine');
    expect(s.fleischGesperrt).toBe(true);
    expect(tierStatus(kuh({ geschlecht: 'm', gruppe: 'stier' }), [], heute).fortpflanzung).toBe('keine');
  });

  it('ignoriert Ereignisse anderer Tiere', () => {
    const s = tierStatus(kuh(), [ev('abkalbung', '2026-11-02', { tierId: 'andere' })], heute);
    expect(s.letzteAbkalbung).toBeUndefined();
  });

  it('Konstanten sind sinnvoll', () => {
    expect(FRISTEN.brunstzyklusTage).toBe(21);
    expect(wartefristBis('2026-12-01', 5)).toBe('2026-12-06');
  });
});
