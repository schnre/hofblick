import { describe, expect, it } from 'vitest';
import type { Anbau, Bodenprobe, Feld, Massnahme } from '../../src/kern/typen';
import { zusammenfuehrenPlanen } from '../../src/module/karte/zusammenfuehren';

const basis = { betriebId: 'b', erstellt: 0, geaendert: 0 };
const ring = (x: number) => [[8.9 + x, 47.6], [8.901 + x, 47.6], [8.901 + x, 47.601], [8.9 + x, 47.601], [8.9 + x, 47.6]];
const feld = (id: string, aren: number, x: number, extra: Partial<Feld> = {}): Feld => ({
  ...basis, id, name: id, flaecheAren: aren, herkunft: 'blw', typ: 'acker', aktiv: true,
  geometrie: { type: 'Polygon', coordinates: [ring(x)] }, ...extra,
});
const anbau = (id: string, feldId: string, jahr: number, kultur: string): Anbau => ({ ...basis, id, feldId, jahr, kultur, art: 'haupt' });
const arbeit = (id: string, feldId: string, extra: Partial<Massnahme> = {}): Massnahme => ({
  ...basis, id, feldId, datum: '2026-04-01', typ: 'notiz', details: { typ: 'notiz' }, ...extra,
});

describe('zusammenfuehrenPlanen', () => {
  const gross = feld('gross', 120, 0, { notiz: 'Drainage' });
  const klein = feld('klein', 30, 0.001, { notiz: 'Nasse Ecke' });

  it('behält das grösste Feld, summiert die Fläche und vereinigt den Umriss', () => {
    const p = zusammenfuehrenPlanen([klein, gross], [], [], [])!;
    expect(p.ziel.id).toBe('gross');
    expect(p.felderWeg.map((f) => f.id)).toEqual(['klein']);
    expect(p.zielNeu.flaecheAren).toBe(150);
    expect(p.zielNeu.name).toBe('gross');
    expect(p.zielNeu.geometrie?.type).toBe('Polygon');
    expect(p.zielNeu.notiz).toBe('Drainage\nNasse Ecke');
  });

  it('nimmt pro Jahr den Anbau des grösseren Felds und hängt die Arbeiten um', () => {
    const p = zusammenfuehrenPlanen(
      [gross, klein],
      [anbau('a1', 'gross', 2026, 'winterweizen'), anbau('a2', 'klein', 2026, 'silomais'), anbau('a3', 'klein', 2025, 'kunstwiese')],
      [arbeit('m1', 'klein', { anbauId: 'a2' }), arbeit('m2', 'klein', { anbauId: 'a3' })],
      [],
    )!;
    expect(p.anbauWeg.map((a) => a.id)).toEqual(['a2']);
    expect(p.anbauUmziehen).toEqual([expect.objectContaining({ id: 'a3', feldId: 'gross' })]);
    expect(p.massnahmenUmziehen).toEqual([
      expect.objectContaining({ id: 'm1', feldId: 'gross', anbauId: 'a1' }),
      expect.objectContaining({ id: 'm2', feldId: 'gross', anbauId: 'a3' }),
    ]);
  });

  it('zählt eine Gruppenarbeit über beide Felder nur einmal', () => {
    const p = zusammenfuehrenPlanen([gross, klein], [], [
      arbeit('g-gross', 'gross', { gruppeId: 'g1' }), arbeit('g-klein', 'klein', { gruppeId: 'g1' }), arbeit('andere', 'klein', { gruppeId: 'g2' }),
    ], [])!;
    expect(p.massnahmenWeg.map((m) => m.id)).toEqual(['g-klein']);
    expect(p.massnahmenUmziehen.map((m) => m.id)).toEqual(['andere']);
  });

  it('zieht Bodenproben um', () => {
    const probe: Bodenprobe = { ...basis, id: 'b1', feldId: 'klein', datum: '2020-01-01' };
    const p = zusammenfuehrenPlanen([gross, klein], [], [], [probe])!;
    expect(p.bodenprobenUmziehen).toEqual([expect.objectContaining({ id: 'b1', feldId: 'gross' })]);
  });

  it('braucht mindestens zwei Felder', () => {
    expect(zusammenfuehrenPlanen([gross], [], [], [])).toBeUndefined();
  });
});
