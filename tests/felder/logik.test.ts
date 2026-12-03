import { describe, expect, it } from 'vitest';
import type { Anbau, Feld, Massnahme } from '../../src/kern/typen';
import { anbauFuerMassnahme, anzeigeJahr, erntejahrFuerSaat, ertragFuerAnbau, naechsteSchnittnummer, planSaat, zeitleisteJahre } from '../../src/module/felder/logik/anbau';
import { arenZuEingabe, eingabeZuAren, feldZusammenfassung, felderGruppieren, felderSortieren, felderSuchen, intensitaetFuerNutzungen, istGruenlandFeld, nutzungenLesen, nutzungsText, textfarbeFuer, umrissPfade, zahlLesen } from '../../src/module/felder/logik/feld';
import { duengerGeordnet, guelleWinterWarnung, haeufigste, massnahmeKurztext, mengeAnzeigen, mengeZuProHa, nachJahrGruppieren } from '../../src/module/felder/logik/massnahme';
import { bodenprobeStatus, felderOhneKultur, laufendeWartefristen } from '../../src/module/felder/logik/heute';

const feld = (p: Partial<Feld>): Feld => ({ id: 'f', betriebId: 'b', erstellt: 0, geaendert: 0, name: 'A', flaecheAren: 100, herkunft: 'gezeichnet', typ: 'acker', aktiv: true, ...p });
const anbau = (p: Partial<Anbau>): Anbau => ({ id: 'a', betriebId: 'b', erstellt: 0, geaendert: 0, feldId: 'f', jahr: 2026, kultur: 'winterweizen', art: 'haupt', ...p });
const mass = (p: Partial<Massnahme>): Massnahme => ({ id: 'm', betriebId: 'b', erstellt: 0, geaendert: 0, feldId: 'f', datum: '2026-05-01', typ: 'notiz', details: { typ: 'notiz' }, ...p });

describe('Erntejahr', () => {
  it('Herbstsaat von Winterkulturen zählt fürs Folgejahr', () => {
    expect(erntejahrFuerSaat('2026-10-15', true)).toBe(2027);
    expect(erntejahrFuerSaat('2026-07-31', true)).toBe(2026);
    expect(erntejahrFuerSaat('2026-08-01', true)).toBe(2027);
    expect(erntejahrFuerSaat('2026-10-15', false)).toBe(2026);
    expect(erntejahrFuerSaat('2026-04-10', false)).toBe(2026);
  });
  it('Zeitleiste: 6 Jahre und nächstes', () => {
    expect(zeitleisteJahre(2026)).toEqual([2021, 2022, 2023, 2024, 2025, 2026, 2027]);
  });
});

describe('Saat → Anbau', () => {
  const p = { feldId: 'f', datum: '2026-10-10', kultur: 'winterweizen', winter: true, sorte: 'Runal' };
  it('legt neuen Eintrag an', () => {
    const r = planSaat([], p);
    expect(r.aktion).toBe('neu');
    if (r.aktion === 'neu') expect(r.anbau).toMatchObject({ jahr: 2027, kultur: 'winterweizen', art: 'haupt', saat: '2026-10-10', sorte: 'Runal' });
  });
  it('aktualisiert gleiche Kultur', () => {
    const r = planSaat([anbau({ id: 'x', jahr: 2027 })], p);
    expect(r).toMatchObject({ aktion: 'aendern', id: 'x', teil: { saat: '2026-10-10', sorte: 'Runal' } });
  });
  it('ersetzt leeren Eintrag anderer Kultur, behält belegten', () => {
    expect(planSaat([anbau({ id: 'x', jahr: 2027, kultur: 'hafer' })], p)).toMatchObject({ aktion: 'aendern', id: 'x', teil: { kultur: 'winterweizen' } });
    expect(planSaat([anbau({ id: 'x', jahr: 2027, kultur: 'hafer', saat: '2027-03-01' })], p).aktion).toBe('neu');
  });
  it('Zwischenfutter ist eine eigene Art', () => {
    const r = planSaat([anbau({ jahr: 2026 })], { ...p, datum: '2026-08-20', kultur: 'zwischenfutter', winter: false });
    expect(r.aktion === 'neu' && r.anbau.art).toBe('zwischenfutter');
  });
});

describe('Anbau zu Massnahme', () => {
  const winter = (k: string) => k === 'winterweizen';
  it('Frühjahr: Anbau des Jahres', () => {
    expect(anbauFuerMassnahme('2026-04-01', [anbau({ id: 'a26' }), anbau({ id: 'a27', jahr: 2027 })], winter)?.id).toBe('a26');
  });
  it('Herbst nach Saat: Folgejahr', () => {
    expect(anbauFuerMassnahme('2026-11-01', [anbau({ id: 'a26' }), anbau({ id: 'a27', jahr: 2027, saat: '2026-10-10' })], winter)?.id).toBe('a27');
    expect(anbauFuerMassnahme('2026-09-01', [anbau({ id: 'a26' }), anbau({ id: 'a27', jahr: 2027, saat: '2026-10-10' })], winter)?.id).toBe('a26');
  });
  it('kein Anbau', () => expect(anbauFuerMassnahme('2026-04-01', [], winter)).toBeUndefined());
});

describe('Ertrag und Schnitt', () => {
  it('summiert Erträge', () => {
    const l = [mass({ anbauId: 'a', typ: 'schnitt', details: { typ: 'ernte', ertragDtHa: 50 } }), mass({ anbauId: 'a', typ: 'schnitt', details: { typ: 'ernte', ertragDtHa: 30.5 } }), mass({ anbauId: 'b', typ: 'ernte', details: { typ: 'ernte', ertragDtHa: 9 } })];
    expect(ertragFuerAnbau(l, 'a')).toBe(80.5);
    expect(ertragFuerAnbau(l, 'zz')).toBeUndefined();
  });
  it('nächste Schnittnummer', () => {
    const l = [mass({ typ: 'schnitt', datum: '2026-05-20', details: { typ: 'ernte', schnitt: 2 } })];
    expect(naechsteSchnittnummer(l, ['f'], 2026)).toBe(3);
    expect(naechsteSchnittnummer(l, ['g'], 2026)).toBe(1);
    expect(naechsteSchnittnummer(l, ['f'], 2025)).toBe(1);
  });
});

describe('Felder', () => {
  const fs = [feld({ id: '1', name: 'Zelg 10', flaecheAren: 50 }), feld({ id: '2', name: 'Zelg 2', flaecheAren: 300, typ: 'dauergruen' }), feld({ id: '3', name: 'Alt', flaecheAren: 20, aktiv: false })];
  it('Zusammenfassung zählt nur aktive', () => {
    expect(feldZusammenfassung(fs)).toEqual({ anzahl: 2, totalAren: 350, ackerAren: 50, gruenlandAren: 300 });
  });
  it('Sortierung', () => {
    expect(felderSortieren(fs, 'name').map((f) => f.id)).toEqual(['3', '2', '1']);
    expect(felderSortieren(fs, 'flaeche').map((f) => f.id)).toEqual(['2', '1', '3']);
    expect(felderSortieren(fs, 'kultur', (f) => (f.id === '2' ? 'Weide' : '')).map((f) => f.id)[0]).toBe('2');
  });
  it('Gruppen und Suche', () => {
    expect(felderGruppieren(fs).map((g) => g.typ)).toEqual(['acker', 'dauergruen']);
    expect(felderSuchen(fs, 'zelg 1').map((f) => f.id)).toEqual(['1']);
    expect(felderSuchen(fs, 'weide', (f) => (f.id === '2' ? 'Weide' : '')).map((f) => f.id)).toEqual(['2']);
  });
  it('Flächen und Zahlen', () => {
    expect(eingabeZuAren(1.85, 'ha')).toBe(185);
    expect(arenZuEingabe(185, 'ha')).toBe(1.85);
    expect(zahlLesen('1,5')).toBe(1.5);
    expect(zahlLesen("1'200.5")).toBe(1200.5);
    expect(zahlLesen('abc')).toBeUndefined();
    expect(zahlLesen('')).toBeUndefined();
  });
  it('Skizze und Textfarbe', () => {
    expect(umrissPfade(undefined)).toEqual([]);
    const p = umrissPfade({ type: 'Polygon', coordinates: [[[8, 47], [8.001, 47], [8.001, 47.001], [8, 47]]] });
    expect(p).toHaveLength(1);
    expect(p[0].startsWith('M')).toBe(true);
    expect(textfarbeFuer('#ffffff')).toBe('#000000');
    expect(textfarbeFuer('#000000')).toBe('#ffffff');
  });
});

describe('Massnahmen-Logik', () => {
  it('Mengen umrechnen', () => {
    expect(mengeAnzeigen(30, 'total', 150)).toBe(45);
    expect(mengeZuProHa(45, 'total', 150)).toBe(30);
    expect(mengeZuProHa(30, 'proHa', 150)).toBe(30);
  });
  it('häufigste', () => {
    expect(haeufigste(['a', 'b', 'b', undefined, 'c', 'c', 'b'], 2)).toEqual(['b', 'c']);
  });
  it('Dünger: Hofdünger vor Handelsdünger, häufig zuoberst', () => {
    const g = duengerGeordnet(['ammonsalpeter']);
    expect(g.haeufig.map((d) => d.code)).toEqual(['ammonsalpeter']);
    expect(g.hof.map((d) => d.code)).toContain('rindvieh_vollguelle');
    expect(g.handel.map((d) => d.code)).not.toContain('ammonsalpeter');
  });
  it('Kurztexte', () => {
    expect(massnahmeKurztext({ typ: 'duengung', details: { typ: 'duengung', produkt: 'x', produktName: 'Gülle', menge: 30, einheit: 'm3_ha', naehrstoffe: { n: 45 } } })).toBe('Gülle 30 m³/ha · 45 kg N total');
    // Name immer aus Produktcode und Katalog (nicht aus dem gespeicherten Text); N beschriftet (total / verfügbar)
    expect(massnahmeKurztext({ typ: 'duengung', details: { typ: 'duengung', produkt: 'rindvieh_vollguelle', produktName: 'Alter Name', menge: 25, einheit: 'm3_ha', naehrstoffe: { n: 97.5, nVerfuegbar: 43.9 } } }))
      .toBe('Rindvieh-Vollgülle 25 m³/ha · 98 kg N total (44 verfügbar)');
    expect(massnahmeKurztext({ typ: 'duengung', details: { typ: 'duengung', produkt: 'rindvieh_vollguelle', menge: 25, einheit: 'm3_ha', naehrstoffe: { nVerfuegbar: 44 } } })).toBe('Rindvieh-Vollgülle 25 m³/ha · 44 kg N verfügbar');
    expect(massnahmeKurztext({ typ: 'schnitt', details: { typ: 'ernte', schnitt: 2, konservierung: 'heu', ertragDtHa: 48 } })).toBe('2. Schnitt · Heu · 48 dt/ha');
    expect(massnahmeKurztext({ typ: 'beweidung', details: { typ: 'beweidung', tiere: 18, dauerTage: 4 } })).toBe('Beweidung · 18 Tiere · 4 Tage');
    expect(massnahmeKurztext({ typ: 'pflege', details: { typ: 'pflege', geraet: 'Striegel' } })).toBe('Pflege · Striegel');
  });
  it('nach Jahr gruppiert', () => {
    const g = nachJahrGruppieren([mass({ id: '1', datum: '2025-01-01' }), mass({ id: '2', datum: '2026-03-01' }), mass({ id: '3', datum: '2026-05-01' })]);
    expect(g.map((x) => x.jahr)).toEqual([2026, 2025]);
    expect(g[0].eintraege.map((m) => m.id)).toEqual(['3', '2']);
  });
});

describe('Heute-Logik', () => {
  it('Wartefristen in den nächsten 14 Tagen, zusammengefasst', () => {
    const d = { typ: 'pflanzenschutz' as const, mittel: 'X', menge: 1, einheit: 'l_ha' as const, wartefristTage: 21 };
    const l = [mass({ id: '1', feldId: 'a', typ: 'pflanzenschutz', datum: '2026-11-23', details: d }), mass({ id: '2', feldId: 'b', typ: 'pflanzenschutz', datum: '2026-11-23', details: d }), mass({ id: '3', typ: 'pflanzenschutz', datum: '2026-06-01', details: d }), mass({ id: '4', typ: 'pflanzenschutz', datum: '2026-12-01', details: d })];
    const w = laufendeWartefristen(l, '2026-12-02');
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ ende: '2026-12-14', feldIds: ['a', 'b'] });
  });
  it('Felder ohne Kultur', () => {
    expect(felderOhneKultur([feld({ id: '1' }), feld({ id: '2' }), feld({ id: '3', aktiv: false })], [anbau({ feldId: '1' })], 2026).map((f) => f.id)).toEqual(['2']);
  });
  it('Bodenprobe-Status (10 Jahre)', () => {
    expect(bodenprobeStatus([], '2026-12-02').status).toBe('fehlt');
    expect(bodenprobeStatus([{ datum: '2015-01-01' }], '2026-12-02').status).toBe('abgelaufen');
    expect(bodenprobeStatus([{ datum: '2017-06-01' }], '2026-12-02').status).toBe('bald');
    expect(bodenprobeStatus([{ datum: '2022-06-01' }, { datum: '2010-01-01' }], '2026-12-02').status).toBe('ok');
  });
});

describe('Gülle im Winter (O7)', () => {
  it('warnt für flüssigen Hofdünger vom 1. November bis Ende Februar', () => {
    expect(guelleWinterWarnung('2026-11-01', 'hofduenger_fluessig')).toBe(true);
    expect(guelleWinterWarnung('2026-12-02', 'hofduenger_fluessig')).toBe(true);
    expect(guelleWinterWarnung('2027-02-28', 'hofduenger_fluessig')).toBe(true);
    expect(guelleWinterWarnung('2026-10-31', 'hofduenger_fluessig')).toBe(false);
    expect(guelleWinterWarnung('2027-03-01', 'hofduenger_fluessig')).toBe(false);
  });
  it('warnt nicht für Mist und Handelsdünger', () => {
    expect(guelleWinterWarnung('2026-12-02', 'hofduenger_fest')).toBe(false);
    expect(guelleWinterWarnung('2026-12-02', 'mineral_n')).toBe(false);
    expect(guelleWinterWarnung('2026-12-02', undefined)).toBe(false);
  });
});

describe('Grünland: Nutzung (O2)', () => {
  it('Vorschlag der Intensität aus der Zahl der Nutzungen', () => {
    expect(intensitaetFuerNutzungen(6)).toBe('intensiv');
    expect(intensitaetFuerNutzungen(5)).toBe('intensiv');
    expect(intensitaetFuerNutzungen(4)).toBe('mittel_intensiv');
    expect(intensitaetFuerNutzungen(3)).toBe('mittel_intensiv');
    expect(intensitaetFuerNutzungen(2)).toBe('wenig_intensiv');
    expect(intensitaetFuerNutzungen(1)).toBe('extensiv');
    expect(intensitaetFuerNutzungen(0)).toBeUndefined();
  });
  it('Nutzungen lesen: ganze Zahl 1–12', () => {
    expect(nutzungenLesen(2.4)).toBe(2);
    expect(nutzungenLesen(0)).toBeUndefined();
    expect(nutzungenLesen(13)).toBeUndefined();
    expect(nutzungenLesen(undefined)).toBeUndefined();
  });
  it('Grünland: Typ oder Kunstwiese im laufenden Jahr', () => {
    expect(istGruenlandFeld('dauergruen', [])).toBe(true);
    expect(istGruenlandFeld('bff', [])).toBe(true);
    expect(istGruenlandFeld('acker', [])).toBe(false);
    expect(istGruenlandFeld('acker', [{ kultur: 'winterweizen', art: 'haupt' }])).toBe(false);
    expect(istGruenlandFeld('acker', [{ kultur: 'kunstwiese', art: 'haupt' }])).toBe(true);
    expect(istGruenlandFeld('acker', [{ kultur: 'kunstwiese', art: 'zwischenfutter' }])).toBe(false);
  });
  it('Kurztext für die Feldakte', () => {
    expect(nutzungsText({ nutzungsart: 'schnitt', nutzungsintensitaet: 'wenig_intensiv', nutzungenProJahr: 2 })).toBe('Schnitt · Wenig intensiv · 2 Nutzungen/Jahr');
    expect(nutzungsText({ nutzungsart: 'weide' })).toBe('Weide');
    expect(nutzungsText({})).toBe('');
  });
});

describe('Anzeige der Kultur im Herbst (Z3)', () => {
  const winter = (c: string) => c === 'winterraps' || c === 'wintergerste';
  const a = (jahr: number, kultur: string, saat?: string): Anbau => anbau({ id: `${jahr}${kultur}`, jahr, kultur, saat });
  it('zeigt im Dezember die bereits gesäte Winterkultur des nächsten Erntejahres', () => {
    const anbau = [a(2026, 'wintergerste'), a(2027, 'winterraps', '2026-08-28')];
    expect(anzeigeJahr(anbau, '2026-12-02', winter)).toBe(2027);
  });
  it('bleibt beim laufenden Jahr, solange nichts gesät ist oder vor August', () => {
    expect(anzeigeJahr([a(2026, 'wintergerste'), a(2027, 'winterraps')], '2026-12-02', winter)).toBe(2026);
    expect(anzeigeJahr([a(2026, 'wintergerste'), a(2027, 'winterraps', '2026-08-28')], '2026-07-01', winter)).toBe(2026);
    expect(anzeigeJahr([a(2026, 'wintergerste'), a(2027, 'winterraps', '2026-12-20')], '2026-12-02', winter)).toBe(2026);
  });
});
