import { describe, expect, it } from 'vitest';
import type { Feld } from '../../src/kern/typen';
import type { BlwFlaeche } from '../../src/module/karte/blw';
import { naechsteFeldNummer, schonVorhanden } from '../../src/module/karte/hinzufuegen';

describe('naechsteFeldNummer', () => {
  it('zählt nach der höchsten vorhandenen Nummer weiter', () => {
    expect(naechsteFeldNummer(['Feld 1', 'Hinter dem Stall', 'Feld 7', 'Feld 3'], 'Feld')).toBe(8);
  });
  it('beginnt bei 1 und ignoriert ähnliche Namen', () => {
    expect(naechsteFeldNummer(['Feldweg 3', 'Grossfeld 2'], 'Feld')).toBe(1);
  });
});

describe('schonVorhanden', () => {
  const quadrat = (x: number) => ({ type: 'Polygon' as const, coordinates: [[[x, 47], [x + 0.01, 47], [x + 0.01, 47.01], [x, 47.01], [x, 47]]] });
  const feld = { id: 'f', name: 'A', flaecheAren: 1, herkunft: 'blw', typ: 'acker', aktiv: true, betriebId: 'b', erstellt: 0, geaendert: 0, geometrie: quadrat(8), blw: { id: 'blw-1' } } as Feld;
  const flaeche = (id: string, mitte: [number, number]) => ({ schluessel: id, id, geometrie: quadrat(mitte[0]), mitte, nutzung: { de: '' }, flaecheM2: 1 }) as BlwFlaeche;

  it('erkennt dieselbe BLW-Kennung', () => {
    expect(schonVorhanden(flaeche('blw-1', [9, 46]), [feld])).toBe(true);
  });
  it('erkennt Flächen, deren Mitte in einem Feld liegt (z. B. zusammengeführte Felder)', () => {
    expect(schonVorhanden(flaeche('blw-2', [8.005, 47.005]), [feld])).toBe(true);
  });
  it('bietet andere Flächen an', () => {
    expect(schonVorhanden(flaeche('blw-3', [8.5, 47.005]), [feld])).toBe(false);
  });
});
