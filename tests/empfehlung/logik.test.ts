import { describe, expect, it } from 'vitest';
import type { Anbau, Feld, Lager, Tier } from '../../src/kern/typen';
import { duengeplan, kulturVorschlaege } from '../../src/module/agronomie';
import { bedarfAus, hofduengerBestimmen } from '../../src/module/empfehlung/logik/daten';
import { balkenDaten, rundeKg, terminText, vorschlagFormulieren } from '../../src/module/empfehlung/logik/duengtext';
import { checkFuerJahr, felderOhnePlanung, planungsHinweis, planungsZeilen, zusammenfassen } from '../../src/module/empfehlung/logik/oeln';
import { besteVorschlaege, wichtigsteBegruendungen } from '../../src/module/empfehlung/logik/vorschlag';
import { duengAnbauWaehlen, minZieljahr, zieljahrFuerFeld } from '../../src/module/empfehlung/logik/zeit';

const feld = (p: Partial<Feld>): Feld => ({ id: 'f', betriebId: 'b', erstellt: 0, geaendert: 0, name: 'A', flaecheAren: 200, herkunft: 'gezeichnet', typ: 'acker', aktiv: true, ...p });
const anbau = (p: Partial<Anbau>): Anbau => ({ id: `a${Math.random()}`, betriebId: 'b', erstellt: 0, geaendert: 0, feldId: 'f', jahr: 2026, kultur: 'winterweizen', art: 'haupt', ...p });
const betrieb = { label: 'oeln' as const, oelnVariante: 1 as const, hoehenzone: 'tal' as const };

describe('Zieljahr', () => {
  it('ab August mindestens das nächste Jahr', () => {
    expect(minZieljahr('2026-12-02')).toBe(2027);
    expect(minZieljahr('2026-05-02')).toBe(2026);
  });
  it('Jahr nach dem letzten Anbau, mindestens Mindestjahr', () => {
    expect(zieljahrFuerFeld([anbau({ jahr: 2026 })], '2026-12-02').jahr).toBe(2027);
    expect(zieljahrFuerFeld([anbau({ jahr: 2022 })], '2026-12-02').jahr).toBe(2027);
    expect(zieljahrFuerFeld([], '2026-12-02').jahr).toBe(2027);
    expect(zieljahrFuerFeld([anbau({ jahr: 2027, saat: '2026-10-01' })], '2026-12-02').jahr).toBe(2028);
  });
  it('blosse Planung bleibt Zieljahr', () => {
    const plan = anbau({ jahr: 2027 });
    expect(zieljahrFuerFeld([plan], '2026-12-02')).toEqual({ jahr: 2027, geplant: plan });
  });
});

describe('Anbau für die Düngung', () => {
  it('Herbst: nächstes Jahr, Frühling: laufendes', () => {
    const a26 = anbau({ jahr: 2026 });
    const a27 = anbau({ jahr: 2027 });
    expect(duengAnbauWaehlen([a26, a27], '2026-12-02')?.anbau).toBe(a27);
    expect(duengAnbauWaehlen([a26, a27], '2026-04-02')?.anbau).toBe(a26);
    expect(duengAnbauWaehlen([a26], '2026-12-02')).toBeUndefined();
  });
  it('Wiese wird fortgeschrieben, Acker nicht', () => {
    const w = anbau({ jahr: 2026, kultur: 'naturwiese' });
    const r = duengAnbauWaehlen([w], '2026-12-02');
    expect(r?.virtuell).toBe(true);
    expect(r?.anbau.jahr).toBe(2027);
    expect(duengAnbauWaehlen([w], '2026-12-02', false)).toBeUndefined();
  });
});

describe('Hofdünger', () => {
  const tier = { status: 'aktiv', gruppe: 'laktierend' } as Tier;
  it('Lager hat Vorrang, sonst Annahme bei Tieren, sonst keiner', () => {
    expect(hofduengerBestimmen([{ art: 'mist' } as Lager], [tier])).toEqual({ vorrat: [{ code: 'rindvieh_mist' }], angenommen: false });
    expect(hofduengerBestimmen([], [tier]).angenommen).toBe(true);
    expect(hofduengerBestimmen([], []).vorrat).toEqual([]);
  });
  it('Raufutterbedarf', () => {
    expect(bedarfAus([tier]).raufutterBedarf).toBe('hoch');
    expect(bedarfAus([]).raufutterBedarf).toBe('tief');
  });
});

describe('Düngungstext', () => {
  const f = feld({});
  const a = anbau({ jahr: 2027, kultur: 'winterweizen' });
  const plan = duengeplan({ feld: f, anbau: a, betrieb, hofduenger: [{ code: 'rindvieh_vollguelle', verduennung: 1 }] });
  it('rundet kg auf 5', () => {
    expect(rundeKg(147)).toBe(145);
    expect(rundeKg(7.4)).toBe(7);
  });
  it('Termine', () => {
    expect(terminText('2027-03-01', '2027-03-20')).toBe('im März');
    expect(terminText('2027-02-20', '2027-03-15')).toBe('von Februar bis März');
  });
  it('Vorschlag in Alltagssprache mit Produkt und Termin', () => {
    const v = vorschlagFormulieren(plan);
    expect(v.gedeckt).toBe(false);
    expect(v.zusammenfassung).toMatch(/^Noch ca\. /);
    expect(v.zusammenfassung).toMatch(/Gülle|Ammonsalpeter/);
  });
  it('Balken: gerundet, Anteil 0–1', () => {
    for (const b of balkenDaten(plan)) {
      expect(b.anteil).toBeGreaterThanOrEqual(0);
      expect(b.anteil).toBeLessThanOrEqual(1);
      expect(b.bedarf % 5 === 0 || b.bedarf < 10).toBe(true);
    }
  });
});

describe('Vorschläge', () => {
  const f = feld({});
  const hist = [anbau({ jahr: 2025, kultur: 'kunstwiese' }), anbau({ jahr: 2026, kultur: 'kunstwiese' })];
  const liste = kulturVorschlaege({ feld: f, historie: hist, betrieb, jahr: 2027 });
  it('höchstens 3, nie nicht erlaubt, möglichst verschiedene Gruppen', () => {
    const b = besteVorschlaege(liste, 3);
    expect(b).toHaveLength(3);
    expect(b.every((v) => v.eignung !== 'nicht_erlaubt')).toBe(true);
    expect(new Set(b.map((v) => v.kultur.ffGruppe)).size).toBeGreaterThan(1);
  });
  it('Karten zeigen höchstens 2 Begründungen', () => {
    expect(wichtigsteBegruendungen(liste[0], 2).length).toBeLessThanOrEqual(2);
  });
});

describe('ÖLN und Planung', () => {
  const felder = [feld({ id: 'f1', name: 'B', flaecheAren: 200 }), feld({ id: 'f2', name: 'A', flaecheAren: 200 }), feld({ id: 'w', name: 'Wiese', typ: 'dauergruen' })];
  const anb = [anbau({ feldId: 'f1', jahr: 2026, kultur: 'winterraps' }), anbau({ feldId: 'f2', jahr: 2026, kultur: 'silomais' }), anbau({ feldId: 'f1', jahr: 2027, kultur: 'winterraps' })];
  it('Planungsliste nur Ackerfelder, nach Name', () => {
    const z = planungsZeilen(felder, anb, 2027);
    expect(z.map((x) => x.feld.name)).toEqual(['A', 'B']);
    expect(felderOhnePlanung(felder, anb, 2027).map((f) => f.name)).toEqual(['A']);
  });
  it('Raps nach Raps verletzt die Anbaupause', () => {
    const r = checkFuerJahr({ betrieb: betrieb as never, felder, anbau: [...anb, anbau({ feldId: 'f2', jahr: 2027, kultur: 'zuckerrueben' })] }, 2027);
    const z = zusammenfassen(r);
    expect(z.ampel).toBe('rot');
    expect(z.text).toMatch(/Anbaupause/);
  });
  it('ohne Anbau: grau', () => {
    const r = checkFuerJahr({ betrieb: betrieb as never, felder, anbau: [] }, 2027);
    expect(zusammenfassen(r).ampel).toBe('grau');
  });
  it('Heute-Hinweis nur im Herbst', () => {
    expect(planungsHinweis(felder, anb, '2026-12-02')?.felder.map((f) => f.name)).toEqual(['A']);
    expect(planungsHinweis(felder, anb, '2026-04-02')).toBeUndefined();
  });
});
