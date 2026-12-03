import { describe, expect, it } from 'vitest';
import { KULTUREN, kulturFarbe, kulturHolen, kulturZuLnfCode, pruefen } from '../../src/module/agronomie';

describe('Kulturkatalog', () => {
  it('LNF-Codes laut BLW ID153 (Bezugsjahr 2026)', () => {
    expect(kulturZuLnfCode(513)?.code).toBe('winterweizen');
    expect(kulturZuLnfCode(502)?.code).toBe('wintergerste');
    expect(kulturZuLnfCode(508)?.code).toBe('koernermais');
    expect(kulturZuLnfCode(521)?.code).toBe('silomais');
    expect(kulturZuLnfCode(527)?.code).toBe('winterraps');
    expect(kulturZuLnfCode(601)?.code).toBe('kunstwiese');
    expect(kulturZuLnfCode(611)?.code).toBe('extensive_wiese');
    expect(kulturZuLnfCode(999)).toBeUndefined();
  });
  it('bestehende Codes bleiben erhalten', () => {
    for (const c of ['winterweizen', 'sommerweizen', 'dinkel', 'wintergerste', 'sommergerste', 'triticale', 'roggen', 'hafer', 'koernermais', 'silomais', 'zuckerrueben', 'futterrueben', 'kartoffeln', 'winterraps', 'sonnenblumen', 'soja', 'eiweisserbsen', 'ackerbohnen', 'kunstwiese', 'naturwiese', 'weide', 'extensive_wiese', 'gemuese', 'gruenduengung', 'zwischenfutter', 'brache', 'unbekannt']) {
      expect(KULTUREN.some((k) => k.code === c), c).toBe(true);
    }
    expect(kulturHolen('winterweizen').farbe).toBe('#e3b23c');
    expect(kulturFarbe('gibtsnicht')).toBe(kulturHolen('unbekannt').farbe);
  });
  it('Farben sind eindeutig', () => {
    const farben = KULTUREN.map((k) => k.farbe.toLowerCase());
    expect(new Set(farben).size).toBe(farben.length);
  });
  it('Regeldaten sind konsistent (pruefen)', () => {
    expect(pruefen().fehler).toEqual([]);
  });
});
