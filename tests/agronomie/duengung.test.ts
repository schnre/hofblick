import { describe, expect, it } from 'vitest';
import { duengeplan, graslandErtrag, normHolen, type DuengeplanEingabe } from '../../src/module/agronomie';
import type { Bodenprobe, Massnahme } from '../../src/kern/typen';
import { anbau, BETRIEB_BIO, BETRIEB_OELN_V1, feld } from '../fixtures/agronomie/hof';

const f = feld('f1', 200);
const basis = { betriebId: 'b1', erstellt: 0, geaendert: 0 };
const probe = (extra: Partial<Bodenprobe>): Bodenprobe => ({ ...basis, id: 'bp', feldId: 'f1', datum: '2021-04-01', ...extra });
const gabe = (id: string, datum: string, produkt: string, menge: number, einheit: 'm3_ha' | 't_ha' | 'kg_ha', naehrstoffe?: Record<string, number>): Massnahme =>
  ({ ...basis, id, feldId: 'f1', datum, typ: 'duengung', details: { typ: 'duengung', produkt, menge, einheit, ...(naehrstoffe ? { naehrstoffe } : {}) } }) as Massnahme;

function plan(extra: Partial<DuengeplanEingabe> = {}) {
  return duengeplan({ feld: f, anbau: anbau('f1', 2027, 'winterweizen'), betrieb: BETRIEB_OELN_V1, ...extra });
}

describe('GRUD-Normen (Modul 8 Tab. 9)', () => {
  it('Winterweizen Brotweizen 60 dt: N 140, P2O5 63, K2O 81, Mg 15', () => {
    expect(normHolen('winterweizen')).toMatchObject({ referenzertrag: 60, n: 140, p2o5: 63, k2o: 81, mg: 15 });
    expect(normHolen('koernermais')).toMatchObject({ n: 110, p2o5: 103, k2o: 235, mg: 25 });
    expect(normHolen('zuckerrueben')).toMatchObject({ n: 100, p2o5: 92, k2o: 383, mg: 70 });
    expect(normHolen('eiweisserbsen')).toMatchObject({ n: 0, p2o5: 78, k2o: 154 });
  });
});

describe('duengeplan Winterweizen', () => {
  it('Bedarf ohne Korrekturen = Norm', () => {
    const p = plan();
    expect(p.bedarf).toEqual({ n: 140, p2o5: 63, k2o: 81, mg: 15 });
    expect(p.ertragDtHa).toBe(60);
  });
  it('nach 2-jähriger Kunstwiese (Herbstumbruch): N −20; Bodenklasse B für P: Faktor 1,3', () => {
    // GRUD Tab. 13: Kunstwiese 2 Jahre, Umbruch Herbst: −20 kg N. Tab. 8 (Modul 2): Klasse B = Faktor 1,2–1,4, hier 1,3 (Bereichsmitte).
    const p = plan({
      historie: [anbau('f1', 2025, 'kunstwiese'), anbau('f1', 2026, 'kunstwiese')],
      bodenproben: [probe({ klasseP: 'B' })],
    });
    expect(p.bedarf.n).toBe(120); // 140 − 20
    expect(p.bedarf.p2o5).toBe(82); // 63 × 1,3 = 81,9
    expect(p.bedarf.k2o).toBe(81); // keine Klasse → Norm
    expect(p.korrekturen.map((k) => k.naehrstoff)).toEqual(expect.arrayContaining(['n', 'p2o5']));
    expect(p.korrekturen.find((k) => k.naehrstoff === 'n')!.quelle.kurz).toContain('Tab. 13');
    expect(p.korrekturen.find((k) => k.naehrstoff === 'p2o5')!.unsicher).toBe(true);
  });
  it('Klasse E: kein Phosphor, Klasse D: 0,6-fach', () => {
    expect(plan({ bodenproben: [probe({ klasseP: 'E', klasseK: 'D' })] }).bedarf).toMatchObject({ p2o5: 0, k2o: 49 }); // 81 × 0,6 = 48,6
  });
  it('Ertragskorrektur: 75 dt statt 60 dt → +15 kg N (1,0 kg N/dt, Tab. 11), P/K im Verhältnis', () => {
    const a = anbau('f1', 2027, 'winterweizen', { zielertragDtHa: 75 });
    const p = duengeplan({ feld: f, anbau: a, betrieb: BETRIEB_OELN_V1 });
    expect(p.bedarf.n).toBe(155);
    expect(p.bedarf.p2o5).toBe(79); // 63 × 1,25 = 78,75
  });
  it('Ertragszuschlag N nur bis zum Höchstertrag (80 dt)', () => {
    const p = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'winterweizen'), betrieb: BETRIEB_OELN_V1, ertragDtHa: 90 });
    expect(p.bedarf.n).toBe(160); // 140 + (80 − 60) × 1,0
    expect(p.hinweise.map((h) => h.regel)).toContain('hinweis.max_ertrag');
  });
  it('Nachwirkung Hofdünger des Vorjahrs: 10 % des Gesamt-N (Tab. 14)', () => {
    // 40 m³ Vollgülle 2026 mit Ntot 3,9 × 40 = 156 kg → 10 % = 15,6 → −16 kg N
    const p = plan({ massnahmen: [gabe('v1', '2026-04-10', 'rindvieh_vollguelle', 40, 'm3_ha')] });
    expect(p.bedarf.n).toBe(124);
  });
  it('bereits ausgebracht: Hofdünger zählt mit verfügbarem N (Ackerbau 45 %), Restbedarf', () => {
    // 20 m³ unverdünnt: N verf. 3,9 × 0,45 × 20 = 35,1 kg; P2O5 34 kg
    const p = plan({ massnahmen: [gabe('m1', '2027-03-05', 'rindvieh_vollguelle', 20, 'm3_ha')] });
    expect(p.ausgebracht.n).toBeCloseTo(35.1, 1);
    expect(p.ausgebracht.p2o5).toBeCloseTo(34, 1);
    expect(p.rest.n).toBeCloseTo(104.9, 1);
    expect(p.rest.p2o5).toBeCloseTo(29, 1);
    expect(p.ausgebrachtDetails).toHaveLength(1);
  });
  it('gespeicherte Nährstoffe der Massnahme haben Vorrang; Massnahmen anderer Jahre/Felder zählen nicht', () => {
    const m = { ...gabe('m2', '2027-03-20', 'ammonsalpeter', 200, 'kg_ha'), details: { typ: 'duengung', produkt: 'ammonsalpeter', menge: 200, einheit: 'kg_ha', naehrstoffe: { n: 50, nVerfuegbar: 50 } } } as Massnahme;
    const fremd = { ...gabe('m3', '2027-03-20', 'ammonsalpeter', 200, 'kg_ha'), feldId: 'andere' } as Massnahme;
    const alt = gabe('m4', '2024-03-20', 'ammonsalpeter', 200, 'kg_ha');
    expect(plan({ massnahmen: [m, fremd, alt] }).ausgebracht.n).toBe(50);
  });
  it('Vorschlag: zuerst Hofdünger (N- oder P-begrenzt), dann Ammonsalpeter für den Rest', () => {
    const p = plan();
    expect(p.hofduenger).toHaveLength(1);
    const h = p.hofduenger[0];
    expect(h.code).toBe('rindvieh_vollguelle');
    expect(h.verduennung).toBe(1);
    expect(h.mengeProGabe).toBeLessThanOrEqual(40); // GRUD Modul 4 S. 4/12: 30–40 m³ je Gabe im Ackerbau
    expect(h.naehrstoffe.p2o5!).toBeLessThanOrEqual(63 + 0.1); // nicht mehr P als Bedarf
    // Qualitätsgabe bleibt mineralisch: Hofdünger-N ≤ Bedarf − letzte Gabe (40)
    expect(h.naehrstoffe.nVerfuegbar!).toBeLessThanOrEqual(100);
    expect(p.handelsduenger.some((x) => x.code === 'ammonsalpeter')).toBe(true);
    expect(p.restNachVorschlag.n).toBeLessThan(5);
  });
  it('Teilgaben nach GRUD Tab. 19: 3 Gaben, 30 und 40 kg N als 2. und 3. Gabe, Termine Talzone', () => {
    const p = plan();
    expect(p.teilgaben.map((t) => t.nKgHa)).toEqual([70, 30, 40]);
    expect(p.teilgaben[0].von).toBe('2027-02-20');
    expect(p.teilgaben[2].bis).toBe('2027-05-30');
    expect(p.teilgaben.reduce((s, t) => s + t.nKgHa, 0)).toBe(140);
  });
  it('Höhenzone verschiebt die Termine (Hügelzone +7 Tage)', () => {
    const p = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'winterweizen'), betrieb: { ...BETRIEB_OELN_V1, hoehenzone: 'huegel' } });
    expect(p.teilgaben[0].von).toBe('2027-02-27');
  });
  it('bereits ausgebrachter N deckt die frühen Gaben', () => {
    const p = plan({ massnahmen: [gabe('m1', '2027-03-01', 'ammonsalpeter', 250, 'kg_ha')] }); // 67,5 kg N
    // 250 kg Ammonsalpeter × 27 % = 67,5 kg N decken Gabe 1 (70 kg) bis auf 2,5 kg (gerundet: 68 gedeckt, 3 offen)
    expect(p.teilgaben[0].nGedeckt).toBe(68);
    expect(p.teilgaben[0].nOffen).toBe(3);
    expect(p.teilgaben[1].nGedeckt).toBe(0);
  });
  it('Hinweise nennen die Rechtsgrundlage für Gülle auf gefrorenem/schneebedecktem/wassergesättigtem Boden', () => {
    const h = plan().hinweise.find((x) => x.regel === 'recht.chemrrv_boden')!;
    expect(h.text).toMatch(/gefroren/);
    expect(h.text).toMatch(/schneebedeckt/);
    expect(h.text).toMatch(/wassergesättigt/);
    expect(h.quelle?.kurz).toContain('ChemRRV');
  });
  it('Kultur ohne Norm: keine Berechnung, klarer Hinweis', () => {
    const p = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'gemuese'), betrieb: BETRIEB_OELN_V1 });
    expect(p.keineNorm).toBe(true);
    expect(p.hinweise[0].regel).toBe('hinweis.keine_norm');
  });
  it('Kartoffeln: Sortengruppe 3 = +40 kg N (Tab. 10)', () => {
    const p = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'kartoffeln'), betrieb: BETRIEB_OELN_V1, sortengruppe: 3 });
    expect(p.norm.n).toBe(160);
  });
  it('Vorfrucht Körnerleguminosen senkt den N-Bedarf, Vorfrucht Kartoffeln −10', () => {
    const e = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'winterweizen'), betrieb: BETRIEB_OELN_V1, historie: [anbau('f1', 2026, 'eiweisserbsen')] });
    expect(e.bedarf.n).toBe(110); // 140 − 30 (spätreife Herbstkultur, Mitte von 20–40)
    const k = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'winterweizen'), betrieb: BETRIEB_OELN_V1, historie: [anbau('f1', 2026, 'kartoffeln')] });
    expect(k.bedarf.n).toBe(130);
  });
});

describe('duengeplan Bio und Futterbau', () => {
  it('Bio: kein mineralischer N-Dünger, Hinweis auf Verbot', () => {
    const p = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'winterweizen'), betrieb: BETRIEB_BIO });
    expect(p.handelsduenger.some((h) => h.code === 'ammonsalpeter')).toBe(false);
    expect(p.handelsduenger.every((h) => ['kaliumsulfat', 'patentkali', 'kieserit'].includes(h.code))).toBe(true);
    expect(p.hinweise.map((h) => h.regel)).toContain('hinweis.bio_n');
  });
  it('Grasland: Richtertrag intensive Wiese 159 − 0,058 × Höhe, unter 500 m wie 500 m (Modul 9 Tab. 1a)', () => {
    expect(graslandErtrag({ intensitaet: 'intensiv' }, 450)).toBe(130);
    expect(graslandErtrag({ intensitaet: 'intensiv' }, 1300)).toBe(84);
  });
  it('Intensive Wiese Tal: 130 dt TS × (1,1–1,3 kg N) = 156 kg N; P2O5 0,82 und K2O 2,7 kg je dt', () => {
    const p = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'naturwiese'), betrieb: BETRIEB_OELN_V1 });
    expect(p.norm).toEqual({ n: 156, p2o5: 107, k2o: 351, mg: 32.5 });
    expect(p.nutzung).toBe('futterbau');
    // 30 kg N je Aufwuchs (Tab. 7) → 5 gleichmässige Gaben zu 31 kg N, keine Restgabe von wenigen kg
    expect(p.teilgaben.length).toBe(5);
    expect(p.teilgaben.every((g) => g.nKgHa >= 25 && g.nKgHa <= 50)).toBe(true);
  });
  it('Kleegras (Luzerne/Mattenklee): kein N', () => {
    const p = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'kunstwiese'), betrieb: BETRIEB_OELN_V1, futterbau: { intensitaet: 'intensiv', kleegras: true } });
    expect(p.norm.n).toBe(0);
    expect(p.teilgaben).toEqual([]);
  });
  it('Futterbau: Hofdünger mit höherer N-Ausnutzung (55 %)', () => {
    const p = duengeplan({ feld: f, anbau: anbau('f1', 2027, 'naturwiese'), betrieb: BETRIEB_OELN_V1 });
    expect(p.hofduenger[0].begruendung.some((b) => b.text.includes('55 %'))).toBe(true);
  });
});
