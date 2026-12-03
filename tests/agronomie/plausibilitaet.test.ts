// Plausibilität der Düngevorschläge (Testbetrieb Thurgau): keine absurden Mengen pro Gabe oder pro Kultur.
import { describe, expect, it } from 'vitest';
import {
  duengeplan, duengerHolen, GAENGIGE_KULTUREN, kulturVorschlaege, MAX_FAKTOR_FUTTERBAU, MAX_GUELLE_GABE_M3, MAX_HOF_GABEN, MAX_K2O_GABE_KG, MAX_MG_GABE_KG, MAX_N_GABE_KG, MAX_P2O5_GABE_KG,
  MAX_PRODUKT_GABE_KG, naehrstoffeBerechnen, NORMEN, oelnCheck, type Duengeplan,
} from '../../src/module/agronomie';
import { t as tAgro } from '../../src/module/agronomie/texte';
import type { Anbau, Bodenprobe } from '../../src/kern/typen';
import { anbau, BETRIEB_OELN_V1, BETRIEB_OELN_V2, feld } from '../fixtures/agronomie/hof';

const f = feld('f1', 200);
const basis = { betriebId: 'b1', erstellt: 0, geaendert: 0 };
const probe = (extra: Partial<Bodenprobe>): Bodenprobe => ({ ...basis, id: 'bp', feldId: 'f1', datum: '2024-04-01', ...extra });
const GUELLE = [{ code: 'rindvieh_vollguelle', verduennung: 1 }];
const HUEGEL = { ...BETRIEB_OELN_V1, hoehenzone: 'huegel' as const };
const mengeGabe = (p: Duengeplan, produkt: string) => p.handelsduenger.find((h) => h.code === produkt)?.mengeProGabe ?? 0;

/** Kg Nährstoff-Gehalt in % eines Handelsdüngers (für die Prüfung pro Gabe). */
const gehalt = (code: string, n: 'n' | 'p2o5' | 'k2o' | 'mg') => (duengerHolen(code)!.gehalte[n === 'n' ? 'nVerfuegbar' : n] ?? 0) / 100;

describe('Winterraps mit Tieren (Hofdünger angenommen, kein Lager)', () => {
  const p = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'winterraps'), betrieb: BETRIEB_OELN_V1, hofduenger: GUELLE });
  it('keine Gülle-Einzelgabe über 40 m³/ha (verdünnt), höchstens 3 Gaben, Gesamtmenge plausibel', () => {
    const g = p.hofduenger[0];
    expect(g.mengeProGabe).toBeLessThanOrEqual(40);
    expect(g.gaben).toBeLessThanOrEqual(MAX_HOF_GABEN.acker);
    expect(g.menge).toBeLessThanOrEqual(MAX_HOF_GABEN.acker * MAX_GUELLE_GABE_M3.acker);
    expect(g.menge).toBeGreaterThanOrEqual(40); // Gülle wird eingeplant, nicht nur Mineraldünger
    for (const tg of p.teilgaben) if (tg.produkt?.code === 'rindvieh_vollguelle') expect(tg.produkt.menge).toBeLessThanOrEqual(MAX_GUELLE_GABE_M3.acker);
  });
  it('N: Gülle in praxistauglichen Gaben, Rest Ammonsalpeter; Summe deckt den Bedarf von 150 kg N', () => {
    expect(p.bedarf.n).toBe(150);
    expect(p.handelsduenger.some((h) => h.code === 'ammonsalpeter')).toBe(true);
    expect(p.restNachVorschlag.n).toBeLessThan(10);
    const nSumme = p.hofduenger.reduce((s, h) => s + (h.naehrstoffe.nVerfuegbar ?? 0), 0) + (p.handelsduenger.find((h) => h.code === 'ammonsalpeter')?.naehrstoffe.nVerfuegbar ?? 0);
    expect(nSumme).toBeGreaterThan(140);
    expect(nSumme).toBeLessThan(160); // vorher 185 m³ Gülle für 150 kg N
  });
  it('jede N-Gabe: Gülle (≤ 30 m³) und Mineraldünger zusammen ≈ Gabenmenge', () => {
    for (const tg of p.teilgaben) {
      const n = (tg.produkt?.naehrstoffe.nVerfuegbar ?? 0) + (tg.ergaenzung?.naehrstoffe.nVerfuegbar ?? 0);
      expect(n).toBeGreaterThan(tg.nKgHa - 10);
      expect(n).toBeLessThanOrEqual(tg.nKgHa + 3);
    }
  });
  it('N-Ausnutzung Gülle im Ackerbau 45 % des Gesamt-N (GRUD Modul 4 Tab. 7); verdünnt 1:1 halber Gehalt je m³', () => {
    expect(duengerHolen('rindvieh_vollguelle')!.nAusnutzung).toEqual({ acker: 0.45, futterbau: 0.55 });
    expect(naehrstoffeBerechnen('rindvieh_vollguelle', 30, 1).nVerfuegbar).toBeCloseTo(26.3, 1);
    expect(naehrstoffeBerechnen('rindvieh_vollguelle', 30, 1, 'futterbau').nVerfuegbar).toBeCloseTo(32.2, 1);
  });
  it('ohne Hofdünger: nur Handelsdünger, N in zwei Gaben mit höchstens 80 kg N', () => {
    const o = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'winterraps'), betrieb: BETRIEB_OELN_V1, hofduenger: [] });
    expect(o.hofduenger).toEqual([]);
    expect(o.teilgaben.every((g) => (g.produkt?.naehrstoffe.nVerfuegbar ?? 0) <= MAX_N_GABE_KG.acker + 1)).toBe(true);
  });
});

describe('Intensive Dauerwiese «Im Moos» (650 m, Klasse B für P und K)', () => {
  const proben = [probe({ klasseP: 'B', klasseK: 'B', klasseMg: 'C' })];
  const ohne = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'naturwiese'), betrieb: HUEGEL, hofduenger: [], bodenproben: proben });
  const mit = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'naturwiese'), betrieb: HUEGEL, hofduenger: GUELLE, bodenproben: proben });

  it('Versorgungsklassen-Faktor im Futterbau höchstens 1,2 (GRUD Modul 2 Tab. 11): P 99 → 119, K 327 → 392', () => {
    expect(ohne.norm).toMatchObject({ n: 145, p2o5: 99, k2o: 327 });
    expect(ohne.bedarf.p2o5).toBe(119);
    expect(ohne.bedarf.k2o).toBe(392);
    expect(ohne.korrekturen.find((k) => k.naehrstoff === 'k2o')!.wert).toBe(MAX_FAKTOR_FUTTERBAU.intensiv);
    expect(ohne.korrekturen.find((k) => k.naehrstoff === 'k2o')!.quelle.kurz).toContain('Modul 2');
  });
  it('wenig intensive Wiese: Klasse A (1,5) wird auf 1,0 begrenzt', () => {
    const w = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'wiese_wenig_intensiv'), betrieb: HUEGEL, bodenproben: [probe({ klasseP: 'A', klasseK: 'A', klasseMg: 'A' })] });
    expect(w.bedarf.p2o5).toBe(w.norm.p2o5);
    expect(w.bedarf.k2o).toBe(w.norm.k2o);
  });
  it('ohne Hofdünger: kein Produkt über der Einzelgabe-Grenze, höchstens 3 Gaben für P/K/Mg', () => {
    for (const h of ohne.handelsduenger) {
      expect(h.mengeProGabe).toBeLessThanOrEqual(MAX_PRODUKT_GABE_KG);
      expect(h.gaben).toBeLessThanOrEqual(5);
    }
    expect(mengeGabe(ohne, 'ammonsalpeter')).toBeLessThanOrEqual(MAX_N_GABE_KG.futterbau / gehalt('ammonsalpeter', 'n') + 5); // ≤ 50 kg N je Gabe
    const kali = ohne.handelsduenger.find((h) => h.code === 'kaliumchlorid')!;
    expect(kali.mengeProGabe * gehalt('kaliumchlorid', 'k2o')).toBeLessThanOrEqual(MAX_K2O_GABE_KG.futterbau + 3);
    expect(kali.mengeProGabe).toBeLessThanOrEqual(210); // vorher 710 kg in einer Gabe
    expect(kali.gaben).toBeLessThanOrEqual(3);
    const sp = ohne.handelsduenger.find((h) => h.code === 'superphosphat')!;
    expect(sp.mengeProGabe * gehalt('superphosphat', 'p2o5')).toBeLessThanOrEqual(MAX_P2O5_GABE_KG + 3);
    const mg = ohne.handelsduenger.find((h) => h.code === 'kieserit')!;
    expect(mg.mengeProGabe * gehalt('kieserit', 'mg')).toBeLessThanOrEqual(MAX_MG_GABE_KG + 1);
    // Gesamtmengen im plausiblen Bereich
    expect(ohne.handelsduenger.find((h) => h.code === 'ammonsalpeter')!.menge).toBeLessThan(600);
    expect(sp.menge).toBeLessThan(800);
    expect(kali.menge).toBeLessThan(700);
  });
  it('mit Tieren: Hofdünger deckt den grössten Teil von P und K, Gaben ≤ 25 m³, höchstens 5 Gaben', () => {
    const g = mit.hofduenger[0];
    expect(g.mengeProGabe).toBeLessThanOrEqual(MAX_GUELLE_GABE_M3.futterbau);
    expect(g.gaben).toBeLessThanOrEqual(MAX_HOF_GABEN.futterbau);
    expect(g.naehrstoffe.p2o5! / mit.bedarf.p2o5).toBeGreaterThan(0.7);
    expect(g.naehrstoffe.k2o! / mit.bedarf.k2o).toBeGreaterThan(0.9);
    expect(mit.handelsduenger.some((h) => ['kaliumchlorid', 'kaliumsulfat', 'kieserit'].includes(h.code))).toBe(false);
    expect(mit.hinweise.map((h) => h.regel)).toContain('hinweis.hof_deckt_pkmg');
  });
  it('N-Gaben: gleichmässig, höchstens 50 kg N, keine Restgabe von wenigen kg', () => {
    for (const tg of ohne.teilgaben) {
      expect(tg.nKgHa).toBeGreaterThanOrEqual(20);
      expect(tg.nKgHa).toBeLessThanOrEqual(50);
    }
  });
});

describe('Weide: Hofdünger nicht über dem Entzug', () => {
  it('Gülle auf der Weide begrenzt durch den Kali-Entzug (Tab. 3a, Stallhaltung)', () => {
    const p = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'weide'), betrieb: BETRIEB_OELN_V1, hofduenger: GUELLE });
    expect(p.hofduenger[0].naehrstoffe.k2o!).toBeLessThanOrEqual(1.12 * 110 + 8);
    expect(p.hofduenger[0].mengeProGabe).toBeLessThanOrEqual(MAX_GUELLE_GABE_M3.futterbau);
  });
});

describe('Alle Kulturen: nie absurde Mengen', () => {
  const kulturen = NORMEN.map((n) => n.kultur).concat(['naturwiese', 'weide', 'kunstwiese', 'wiese_wenig_intensiv']);
  for (const hof of [GUELLE, [], [{ code: 'rindvieh_vollguelle', verduennung: 1 }, { code: 'rindvieh_mist' }]]) {
    for (const k of kulturen) {
      it(`${k} (${hof.length} Hofdünger)`, () => {
        const p = duengeplan({ feld: f, anbau: anbau('f1', 2027, k), betrieb: HUEGEL, hofduenger: hof, bodenproben: [probe({ klasseP: 'A', klasseK: 'B', klasseMg: 'B' })] });
        const nutzung = p.nutzung;
        for (const h of p.hofduenger) {
          const max = duengerHolen(h.code)!.maxGabe![nutzung]!;
          expect(h.mengeProGabe).toBeLessThanOrEqual(max);
          expect(h.gaben).toBeLessThanOrEqual(MAX_HOF_GABEN[nutzung]);
        }
        for (const tg of p.teilgaben) for (const x of [tg.produkt, tg.ergaenzung]) {
          if (x && duengerHolen(x.code)!.art.startsWith('hofduenger')) expect(x.menge).toBeLessThanOrEqual(duengerHolen(x.code)!.maxGabe![nutzung]!);
          if (x && x.einheit === 'kg_ha') expect(x.naehrstoffe.nVerfuegbar!).toBeLessThanOrEqual(MAX_N_GABE_KG[nutzung] + 2);
        }
        for (const h of p.handelsduenger) {
          expect(h.mengeProGabe).toBeLessThanOrEqual(MAX_PRODUKT_GABE_KG + 5);
          const nae = naehrstoffeBerechnen(h.code, h.mengeProGabe);
          expect(nae.p2o5 ?? 0).toBeLessThanOrEqual(MAX_P2O5_GABE_KG + 3);
          expect(nae.k2o ?? 0).toBeLessThanOrEqual(MAX_K2O_GABE_KG[nutzung] + 3);
        }
        // Gesamt-N aus Vorschlag nie weit über dem Bedarf
        const nSumme = p.hofduenger.reduce((s, h) => s + (h.naehrstoffe.nVerfuegbar ?? 0), 0) + p.handelsduenger.reduce((s, h) => s + (h.naehrstoffe.nVerfuegbar ?? 0), 0);
        expect(nSumme).toBeLessThanOrEqual(p.rest.n + 10); // Rundung auf 5 kg Produkt je Gabe
      });
    }
  }
});

describe('Hinweise und Texte', () => {
  it('Bodenprobe älter als 10 Jahre: Hinweis genau einmal', () => {
    const p = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'winterraps'), betrieb: BETRIEB_OELN_V1, stichtag: '2026-12-02', bodenproben: [probe({ datum: '2015-10-10', klasseP: 'B' }), probe({ id: 'bp0', datum: '2014-10-10' })] });
    expect(p.hinweise.filter((h) => h.regel === 'hinweis.bodenprobe_alt')).toHaveLength(1);
    expect(p.hinweise.filter((h) => h.text.includes('Jahre alt'))).toHaveLength(1);
    const texte = p.hinweise.map((h) => `${h.regel}|${h.text}`);
    expect(new Set(texte).size).toBe(texte.length);
  });
  it('«Nach Kunstwiese»: Einzahl bei 1 Jahr, Mehrzahl bei mehreren; nie «Jahr(e)»', () => {
    const eins = kulturVorschlaege({ feld: f, historie: [anbau('f1', 2026, 'kunstwiese')], betrieb: BETRIEB_OELN_V1 }).find((v) => v.kultur.code === 'winterweizen')!;
    const mehr = kulturVorschlaege({ feld: f, historie: [anbau('f1', 2025, 'kunstwiese'), anbau('f1', 2026, 'kunstwiese')], betrieb: BETRIEB_OELN_V1 }).find((v) => v.kultur.code === 'winterweizen')!;
    expect(eins.begruendungen.find((b) => b.regel === 'plus.nach_kunstwiese')!.text).toContain('Nach Kunstwiese (1 Jahr):');
    expect(mehr.begruendungen.find((b) => b.regel === 'plus.nach_kunstwiese')!.text).toContain('Nach Kunstwiese (2 Jahre):');
    expect(tAgro('jahreEins')).toBe('1 Jahr');
    const korr = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'winterweizen'), betrieb: BETRIEB_OELN_V1, historie: [anbau('f1', 2026, 'kunstwiese')] }).korrekturen.map((k) => k.text).join(' ');
    expect(korr).toContain('Kunstwiese (1 Jahr)');
    const alle = [...eins.begruendungen, ...mehr.begruendungen].map((b) => b.text).join(' ');
    expect(alle).not.toContain('Jahr(e)');
  });
  it('Anbaupause: «1 Jahr» / «2 Jahre» statt «Jahr(e)»', () => {
    const v = kulturVorschlaege({ feld: f, historie: [anbau('f1', 2026, 'winterraps')], betrieb: BETRIEB_OELN_V1 }).find((x) => x.kultur.code === 'winterraps')!;
    const text = v.begruendungen.find((b) => b.regel === 'oeln.raps')!.text;
    expect(text).toContain('braucht 3 Jahre Pause, es sind erst 0 Jahre');
  });
});

describe('kulturVorschlaege: Reihenfolge bei gleichen Punkten', () => {
  const vor = (anbauAlle?: Anbau[]) => kulturVorschlaege({ feld: f, historie: [], betrieb: BETRIEB_OELN_V1, jahr: 2027, felder: anbauAlle ? [f] : undefined, anbauAlle });
  it('gängige Kulturen vor selteneren, dann nach Code: Winterweizen vor Futterweizen und Hartweizen', () => {
    const v = vor();
    const idx = (c: string) => v.findIndex((x) => x.kultur.code === c);
    const gleich = (a: string, b: string) => v[idx(a)].punkte === v[idx(b)].punkte && v[idx(a)].eignung === v[idx(b)].eignung;
    expect(gleich('winterweizen', 'hartweizen')).toBe(true);
    expect(idx('winterweizen')).toBeLessThan(idx('futterweizen'));
    expect(idx('futterweizen')).toBeLessThan(idx('hartweizen'));
    expect(GAENGIGE_KULTUREN.indexOf('winterweizen')).toBeLessThan(GAENGIGE_KULTUREN.indexOf('hartweizen'));
  });
  it('Kulturen, die der Betrieb schon anbaut, kommen bei Gleichstand zuerst', () => {
    const g = feld('g', 300);
    const v = kulturVorschlaege({ feld: f, historie: [], betrieb: BETRIEB_OELN_V1, jahr: 2027, felder: [f, g], anbauAlle: [anbau('g', 2024, 'hartweizen'), anbau('g', 2025, 'hartweizen')] });
    const idx = (c: string) => v.findIndex((x) => x.kultur.code === c);
    expect(v[idx('hartweizen')].punkte).toBe(v[idx('winterweizen')].punkte);
    expect(idx('hartweizen')).toBeLessThan(idx('winterweizen'));
  });
});

describe('oelnCheck bei unvollständig geplantem Jahr (Variante 2)', () => {
  const felder = ['a', 'b', 'c', 'd'].map((id) => feld(id, 200));
  it('ein Feld von vier geplant: Anteile nur vorläufig (gelb), nicht rot', () => {
    const r = oelnCheck({ betrieb: BETRIEB_OELN_V2, felder, anbauAlle: [anbau('a', 2027, 'winterweizen')], jahr: 2027 });
    expect(r.ampel).toBe('gelb');
    expect(r.betrieb.some((b) => b.wirkung === 'ausschluss')).toBe(false);
    expect(r.betrieb.map((b) => b.regel)).toContain('check.unvollstaendig');
    expect(r.betrieb.find((b) => b.regel === 'v2.kulturenzahl')!.text).toContain('Vorläufig');
    for (const fe of r.felder) expect(fe.ampel).not.toBe('rot');
  });
  it('alle Felder geplant, gleiche Belegung: weiterhin rot', () => {
    const r = oelnCheck({ betrieb: BETRIEB_OELN_V2, felder, anbauAlle: ['winterweizen', 'winterweizen', 'wintergerste', 'koernermais'].map((k, i) => anbau('abcd'[i], 2027, k)), jahr: 2027 });
    expect(r.ampel).toBe('rot');
  });
  it('kulturVorschlaege: Höchstanteil bei unvollständiger Planung kein «nicht erlaubt»', () => {
    const v = kulturVorschlaege({ feld: felder[1], historie: [], betrieb: BETRIEB_OELN_V2, jahr: 2027, felder, anbauAlle: [anbau('a', 2027, 'winterweizen')] });
    expect(v.find((x) => x.kultur.code === 'winterweizen')!.eignung).not.toBe('nicht_erlaubt');
  });
});
