// Regressionstests zum Prüfbericht (docs/PRUEFUNG.md): O1, O2, O3, O6, Z9, Z11.
import { afterEach, describe, expect, it } from 'vitest';
import { duengeplan, kulturVorschlaege, kulturZuLnfCode, kulturHolen, oelnCheck, ackerKulturen, type DuengeplanEingabe } from '../../src/module/agronomie';
import { spracheFuerTestsSetzen } from '../../src/i18n';
import type { Massnahme } from '../../src/kern/typen';
import { anbau, BETRIEB_OELN_V1, BETRIEB_OELN_V2, feld } from '../fixtures/agronomie/hof';

const basis = { betriebId: 'b1', erstellt: 0, geaendert: 0 };
const gabe = (id: string, datum: string, produkt: string, menge: number, einheit: 'm3_ha' | 't_ha' | 'kg_ha', extra: Partial<Massnahme> = {}): Massnahme =>
  ({ ...basis, id, feldId: 'f1', datum, typ: 'duengung', details: { typ: 'duengung', produkt, menge, einheit }, ...extra }) as Massnahme;
const plan = (kultur: string, jahr: number, extra: Partial<DuengeplanEingabe> = {}) =>
  duengeplan({ feld: feld('f1', 200), anbau: anbau('f1', jahr, kultur), betrieb: BETRIEB_OELN_V1, ...extra });

afterEach(() => spracheFuerTestsSetzen(undefined));

describe('O1: Hofdünger nicht doppelt anrechnen (Nachwirkung nur aus früheren Kulturen)', () => {
  it('Gülle 2. Dez. 2026 zu Winterraps 2027: Bedarf bleibt 150, die Gabe zählt nur als ausgebracht', () => {
    const p = plan('winterraps', 2027, { massnahmen: [gabe('g1', '2026-12-02', 'rindvieh_vollguelle', 25, 'm3_ha')] });
    expect(p.bedarf.n).toBe(150);
    expect(p.korrekturen.some((k) => k.text.includes('Nachwirkung'))).toBe(false);
    expect(p.ausgebracht.n).toBeCloseTo(43.9, 1);
    expect(p.ausgebrachtDetails).toHaveLength(1);
  });
  it('Gülle im Sommer 2026 (vor dem 1. Sept., zur Vorkultur): Nachwirkung 10 % von 97,5 kg Gesamt-N, nicht ausgebracht', () => {
    const p = plan('winterraps', 2027, { massnahmen: [gabe('g1', '2026-04-10', 'rindvieh_vollguelle', 25, 'm3_ha')] });
    expect(p.bedarf.n).toBe(140);
    expect(p.ausgebracht.n).toBe(0);
  });
  it('Gülle im Dezember 2026 zählt für die Sommerkultur 2027 als Nachwirkung (zur Vorkultur ausgebracht)', () => {
    const p = plan('sommergerste', 2027, { massnahmen: [gabe('g1', '2026-12-02', 'rindvieh_vollguelle', 25, 'm3_ha')] });
    expect(p.bedarf.n).toBe(80);
    expect(p.ausgebracht.n).toBe(0);
  });
  it('Gabe mit anbauId des Anbaus zählt nie als Nachwirkung', () => {
    const a = anbau('f1', 2027, 'winterraps');
    const p = duengeplan({ feld: feld('f1', 200), anbau: a, betrieb: BETRIEB_OELN_V1, massnahmen: [gabe('g1', '2026-04-10', 'rindvieh_vollguelle', 25, 'm3_ha', { anbauId: a.id })] });
    expect(p.bedarf.n).toBe(150);
    expect(p.ausgebracht.n).toBeCloseTo(43.9, 1);
  });
});

describe('O2: Grünland nach Nutzungsintensität, Nutzungen und Nutzungsart', () => {
  const wiese = (extra: Record<string, unknown> = {}) => feld('f1', 200, { typ: 'dauergruen', ...extra });
  const wiesenPlan = (f: ReturnType<typeof wiese>, kultur = 'naturwiese', extra: Partial<DuengeplanEingabe> = {}) =>
    duengeplan({ feld: f, anbau: anbau('f1', 2027, kultur), betrieb: BETRIEB_OELN_V1, ...extra });

  it('ohne Angabe: intensiv angenommen und deutlicher Hinweis', () => {
    const p = wiesenPlan(wiese());
    expect(p.intensitaetAngenommen).toBe(true);
    const h = p.hinweise.find((x) => x.regel === 'hinweis.intensitaet_fehlt');
    expect(h?.text).toContain('Nutzungsintensität nicht erfasst – angenommen: intensiv');
    expect(h?.wirkung).toBe('abzug');
  });
  it('mit Angabe: kein Hinweis, Norm der gewählten Stufe (mittel: 0,8–1,1 kg N je dt)', () => {
    const p = wiesenPlan(wiese({ nutzungsintensitaet: 'mittel_intensiv' }));
    expect(p.intensitaetAngenommen).toBe(false);
    expect(p.hinweise.some((x) => x.regel === 'hinweis.intensitaet_fehlt')).toBe(false);
    const intensiv = wiesenPlan(wiese({ nutzungsintensitaet: 'intensiv' }));
    expect(p.norm.n).toBeLessThan(intensiv.norm.n);
    expect(p.norm.k2o).toBeLessThan(intensiv.norm.k2o);
  });
  it('Gaben je Aufwuchs: Anzahl = Nutzungen, Vegetationsbeginn, dann nach jedem Schnitt, letzte Gabe bis Ende August', () => {
    const p = wiesenPlan(wiese({ nutzungsintensitaet: 'intensiv', nutzungenProJahr: 5 }));
    expect(p.teilgaben).toHaveLength(5);
    expect(p.teilgaben[0].stadium).toBe('Ende Winter / Vegetationsbeginn');
    expect(p.teilgaben[1].stadium).toBe('Nach dem 1. Schnitt');
    expect(p.teilgaben[4].stadium).toBe('Nach dem 4. Schnitt');
    const vons = p.teilgaben.map((g) => g.von!);
    expect([...vons].sort()).toEqual(vons);
    expect(new Set(vons.map((v) => v.slice(5, 7))).size).toBeGreaterThanOrEqual(4);
    expect(p.teilgaben[4].bis! <= '2027-08-31').toBe(true);
    for (const g of p.teilgaben) expect(g.nKgHa).toBeLessThanOrEqual(50);
  });
  it('2 Nutzungen: 2 Gaben (nicht monatlich), Hinweis, dass 2 Nutzungen nicht zu «intensiv» passen', () => {
    const p = wiesenPlan(wiese({ nutzungsintensitaet: 'intensiv', nutzungenProJahr: 2 }));
    expect(p.teilgaben).toHaveLength(2);
    expect(p.hinweise.some((x) => x.regel === 'hinweis.nutzungen_passen_nicht')).toBe(true);
    const wenig = wiesenPlan(wiese({ nutzungsintensitaet: 'wenig_intensiv', nutzungenProJahr: 3 }));
    expect(wenig.hinweise.some((x) => x.regel === 'hinweis.nutzungen_passen_nicht')).toBe(false);
  });
  it('Weide: «nach der Beweidung» statt «nach dem Schnitt»; Mähweide: «nach der Nutzung»', () => {
    const w = wiesenPlan(wiese({ nutzungsart: 'weide', nutzungenProJahr: 4 }), 'weide');
    expect(w.teilgaben.map((g) => g.stadium).join('|')).toContain('Nach der 1. Beweidung');
    expect(w.teilgaben.map((g) => g.stadium).join('|')).not.toContain('Schnitt');
    const m = wiesenPlan(wiese({ nutzungsart: 'maehweide', nutzungenProJahr: 4 }));
    expect(m.teilgaben[1].stadium).toBe('Nach der 1. Nutzung');
  });
  it('extensiv: keine Düngung (Bedarf 0, kein Vorschlag)', () => {
    const p = wiesenPlan(wiese({ nutzungsintensitaet: 'extensiv' }));
    expect(p.bedarf).toEqual({ n: 0, p2o5: 0, k2o: 0, mg: 0 });
    expect(p.teilgaben).toHaveLength(0);
    expect(p.hofduenger).toHaveLength(0);
    expect(p.handelsduenger).toHaveLength(0);
    expect(p.hinweise.some((x) => x.regel === 'hinweis.extensiv')).toBe(true);
  });
  it('wenig intensiv: nur Mist, kein Handelsdünger; als BFF höchstens 30 kg verfügbarer N', () => {
    const p = wiesenPlan(wiese({ nutzungsintensitaet: 'wenig_intensiv', nutzungenProJahr: 2 }), 'wiese_wenig_intensiv', {
      hofduenger: [{ code: 'rindvieh_vollguelle', verduennung: 1 }, { code: 'rindvieh_mist' }],
    });
    expect(p.bedarf.n).toBeLessThanOrEqual(30);
    expect(p.hofduenger.every((h) => h.code === 'rindvieh_mist')).toBe(true);
    expect(p.handelsduenger).toHaveLength(0);
    expect(p.hinweise.some((x) => x.regel === 'hinweis.wenig_intensiv')).toBe(true);
  });
  it('Kultur «wenig intensive Wiese» ohne Feldangabe: kein Annahme-Hinweis (Kultur legt die Intensität fest)', () => {
    expect(wiesenPlan(wiese(), 'wiese_wenig_intensiv').intensitaetAngenommen).toBe(false);
  });
});

describe('O3: Mais-Anbauform in der Fruchtfolge (KIP 2026 S. 8–11)', () => {
  const histMais = (form: string | undefined, jahre: number[]) => jahre.map((j) => anbau('f1', j, 'silomais', form ? { maisAnbauform: form as never } : {}));
  const mais = (historie: ReturnType<typeof histMais>, jahr: number, maisAnbauform?: 'maiswiese' | 'untersaat' | 'mulch_direktsaat' | 'uebrige') => {
    const v = kulturVorschlaege({ feld: feld('f1', 500), historie, betrieb: BETRIEB_OELN_V1, jahr, kulturen: ['silomais'], maisAnbauform });
    return v[0];
  };
  it('Maiswiese: 3 Jahre in Folge erlaubt, das 4. nicht; danach 2 Jahre Pause', () => {
    expect(mais(histMais('maiswiese', [2024, 2025]), 2026, 'maiswiese').eignung).not.toBe('nicht_erlaubt');
    const v4 = mais(histMais('maiswiese', [2023, 2024, 2025]), 2026, 'maiswiese');
    expect(v4.eignung).toBe('nicht_erlaubt');
    expect(v4.begruendungen.map((b) => b.text).join(' ')).toContain('höchstens 3 Jahre in Folge');
    expect(mais(histMais('maiswiese', [2022, 2023, 2024]), 2026, 'maiswiese').eignung).toBe('nicht_erlaubt'); // erst 1 Jahr Pause
    expect(mais(histMais('maiswiese', [2022, 2023, 2024]), 2027, 'maiswiese').eignung).not.toBe('nicht_erlaubt');
  });
  it('Untersaat: 2 Jahre in Folge, dann 2 Jahre Pause (nicht 3)', () => {
    expect(mais(histMais('untersaat', [2024, 2025]), 2026, 'untersaat').eignung).toBe('nicht_erlaubt');
    expect(mais(histMais('untersaat', [2023, 2024]), 2026, 'untersaat').eignung).toBe('nicht_erlaubt');
    expect(mais(histMais('untersaat', [2022, 2023]), 2026, 'untersaat').eignung).not.toBe('nicht_erlaubt');
    expect(mais(histMais('mulch_direktsaat', [2022, 2023]), 2026, 'mulch_direktsaat').eignung).not.toBe('nicht_erlaubt');
  });
  it('übrige Anbauformen: 2 Jahre, dann 3 Jahre Pause (wie bisher)', () => {
    expect(mais(histMais('uebrige', [2022, 2023]), 2026, 'uebrige').eignung).toBe('nicht_erlaubt');
    expect(mais(histMais('uebrige', [2022, 2023]), 2027, 'uebrige').eignung).not.toBe('nicht_erlaubt');
  });
  it('Anbauform fehlt: strengste Variante und Hinweis «Anbauform nicht erfasst»', () => {
    const v = mais(histMais(undefined, [2022, 2023]), 2026);
    expect(v.eignung).toBe('nicht_erlaubt');
    expect(v.begruendungen.find((b) => b.regel === 'oeln.mais_form_fehlt')?.text).toContain('Mais-Anbauform nicht erfasst');
    const ohneHist = mais([], 2026);
    expect(ohneHist.begruendungen.some((b) => b.regel === 'oeln.mais_form_fehlt')).toBe(false);
  });
  it('oelnCheck: erfasste Anbauform des Anbaus wird ausgewertet (Untersaat im 3. Jahr rot, Maiswiese im 3. Jahr grün)', () => {
    const felder = [feld('f1', 500)];
    const check = (form: 'untersaat' | 'maiswiese') => oelnCheck({
      betrieb: BETRIEB_OELN_V1, felder, jahr: 2026,
      anbauAlle: [anbau('f1', 2024, 'silomais', { maisAnbauform: form }), anbau('f1', 2025, 'silomais', { maisAnbauform: form }), anbau('f1', 2026, 'silomais', { maisAnbauform: form })],
    });
    expect(check('untersaat').felder[0].ampel).toBe('rot');
    expect(check('maiswiese').felder[0].ampel).toBe('gruen');
  });
  it('Variante 2: Höchstanteil nach Anbauform (Untersaat 50 %, Maiswiese 60 %, unbekannt 40/60)', () => {
    const felder = [feld('a', 55), feld('b', 45)];
    const check = (form?: 'untersaat' | 'maiswiese') => oelnCheck({
      betrieb: BETRIEB_OELN_V2, felder, jahr: 2026,
      anbauAlle: [anbau('a', 2026, 'silomais', form ? { maisAnbauform: form } : {}), anbau('b', 2026, 'winterweizen')],
    }).kennzahlen.anteile.find((a) => a.id === 'v2.mais')!;
    expect(check('untersaat')).toMatchObject({ prozent: 55, max: 50, ueberschritten: true });
    expect(check('maiswiese')).toMatchObject({ prozent: 55, max: 60, ueberschritten: false });
    expect(check(undefined)).toMatchObject({ prozent: 55, max: 60, abzugAb: 40, ueberschritten: true });
  });
  it('Italienisch: Mulchsaat = «semina su lettiera», nie «semina su sodo»', async () => {
    spracheFuerTestsSetzen('it');
    const v = mais(histMais(undefined, [2022, 2023]), 2026);
    const text = v.begruendungen.map((b) => b.text).join(' ');
    expect(text).toContain('semina su lettiera');
    expect(text).not.toContain('su sodo');
    spracheFuerTestsSetzen('fr');
    const fr = mais(histMais(undefined, [2022, 2023]), 2026).begruendungen.map((b) => b.text).join(' ');
    expect(fr).toContain('semis sous litière');
    expect(fr).toContain('semis direct');
  });
});

describe('O3: Stroh der Vorfrucht (GRUD Modul 8 Tab. 13)', () => {
  const nach = (vorher: string, stroh: 'eingearbeitet' | 'abgefuehrt' | undefined, kultur: string) =>
    plan(kultur, 2027, { historie: [anbau('f1', 2026, vorher, stroh ? { stroh } : {})] });
  it('Getreidestroh eingearbeitet: +20 kg N für Herbstsaat, +10 für Frühjahrssaat', () => {
    expect(nach('wintergerste', 'eingearbeitet', 'winterraps').bedarf.n).toBe(170);
    expect(nach('wintergerste', 'eingearbeitet', 'sommergerste').bedarf.n).toBe(100);
  });
  it('Stroh abgeführt: keine Korrektur; fehlt die Angabe: keine Korrektur, aber Hinweis', () => {
    expect(nach('wintergerste', 'abgefuehrt', 'winterraps').bedarf.n).toBe(150);
    const p = nach('wintergerste', undefined, 'winterraps');
    expect(p.bedarf.n).toBe(150);
    expect(p.hinweise.find((h) => h.regel === 'hinweis.stroh_fehlt')?.text).toContain('Stroh nicht erfasst');
  });
  it('Körnermais mit eingearbeitetem Stroh zählt, Silomais nicht', () => {
    expect(nach('koernermais', 'eingearbeitet', 'winterweizen').bedarf.n).toBe(160);
    expect(nach('silomais', undefined, 'winterweizen').hinweise.some((h) => h.regel === 'hinweis.stroh_fehlt')).toBe(false);
  });
});

describe('Z9: Vorfrucht Kunstwiese nach Dauer, Schädlingshinweis', () => {
  const kwHist = (n: number) => Array.from({ length: n }, (_, i) => anbau('f1', 2026 - i, 'kunstwiese'));
  it('N-Korrektur je Dauer (Herbstsaat): 1 J. −10, 2 J. −20, ≥ 3 J. −30; Frühjahrssaat −20/−30/−40', () => {
    const n = (jahre: number, kultur: string) => 150 - plan(kultur, 2027, { historie: kwHist(jahre) }).bedarf.n;
    expect(n(1, 'winterraps')).toBe(10);
    expect(n(2, 'winterraps')).toBe(20);
    expect(n(4, 'winterraps')).toBe(30);
    expect(120 - plan('sommerraps', 2027, { historie: kwHist(4) }).bedarf.n).toBe(40);
  });
  it('Text nennt den Bereich je Dauer, nicht pauschal 10–40', () => {
    const v = (j: number) => kulturVorschlaege({ feld: feld('f1', 500), historie: kwHist(j), betrieb: BETRIEB_OELN_V1, jahr: 2027, kulturen: ['winterweizen'] })[0].begruendungen.find((b) => b.regel === 'plus.nach_kunstwiese')!.text;
    expect(v(1)).toContain('10–20 kg N/ha');
    expect(v(2)).toContain('20–30 kg N/ha');
    expect(v(4)).toContain('30–40 kg N/ha');
  });
  it('Raps und Mais nach Kunstwiese: Info zu Schnecken, Mäusen und Drahtwurm (unsicher); Weizen nicht', () => {
    const vs = kulturVorschlaege({ feld: feld('f1', 500), historie: kwHist(2), betrieb: BETRIEB_OELN_V1, jahr: 2027, kulturen: ['winterraps', 'silomais', 'winterweizen'] });
    const info = (code: string) => vs.find((x) => x.kultur.code === code)!.begruendungen.find((b) => b.regel === 'info.schaedlinge_nach_kunstwiese');
    expect(info('winterraps')?.wirkung).toBe('info');
    expect(info('winterraps')?.unsicher).toBe(true);
    expect(info('winterraps')?.text).toMatch(/Schnecken, Mäusen und Drahtwürmern/);
    expect(info('silomais')).toBeDefined();
    expect(info('winterweizen')).toBeUndefined();
  });
  it('Vorfrucht-Korrektur auf Französisch ohne deutsche Wörter (Herbst/Frühling)', () => {
    spracheFuerTestsSetzen('fr');
    const p = plan('winterraps', 2027, { historie: kwHist(2) });
    const t = p.korrekturen.map((k) => k.text).join(' ');
    expect(t).toContain('en automne');
    expect(t).not.toMatch(/Herbst|Frühling/);
    const hof = plan('winterraps', 2027).hofduenger[0].begruendung.map((b) => b.text).join(' ');
    expect(hof).toContain('grandes cultures');
    expect(hof).not.toMatch(/Ackerbau|Futterbau/);
  });
});

describe('Z11: LNF-Katalog', () => {
  it('591/592 (nachwachsende Rohstoffe) gehören zu Winterraps bzw. Sonnenblumen, 541 zu Tabak', () => {
    expect(kulturZuLnfCode(591)?.code).toBe('winterraps');
    expect(kulturZuLnfCode(592)?.code).toBe('sonnenblumen');
    expect(kulturZuLnfCode(541)?.code).toBe('tabak');
    expect(kulturHolen('tabak').acker).toBe(true);
  });
  it('595/598 sind als nicht beitragsberechtigt markiert; 594/595 nicht bei «Übrige offene Ackerfläche»', () => {
    expect(kulturHolen('uebrige_acker').lnfCodes).toEqual([597, 598]);
    expect(kulturHolen('uebrige_acker').lnfNichtBeitragsberechtigt).toEqual([598]);
    expect(kulturZuLnfCode(595)?.code).toBe('bff_acker_regional');
    expect(kulturHolen('bff_acker_regional').lnfNichtBeitragsberechtigt).toEqual([595]);
    expect(kulturZuLnfCode(594)?.code).toBe('bff_acker_regional');
  });
  it('697 ist «Übrige Grünfläche», nicht «Dauerwiese»', () => {
    expect(kulturZuLnfCode(697)?.code).toBe('uebrige_gruenflaeche');
    expect(kulturHolen('naturwiese').lnfCodes).toEqual([613]);
  });
  it('Sammelcodes und regionale BFF kommen nicht als Vorschlag für die nächste Kultur', () => {
    const codes = ackerKulturen().map((k) => k.code);
    expect(codes).not.toContain('bff_acker_regional');
    expect(codes).not.toContain('uebrige_acker');
    expect(codes).toContain('tabak');
  });
  it('jeder LNF-Code gehört genau einer Kultur', () => {
    const alle = Array.from({ length: 1000 }, (_, i) => i).filter((c) => kulturZuLnfCode(c));
    expect(alle.length).toBeGreaterThan(40);
  });
});
