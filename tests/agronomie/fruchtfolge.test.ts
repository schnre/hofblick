import { describe, expect, it } from 'vitest';
import { kulturVorschlaege, oelnCheck, kulturenZaehlen, type KulturVorschlag } from '../../src/module/agronomie';
import { anbau, BETRIEB_BIO, BETRIEB_IPS, BETRIEB_OELN_V1, BETRIEB_OELN_V2, feld } from '../fixtures/agronomie/hof';

const f1 = feld('f1', 200);
const holen = (v: KulturVorschlag[], code: string) => v.find((x) => x.kultur.code === code)!;
const regeln = (v: KulturVorschlag) => v.begruendungen.map((b) => b.regel);

function vorschlaege(hist: [number, string][], betrieb = BETRIEB_OELN_V1, jahr?: number) {
  return kulturVorschlaege({ feld: f1, historie: hist.map(([j, k]) => anbau('f1', j, k)), betrieb, jahr });
}

describe('Fruchtfolge ÖLN Variante 1 (KIP 2026 S. 8–9)', () => {
  it('Winterweizen nach Körnermais: Abzug Fusarium (AGRIDEA Merkblatt Fusarien S. 31)', () => {
    const w = holen(vorschlaege([[2025, 'koernermais']]), 'winterweizen');
    expect(w.eignung).not.toBe('nicht_erlaubt');
    const b = w.begruendungen.find((x) => x.regel === 'fach.fusarium_koernermais')!;
    expect(b.wirkung).toBe('abzug');
    expect(b.text).toContain('Ährenfusarien');
    expect(b.quelle?.kurz).toContain('Fusarien');
    expect(w.punkte).toBe(30);
  });
  it('Weizen nach Kunstwiese: Plus, gut geeignet', () => {
    const w = holen(vorschlaege([[2024, 'kunstwiese'], [2025, 'kunstwiese']]), 'winterweizen');
    expect(w.eignung).toBe('gut');
    expect(regeln(w)).toContain('plus.nach_kunstwiese');
  });
  it('Raps in zu kurzem Abstand → nicht erlaubt (Pause 3 Jahre)', () => {
    // Raps 2023: 2026 hat erst 2 Jahre Pause (2024, 2025) → verboten, 2027 hat 3 Jahre → erlaubt.
    const v26 = holen(vorschlaege([[2023, 'winterraps'], [2024, 'winterweizen'], [2025, 'koernermais']]), 'winterraps');
    expect(v26.eignung).toBe('nicht_erlaubt');
    expect(v26.punkte).toBe(0);
    expect(regeln(v26)).toContain('oeln.raps');
    const v27 = holen(vorschlaege([[2023, 'winterraps'], [2024, 'winterweizen'], [2025, 'koernermais'], [2026, 'wintergerste']]), 'winterraps');
    expect(v27.eignung).not.toBe('nicht_erlaubt');
  });
  it('Raps nach Sonnenblumen: 2 Jahre Pause', () => {
    const v = holen(vorschlaege([[2025, 'sonnenblumen']]), 'winterraps');
    expect(v.eignung).toBe('nicht_erlaubt');
    expect(regeln(v)).toContain('oeln.raps_sonnenblume');
  });
  it('Weizen nach Weizen und Weizen nach Dinkel: gleiche Art, 1 Jahr Pause', () => {
    expect(holen(vorschlaege([[2025, 'winterweizen']]), 'winterweizen').eignung).toBe('nicht_erlaubt');
    expect(holen(vorschlaege([[2025, 'dinkel']]), 'sommerweizen').eignung).toBe('nicht_erlaubt');
    expect(holen(vorschlaege([[2025, 'winterweizen']]), 'wintergerste').eignung).not.toBe('nicht_erlaubt');
  });
  it('Getreide nach 2 Jahren Getreide: 1 Jahr Pause nötig', () => {
    const v = holen(vorschlaege([[2024, 'winterweizen'], [2025, 'wintergerste']]), 'triticale');
    expect(v.eignung).toBe('nicht_erlaubt');
    expect(regeln(v)).toContain('oeln.getreide_folge');
    // mit 1 Jahr Pause wieder erlaubt
    expect(holen(vorschlaege([[2023, 'winterweizen'], [2024, 'wintergerste'], [2025, 'koernermais']]), 'triticale').eignung).not.toBe('nicht_erlaubt');
  });
  it('Hafer: 3 Jahre Pause', () => {
    expect(holen(vorschlaege([[2024, 'hafer'], [2025, 'koernermais']]), 'hafer').eignung).toBe('nicht_erlaubt');
    expect(holen(vorschlaege([[2022, 'hafer'], [2023, 'koernermais'], [2024, 'kunstwiese'], [2025, 'kunstwiese']]), 'hafer').eignung).not.toBe('nicht_erlaubt');
  });
  it('Mais: nach 2 Jahren Mais 3 Jahre Pause; Mais–X–Mais erlaubt', () => {
    expect(holen(vorschlaege([[2024, 'koernermais'], [2025, 'silomais']]), 'silomais').eignung).toBe('nicht_erlaubt');
    expect(holen(vorschlaege([[2023, 'koernermais'], [2024, 'silomais'], [2025, 'winterweizen']]), 'koernermais').eignung).toBe('nicht_erlaubt');
    expect(holen(vorschlaege([[2024, 'koernermais'], [2025, 'winterweizen']]), 'koernermais').eignung).not.toBe('nicht_erlaubt');
  });
  it('Zuckerrüben und Kartoffeln: 3 Jahre; Frühkartoffeln 2 Jahre', () => {
    expect(holen(vorschlaege([[2023, 'zuckerrueben'], [2024, 'winterweizen'], [2025, 'koernermais']]), 'zuckerrueben').eignung).toBe('nicht_erlaubt');
    expect(holen(vorschlaege([[2022, 'zuckerrueben'], [2023, 'winterweizen'], [2024, 'koernermais'], [2025, 'wintergerste']]), 'futterrueben').eignung).not.toBe('nicht_erlaubt');
    expect(holen(vorschlaege([[2023, 'kartoffeln'], [2024, 'winterweizen'], [2025, 'koernermais']]), 'kartoffeln').eignung).toBe('nicht_erlaubt');
    expect(holen(vorschlaege([[2023, 'fruehkartoffeln'], [2024, 'winterweizen'], [2025, 'koernermais']]), 'fruehkartoffeln').eignung).not.toBe('nicht_erlaubt');
    expect(holen(vorschlaege([[2024, 'kartoffeln'], [2025, 'winterweizen']]), 'fruehkartoffeln').eignung).toBe('nicht_erlaubt'); // gemischt: 2 Jahre
  });
  it('Leguminosen: Soja/Ackerbohnen 3 Jahre, Proteinerbsen 6 Jahre', () => {
    expect(holen(vorschlaege([[2022, 'ackerbohnen'], [2023, 'winterweizen'], [2024, 'koernermais'], [2025, 'wintergerste']]), 'ackerbohnen').eignung).not.toBe('nicht_erlaubt');
    expect(holen(vorschlaege([[2022, 'eiweisserbsen'], [2023, 'winterweizen'], [2024, 'koernermais'], [2025, 'wintergerste']]), 'eiweisserbsen').eignung).toBe('nicht_erlaubt');
    expect(holen(vorschlaege([[2024, 'soja']]), 'soja').eignung).toBe('nicht_erlaubt');
  });
  it('Nach Körnerleguminosen: Plus (N-Nachlieferung, GRUD Tab. 13)', () => {
    const w = holen(vorschlaege([[2025, 'eiweisserbsen']]), 'winterweizen');
    expect(regeln(w)).toContain('plus.nach_koernerleguminosen');
  });
  it('Kunstwiese: ab dem 7. Hauptnutzungsjahr Dauergrünland', () => {
    const h: [number, string][] = [2019, 2020, 2021, 2022, 2023, 2024].map((j) => [j, 'kunstwiese']);
    expect(holen(vorschlaege(h), 'kunstwiese').eignung).toBe('nicht_erlaubt');
  });
  it('Standardjahr: letztes Jahr + 1; Sortierung gut vor möglich vor nicht erlaubt', () => {
    const v = vorschlaege([[2025, 'koernermais']]);
    const rang = { gut: 0, moeglich: 1, nicht_erlaubt: 2 } as const;
    for (let i = 1; i < v.length; i++) expect(rang[v[i - 1].eignung]).toBeLessThanOrEqual(rang[v[i].eignung]);
  });
  it('Raufutterbedarf hoch bevorzugt Kunstwiese und Silomais', () => {
    const ohne = vorschlaege([[2025, 'winterweizen']]);
    const mit = kulturVorschlaege({ feld: f1, historie: [anbau('f1', 2025, 'winterweizen')], betrieb: BETRIEB_OELN_V1, bedarf: { raufutterBedarf: 'hoch' } });
    expect(holen(mit, 'kunstwiese').punkte).toBe(holen(ohne, 'kunstwiese').punkte + 8);
    expect(holen(mit, 'silomais').punkte).toBe(holen(ohne, 'silomais').punkte + 6);
  });
  it('Hang ≥ 10 %: Abzug für Reihenkulturen', () => {
    const steil = kulturVorschlaege({ feld: feld('f2', 100, { hangneigungProzent: 15 }), historie: [], betrieb: BETRIEB_OELN_V1, jahr: 2026 });
    expect(regeln(holen(steil, 'koernermais'))).toContain('fach.erosion_hang');
  });
  it('jede Begründung eines Vorschlags hat eine Quelle', () => {
    for (const v of vorschlaege([[2024, 'winterraps'], [2025, 'koernermais']])) for (const b of v.begruendungen) expect(b.quelle?.kurz, b.regel).toBeTruthy();
  });
});

describe('Labels', () => {
  it('IP-SUISSE: Ackerbohnen nach Erbsen 6 Jahre', () => {
    // ÖLN allein: Ackerbohnen–Erbsen wären erlaubt (nur gleiche Kultur geregelt); IP-SUISSE 6 Jahre (Kap. 8.2/9.2).
    const hist: [number, string][] = [[2022, 'eiweisserbsen'], [2023, 'winterweizen'], [2024, 'koernermais'], [2025, 'wintergerste']];
    expect(holen(vorschlaege(hist, BETRIEB_OELN_V1), 'ackerbohnen').eignung).not.toBe('nicht_erlaubt');
    const ips = holen(vorschlaege(hist, BETRIEB_IPS), 'ackerbohnen');
    expect(ips.eignung).toBe('nicht_erlaubt');
    expect(regeln(ips)).toContain('ips.ackerbohne_erbse');
  });
  it('IP-SUISSE: Frühkartoffeln nach Kartoffeln 3 Jahre (ÖLN 2)', () => {
    const hist: [number, string][] = [[2023, 'kartoffeln'], [2024, 'winterweizen'], [2025, 'koernermais']];
    expect(holen(vorschlaege(hist, BETRIEB_OELN_V1), 'fruehkartoffeln').eignung).not.toBe('nicht_erlaubt');
    expect(holen(vorschlaege(hist, BETRIEB_IPS), 'fruehkartoffeln').eignung).toBe('nicht_erlaubt');
  });
  it('Bio: dieselbe Art nicht zwei Jahre in Folge (auch Sommergerste nach Sommergerste, Pause 12 Monate)', () => {
    const v = holen(vorschlaege([[2025, 'hafer']], BETRIEB_BIO), 'hafer');
    expect(v.eignung).toBe('nicht_erlaubt');
    expect(regeln(v)).toContain('bio.gleiche_art');
  });
  it('Bio: Kunstwiese wird bevorzugt, wenn die Fläche lange nicht begrünt war', () => {
    const hist: [number, string][] = [[2024, 'winterweizen'], [2025, 'koernermais']];
    const kw = holen(vorschlaege(hist, BETRIEB_BIO), 'kunstwiese');
    expect(regeln(kw)).toContain('betrieb.bio_gruenland');
  });
});

describe('ÖLN Variante 2 (KIP 2026 S. 10–11)', () => {
  // Betrieb: 4 Felder à 200 a = 8 ha offene Ackerfläche
  const felder = ['a', 'b', 'c', 'd'].map((id) => feld(id, 200));
  it('Kulturen zählen: ≥ 10 % je Kultur, kleinere Anteile addiert', () => {
    expect(kulturenZaehlen(new Map([['a', 40], ['b', 30], ['c', 20], ['d', 10]]))).toBe(4);
    expect(kulturenZaehlen(new Map([['a', 50], ['b', 25], ['c', 8], ['d', 8], ['e', 9]]))).toBe(4); // 2 Kulturen ≥ 10 % + Rest 25 % (> 20 %: zwei)
    expect(kulturenZaehlen(new Map([['a', 95], ['b', 5]]))).toBe(1);
  });
  it('Weizen/Dinkel höchstens 50 %: dritter Weizenschlag von vier → nicht erlaubt', () => {
    const plan = [anbau('a', 2026, 'winterweizen'), anbau('b', 2026, 'dinkel'), anbau('d', 2026, 'koernermais')];
    const v = kulturVorschlaege({ feld: felder[2], historie: [], betrieb: BETRIEB_OELN_V2, jahr: 2026, felder, anbauAlle: plan });
    const w = holen(v, 'winterweizen');
    expect(w.eignung).toBe('nicht_erlaubt'); // 3 × 200 a = 75 % > 50 %
    expect(regeln(w)).toContain('v2.weizen');
    expect(holen(v, 'zuckerrueben').eignung).not.toBe('nicht_erlaubt'); // 25 % Rüben = Höchstanteil
  });
  it('Variante 2: V1-Anbaupausen gelten nicht (Raps nach Raps nur über Anteil)', () => {
    const v = kulturVorschlaege({ feld: felder[0], historie: [anbau('a', 2025, 'winterraps')], betrieb: BETRIEB_OELN_V2, jahr: 2026, felder, anbauAlle: [anbau('a', 2025, 'winterraps')] });
    expect(regeln(holen(v, 'winterraps'))).not.toContain('oeln.raps');
  });
  it('oelnCheck: zu wenige Kulturen und Anteil überschritten → rot', () => {
    const anbauAlle = [anbau('a', 2026, 'winterweizen'), anbau('b', 2026, 'winterweizen'), anbau('c', 2026, 'wintergerste'), anbau('d', 2026, 'koernermais')];
    const r = oelnCheck({ betrieb: BETRIEB_OELN_V2, felder, anbauAlle, jahr: 2026 });
    expect(r.oelnPflicht).toBe(true);
    expect(r.kennzahlen.anzahlKulturen).toBe(3);
    expect(r.ampel).toBe('rot');
    expect(r.betrieb.map((b) => b.regel)).toContain('v2.kulturenzahl');
    expect(r.felder.find((x) => x.feldId === 'a')!.ampel).toBe('rot'); // Weizen 50 % ist nicht > 50 %, aber Getreide gesamt 75 % > 66 %
  });
  it('oelnCheck: vier Kulturen in erlaubten Anteilen → grün', () => {
    const anbauAlle = [anbau('a', 2026, 'winterweizen'), anbau('b', 2026, 'kunstwiese'), anbau('c', 2026, 'zuckerrueben'), anbau('d', 2026, 'koernermais')];
    const r = oelnCheck({ betrieb: BETRIEB_OELN_V2, felder, anbauAlle, jahr: 2026 });
    expect(r.kennzahlen.anzahlKulturen).toBe(4);
    expect(r.ampel).toBe('gruen');
  });
});

describe('oelnCheck Variante 1 und Schwelle', () => {
  const felder = [feld('a', 200), feld('b', 200)];
  it('Anbaupause verletzt → Feld rot, Gesamtampel rot', () => {
    const r = oelnCheck({ betrieb: BETRIEB_OELN_V1, felder, jahr: 2026, anbauAlle: [anbau('a', 2025, 'winterraps'), anbau('a', 2026, 'winterraps'), anbau('b', 2025, 'koernermais'), anbau('b', 2026, 'winterweizen')] });
    expect(r.felder.find((f) => f.feldId === 'a')!.ampel).toBe('rot');
    const fb = r.felder.find((f) => f.feldId === 'b')!;
    expect(fb.ampel).toBe('gelb'); // Weizen nach Mais: Abzug
    expect(r.ampel).toBe('rot');
  });
  it('höchstens 3 ha offene Ackerfläche: Regeln nicht verbindlich, nur Hinweis', () => {
    const klein = [feld('x', 150), feld('y', 100)]; // 2,5 ha
    const r = oelnCheck({ betrieb: BETRIEB_OELN_V1, felder: klein, jahr: 2026, anbauAlle: [anbau('x', 2025, 'winterraps'), anbau('x', 2026, 'winterraps'), anbau('y', 2026, 'koernermais')] });
    expect(r.oelnPflicht).toBe(false);
    expect(r.felder.find((f) => f.feldId === 'x')!.ampel).toBe('gelb');
    expect(r.betrieb.map((b) => b.regel)).toContain('oeln.schwelle');
  });
  it('Kunstwiese zählt nicht zur offenen Ackerfläche', () => {
    const r = oelnCheck({ betrieb: BETRIEB_OELN_V1, felder, jahr: 2026, anbauAlle: [anbau('a', 2026, 'kunstwiese'), anbau('b', 2026, 'koernermais')] });
    expect(r.kennzahlen.offeneAckerflaecheAren).toBe(200);
    expect(r.kennzahlen.ackerflaecheAren).toBe(400);
    expect(r.oelnPflicht).toBe(false);
  });
});

describe('oelnCheck Bio Suisse', () => {
  const felder = ['a', 'b', 'c', 'd', 'e'].map((id) => feld(id, 100));
  it('mindestens 20 % bodenschützende Kulturen und Grünlandanteil', () => {
    const wenig = oelnCheck({ betrieb: BETRIEB_BIO, felder, jahr: 2026, anbauAlle: ['winterweizen', 'koernermais', 'kartoffeln', 'wintergerste', 'zuckerrueben'].map((k, i) => anbau('abcde'[i], 2026, k)) });
    expect(wenig.betrieb.map((b) => b.regel)).toEqual(expect.arrayContaining(['bio.20prozent', 'bio.gruenland']));
    expect(wenig.ampel).toBe('rot');
    const ok = oelnCheck({ betrieb: BETRIEB_BIO, felder, jahr: 2026, anbauAlle: ['kunstwiese', 'winterweizen', 'koernermais', 'eiweisserbsen', 'kunstwiese'].map((k, i) => anbau('abcde'[i], 2026, k)) });
    expect(ok.kennzahlen.bioGruenlandProzent).toBe(40);
    expect(ok.betrieb.map((b) => b.regel)).not.toContain('bio.20prozent');
    expect(ok.betrieb.map((b) => b.regel)).not.toContain('bio.gruenland');
  });
});
