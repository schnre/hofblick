import { describe, expect, it } from 'vitest';
import { gruppeFuer, gruppieren, tageszeit } from '../../src/module/heute/gruppieren';
import type { HeuteEintrag } from '../../src/kern/typen';

const HEUTE = '2026-12-10';

function eintrag(titel: string, faellig: string | undefined, prioritaet: HeuteEintrag['prioritaet'] = 'mittel'): HeuteEintrag {
  return { id: titel, modul: 'test', titel, faellig, prioritaet };
}

describe('gruppeFuer', () => {
  it('ordnet nach Fälligkeit relativ zu heute', () => {
    expect(gruppeFuer('2026-12-09', HEUTE)).toBe('ueberfaellig');
    expect(gruppeFuer('2026-12-10', HEUTE)).toBe('heute');
    expect(gruppeFuer('2026-12-11', HEUTE)).toBe('woche');
    expect(gruppeFuer('2026-12-17', HEUTE)).toBe('woche');
    expect(gruppeFuer('2026-12-18', HEUTE)).toBe('spaeter');
  });

  it('Einträge ohne Datum sind Hinweise', () => {
    expect(gruppeFuer(undefined, HEUTE)).toBe('hinweise');
  });
});

describe('gruppieren', () => {
  it('gibt die Gruppen in fester Reihenfolge aus und lässt leere weg', () => {
    const gruppen = gruppieren(
      [
        eintrag('Hinweis', undefined),
        eintrag('Spät', '2027-02-01'),
        eintrag('Morgen', '2026-12-11'),
        eintrag('Gestern', '2026-12-09'),
      ],
      HEUTE,
    );
    expect(gruppen.map((g) => g.schluessel)).toEqual(['ueberfaellig', 'woche', 'spaeter', 'hinweise']);
  });

  it('sortiert innerhalb einer Gruppe nach Priorität, dann nach Datum', () => {
    const gruppen = gruppieren(
      [
        eintrag('tief-früh', '2026-12-05', 'tief'),
        eintrag('mittel-spät', '2026-12-08', 'mittel'),
        eintrag('hoch-spät', '2026-12-09', 'hoch'),
        eintrag('mittel-früh', '2026-12-02', 'mittel'),
      ],
      HEUTE,
    );
    expect(gruppen).toHaveLength(1);
    expect(gruppen[0].eintraege.map((e) => e.titel)).toEqual(['hoch-spät', 'mittel-früh', 'mittel-spät', 'tief-früh']);
  });

  it('sortiert überfällige Einträge innerhalb der Priorität nach Datum', () => {
    const [g] = gruppieren(
      [eintrag('neu', '2026-12-08', 'hoch'), eintrag('alt', '2026-12-01', 'hoch')],
      HEUTE,
    );
    expect(g.eintraege.map((e) => e.titel)).toEqual(['alt', 'neu']);
  });

  it('liefert für keine Einträge keine Gruppen', () => {
    expect(gruppieren([], HEUTE)).toEqual([]);
  });
});

describe('tageszeit', () => {
  it('teilt die Stunden in Morgen, Tag und Abend', () => {
    expect(tageszeit(5)).toBe('morgen');
    expect(tageszeit(10)).toBe('morgen');
    expect(tageszeit(11)).toBe('tag');
    expect(tageszeit(17)).toBe('tag');
    expect(tageszeit(18)).toBe('abend');
    expect(tageszeit(2)).toBe('abend');
  });
});
