import { describe, expect, it } from 'vitest';
import { duengeplan } from '../../src/module/agronomie';
import { vorschlagFormulieren } from '../../src/module/empfehlung/logik/duengtext';
import { anbau, BETRIEB_OELN_V1, feld } from '../fixtures/agronomie/hof';

describe('Düngevorschlag in Alltagssprache: Hofdünger in Gaben', () => {
  it('Raps mit Tieren: Gülle und Ammonsalpeter in derselben Gabe, nie mehr als 30 m³ je Gabe', () => {
    const p = duengeplan({ feld: feld('f1', 200), anbau: anbau('f1', 2027, 'winterraps'), betrieb: BETRIEB_OELN_V1, hofduenger: [{ code: 'rindvieh_vollguelle', verduennung: 1 }] });
    const v = vorschlagFormulieren(p);
    expect(v.schritte).toHaveLength(2);
    for (const s of v.schritte) {
      expect(s.text).toMatch(/ca\. 30 m³\/ha Rindvieh-Vollgülle 1:1 und ca\. \d+ kg verfügbarer N als Ammonsalpeter/);
      expect(s.text).not.toContain('Gaben zu je');
    }
    expect(v.zusammenfassung).not.toMatch(/\b(85|100|185) m³/);
  });
});
