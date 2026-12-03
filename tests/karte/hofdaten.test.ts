import { describe, expect, it } from 'vitest';
import type { Anbau, Feld } from '../../src/kern/typen';
import { kulturenProFeld, kulturFuerFeld, legende } from '../../src/module/karte/hofdaten';

const anbau = (feldId: string, jahr: number, kultur: string, extra: Partial<Anbau> = {}): Anbau =>
  ({ id: `${feldId}${jahr}${kultur}`, betriebId: 'b', erstellt: 1, geaendert: 1, feldId, jahr, kultur, art: 'haupt', ...extra });
const feld = (id: string, aren: number, mitGeometrie = true): Feld => ({
  id, betriebId: 'b', erstellt: 1, geaendert: 1, name: id, flaecheAren: aren, herkunft: 'blw', typ: 'acker', aktiv: true,
  geometrie: mitGeometrie ? { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } : undefined,
});

describe('kulturFuerFeld', () => {
  const liste = [anbau('a', 2026, 'winterweizen'), anbau('a', 2025, 'silomais'), anbau('b', 2025, 'kunstwiese'), anbau('c', 2027, 'hafer'),
    anbau('d', 2026, 'gruenduengung', { art: 'gruenduengung' }), anbau('d', 2026, 'soja')];
  it('nimmt die Kultur des Jahres', () => {
    expect(kulturFuerFeld(liste, 'a', 2026)).toEqual({ kultur: 'winterweizen', jahr: 2026, aktuell: true });
  });
  it('fällt auf das letzte frühere Jahr zurück', () => {
    expect(kulturFuerFeld(liste, 'b', 2026)).toEqual({ kultur: 'kunstwiese', jahr: 2025, aktuell: false });
  });
  it('zeigt keine späteren Jahre und ignoriert Zwischenfrüchte', () => {
    expect(kulturFuerFeld(liste, 'c', 2026)).toBeUndefined();
    expect(kulturFuerFeld(liste, 'd', 2026)?.kultur).toBe('soja');
    expect(kulturFuerFeld(liste, 'x', 2026)).toBeUndefined();
  });
});

describe('legende', () => {
  it('fasst Kulturen zusammen, sortiert nach Fläche, «ohne Kultur» zuletzt', () => {
    const felder = [feld('a', 100), feld('b', 300), feld('c', 50), feld('d', 900), feld('e', 10, false)];
    const infos = kulturenProFeld(felder, [anbau('a', 2026, 'hafer'), anbau('b', 2026, 'hafer'), anbau('c', 2026, 'soja')], 2026);
    expect(legende(felder, infos)).toEqual([
      { kultur: 'hafer', anzahl: 2, aren: 400 },
      { kultur: 'soja', anzahl: 1, aren: 50 },
      { kultur: undefined, anzahl: 1, aren: 900 },
    ]);
  });
});
