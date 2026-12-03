import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  MAX_SEITEN, NetzFehler, SEITE, adressenSuchen, auswahlSumme, betriebEntwurf, betriebsnameVorschlag, bezugsjahrNormalisieren, burAusAuswahl,
  burAuswahl, feldEntwurf, findUrl, flaechenLaden, flaechenNachBur, flaechenVereinen, gemeindeLaden, gemeindeUrl, holeJson, identifyUrl,
  kulturCodeAbleiten, labelSaeubern, nachAbstand, ortAusLabel, parseFlaechen, parseGemeinde, parseSuche, standardNamen, suchUrl, typAbleiten,
  type BlwFlaeche, type FetchFn,
} from '../../src/module/karte/blw';
import { flaecheM2, rahmenUmPunkt } from '../../src/module/karte/geometrie';

const lies = (n: string) => JSON.parse(readFileSync(new URL(`../fixtures/karte/${n}`, import.meta.url), 'utf8'));
const HOF: [number, number] = [8.90708, 47.62919];

describe('URLs', () => {
  it('Suche', () => {
    const u = new URL(suchUrl('Reutershaus 2, 8506'));
    expect(u.origin + u.pathname).toBe('https://api3.geo.admin.ch/rest/services/api/SearchServer');
    expect(u.searchParams.get('searchText')).toBe('Reutershaus 2, 8506');
    expect(u.searchParams.get('type')).toBe('locations');
    expect(u.searchParams.get('sr')).toBe('4326');
    expect(u.searchParams.get('limit')).toBe('8');
  });
  it('identify mit Rahmen, Ebene und Blättern', () => {
    const r = rahmenUmPunkt(HOF[0], HOF[1], 1500);
    const u = new URL(identifyUrl(r, 200));
    expect(u.pathname).toBe('/rest/services/api/MapServer/identify');
    const p = u.searchParams;
    expect(p.get('layers')).toBe('all:ch.blw.landwirtschaftliche-nutzungsflaechen');
    expect(p.get('geometryType')).toBe('esriGeometryEnvelope');
    expect(p.get('sr')).toBe('4326');
    expect(p.get('returnGeometry')).toBe('true');
    expect(p.get('geometryFormat')).toBe('geojson');
    expect(p.get('tolerance')).toBe('0');
    expect(p.get('limit')).toBe('200');
    expect(p.get('offset')).toBe('200');
    const teile = p.get('geometry')!.split(',').map(Number);
    expect(teile).toHaveLength(4);
    expect(teile[0]).toBeLessThan(HOF[0]);
    expect(teile[2]).toBeGreaterThan(HOF[0]);
    expect(p.get('mapExtent')).toBe(p.get('geometry'));
    expect(p.get('imageDisplay')).toMatch(/^\d+,\d+,\d+$/);
  });
  it('find nach bur_nr', () => {
    const u = new URL(findUrl('bur_nr', ' 12345678 '));
    expect(u.pathname).toBe('/rest/services/ech/MapServer/find');
    expect(u.searchParams.get('searchField')).toBe('bur_nr');
    expect(u.searchParams.get('searchText')).toBe('12345678');
    expect(u.searchParams.get('layer')).toBe('ch.blw.landwirtschaftliche-nutzungsflaechen');
    expect(u.searchParams.get('contains')).toBe('false');
  });
  it('Gemeinde', () => {
    const u = new URL(gemeindeUrl(8.9, 47.6));
    expect(u.searchParams.get('geometryType')).toBe('esriGeometryPoint');
    expect(u.searchParams.get('returnGeometry')).toBe('false');
  });
});

describe('Suchtreffer', () => {
  it('entfernt Tags und trennt PLZ/Ort', () => {
    expect(labelSaeubern('Reutershaus 2 <b>8506 Lanzenneunforn</b>')).toBe('Reutershaus 2 8506 Lanzenneunforn');
    expect(labelSaeubern('A &amp; B&nbsp;<i>C</i>')).toBe('A & B C');
    expect(labelSaeubern('x &#252; y')).toBe('x ü y');
    expect(ortAusLabel('Reutershaus 2 8506 Lanzenneunforn')).toEqual({ strasse: 'Reutershaus 2', plz: '8506', ort: 'Lanzenneunforn', kanton: undefined });
    expect(ortAusLabel('8506 Lanzenneunforn (TG)')).toEqual({ strasse: '', plz: '8506', ort: 'Lanzenneunforn', kanton: 'TG' });
    expect(ortAusLabel('Bahnhofstrasse 12a 8001 Zürich').ort).toBe('Zürich');
    expect(ortAusLabel('Irgendwas').plz).toBeUndefined();
  });
  it('Antwort der Beispielsuche', () => {
    const t = parseSuche(lies('suche-reutershaus.json'));
    expect(t).toHaveLength(3); // der Treffer in Berlin wird verworfen
    expect(t[0]).toMatchObject({ text: 'Reutershaus 2 8506 Lanzenneunforn', lat: 47.62919, lon: 8.90708, plz: '8506', ort: 'Lanzenneunforn', herkunft: 'address' });
    expect(t[1].kanton).toBe('TG');
    expect(t[2].text).toBe('Reutershaus 2 8505 Dettighofen & Co');
  });
  it('leere oder kaputte Antworten', () => {
    expect(parseSuche({})).toEqual([]);
    expect(parseSuche(null)).toEqual([]);
    expect(parseSuche({ results: [{ attrs: { label: 'x' } }, 5, null] })).toEqual([]);
  });
  it('Betriebsname aus der Strasse', () => {
    expect(betriebsnameVorschlag('Reutershaus 2')).toBe('Hof Reutershaus');
    expect(betriebsnameVorschlag('')).toBe('');
  });
  it('Gemeinde aus der Antwort', () => {
    expect(parseGemeinde(lies('gemeinde.json'))).toEqual({ gemeinde: 'Herdern', kanton: 'TG' });
    expect(parseGemeinde({ results: [] })).toEqual({});
  });
});

describe('Nutzungsflächen (GeoJSON)', () => {
  const flaechen = parseFlaechen(lies('identify-nutzungsflaechen.json'));
  it('liest alle Flächen mit Attributen', () => {
    expect(flaechen).toHaveLength(6);
    const w = flaechen[0];
    expect(w).toMatchObject({ schluessel: '101', id: 'CH880000101', lnfCode: 513, bezugsjahr: 2025, flaecheM2: 15000, burNr: '12345678', bewirtschaftungsgrad: 100 });
    expect(w.nutzung.de).toContain('Winterweizen');
    expect(w.nutzung.fr).toContain('Blé');
    expect(w.hauptkategorie).toBe('Getreide');
    expect(w.geometrie.type).toBe('Polygon');
    expect(w.mitte[0]).toBeCloseTo(8.9062, 3);
  });
  it('MultiPolygon und 3D-Koordinaten werden übernommen bzw. bereinigt', () => {
    expect(flaechen[4].geometrie.type).toBe('MultiPolygon');
    const reben = flaechen[5];
    expect(reben.bezugsjahr).toBe(2025);
    expect((reben.geometrie as { coordinates: number[][][] }).coordinates[0][0]).toHaveLength(2);
  });
  it('Flächenangabe im Datensatz stimmt mit der Geometrie überein (Toleranz 2 %)', () => {
    for (const f of flaechen.slice(0, 4)) {
      const gerechnet = flaecheM2(f.geometrie);
      expect(Math.abs(gerechnet - f.flaecheM2) / f.flaecheM2).toBeLessThan(0.02);
    }
  });
  it('liest auch die Esri-JSON-Variante', () => {
    const e = parseFlaechen(lies('identify-esri.json'));
    expect(e).toHaveLength(1);
    expect(e[0].geometrie.type).toBe('Polygon');
    expect(e[0].lnfCode).toBe(513);
    expect(Math.abs(flaecheM2(e[0].geometrie) - 15000)).toBeLessThan(300);
  });
  it('rechnet die Fläche selbst, wenn flaeche_m2 fehlt; verwirft Einträge ohne Geometrie oder Schlüssel', () => {
    const roh = lies('identify-nutzungsflaechen.json');
    delete roh.results[0].properties.flaeche_m2;
    roh.results.push({ id: '999', properties: { nutzung_de: 'x' } }, { geometry: roh.results[1].geometry, properties: {} }, roh.results[1]);
    const f = parseFlaechen(roh);
    expect(f).toHaveLength(6); // Duplikat 102 und kaputte Einträge entfallen
    expect(f[0].flaecheM2).toBeGreaterThan(14000);
  });
  it('bezugsjahr in allen Formen', () => {
    expect(bezugsjahrNormalisieren(20250101)).toBe(2025);
    expect(bezugsjahrNormalisieren(2025)).toBe(2025);
    expect(bezugsjahrNormalisieren('2025-01-01')).toBe(2025);
    expect(bezugsjahrNormalisieren('20250101')).toBe(2025);
    expect(bezugsjahrNormalisieren(undefined)).toBeUndefined();
    expect(bezugsjahrNormalisieren(12)).toBeUndefined();
  });
  it('vereinen ohne Duplikate', () => {
    expect(flaechenVereinen(flaechen.slice(0, 3), flaechen.slice(2))).toHaveLength(6);
  });
});

describe('BUR-Nummer', () => {
  const flaechen = parseFlaechen(lies('identify-nutzungsflaechen.json'));
  it('wählt alle Flächen mit gleicher BUR', () => {
    expect(burAuswahl(flaechen, '12345678').sort()).toEqual(['101', '102', '103', '105']);
    expect(burAuswahl(flaechen, '1234 5678')).toHaveLength(4);
    expect(burAuswahl(flaechen, '87654321').sort()).toEqual(['104', '106']);
  });
  it('findet nichts bei kurzer oder unbekannter Nummer', () => {
    expect(burAuswahl(flaechen, '12')).toEqual([]);
    expect(burAuswahl(flaechen, '00000000')).toEqual([]);
  });
  it('häufigste BUR der Auswahl', () => {
    expect(burAusAuswahl(flaechen, new Set(['101', '102', '104']))).toBe('12345678');
    expect(burAusAuswahl(flaechen, new Set())).toBeUndefined();
  });
});

describe('Typ und Kultur ableiten', () => {
  const t = (nutzung: string, haupt?: string, lnf?: number) => typAbleiten({ nutzung: { de: nutzung }, hauptkategorie: haupt, lnfCode: lnf });
  const k = (nutzung: string, haupt?: string) => kulturCodeAbleiten({ nutzung: { de: nutzung }, hauptkategorie: haupt });
  it('Ackerkulturen', () => {
    expect(t('Winterweizen (ohne Futterweizen swiss granum)', 'Getreide')).toBe('acker');
    expect(k('Winterweizen (ohne Futterweizen swiss granum)')).toBe('winterweizen');
    expect(t('Silo- und Grünmais', 'Mais')).toBe('acker');
    expect(k('Silo- und Grünmais')).toBe('silomais');
    expect(k('Körnermais')).toBe('koernermais');
    expect(t('Kartoffeln', 'Kartoffeln')).toBe('acker');
    expect(t('Kunstwiesen (ohne Weiden)', 'Kunstwiesen')).toBe('acker');
    expect(k('Kunstwiesen (ohne Weiden)')).toBe('kunstwiese');
    expect(k('Raps zur Speiseölgewinnung')).toBe('winterraps');
  });
  it('Dauergrünland, BFF und Spezialkulturen', () => {
    expect(t('Dauerwiesen (ohne Weiden)', 'Dauerwiesen')).toBe('dauergruen');
    expect(t('Übrige Dauerweiden (Übrige Weiden, ohne Weiden)', 'Weiden')).toBe('dauergruen');
    expect(t('Extensiv genutzte Wiesen (ohne Weiden)', 'Dauerwiesen')).toBe('bff');
    expect(t('Hecken-, Feld- und Ufergehölze', 'Biodiversitätsförderflächen')).toBe('bff');
    expect(t('Reben', 'Rebflächen')).toBe('spezial');
    expect(t('Obstanlagen', 'Obstanlagen')).toBe('spezial');
    expect(t('Hochstamm-Feldobstbäume')).toBe('bff');
  });
  it('Unbekanntes wird «andere» ohne Kultur', () => {
    expect(t('Wald', 'Übrige')).toBe('andere');
    expect(k('Wald')).toBeUndefined();
    expect(k('Reben')).toBeUndefined();
  });
});

describe('Feldentwurf', () => {
  const flaechen = parseFlaechen(lies('identify-nutzungsflaechen.json'));
  it('Weizenfeld mit Anbau fürs Bezugsjahr', () => {
    const e = feldEntwurf(flaechen[0], 'Hinter dem Stall', 'F1', 2026);
    expect(e.feld).toMatchObject({
      id: 'F1', name: 'Hinter dem Stall', flaecheAren: 150, herkunft: 'blw', typ: 'acker', aktiv: true,
      blw: { id: 'CH880000101', bezugsjahr: 2025, lnfCode: 513 },
    });
    expect(e.feld.blw?.nutzung).toContain('Winterweizen');
    expect(e.anbau).toEqual({ feldId: 'F1', jahr: 2025, kultur: 'winterweizen', art: 'haupt' });
  });
  it('Rebfläche: Anbau «reben» über LNF-Code, Typ spezial; leerer Name wird ersetzt', () => {
    const e = feldEntwurf(flaechen[5], '  ', 'F6', 2026);
    expect(e.anbau?.kultur).toBe('reben');
    expect(e.feld.typ).toBe('spezial');
    expect(e.feld.name).toBe('Reben');
  });
  it('Jahr-Rückfall, wenn kein Bezugsjahr vorhanden ist', () => {
    const f: BlwFlaeche = { ...flaechen[0], bezugsjahr: undefined };
    expect(feldEntwurf(f, 'x', 'F', 2026).anbau?.jahr).toBe(2026);
  });
  it('Namen, Abstand und Summe', () => {
    const sortiert = nachAbstand(flaechen, HOF);
    expect(sortiert).toHaveLength(6);
    const namen = standardNamen(sortiert, 'Feld');
    expect(namen.get(sortiert[0].schluessel)).toBe('Feld 1');
    expect(namen.get(sortiert[5].schluessel)).toBe('Feld 6');
    const s = auswahlSumme(flaechen, new Set(['101', '102']));
    expect(s.anzahl).toBe(2);
    expect(s.ha).toBeCloseTo(3.1, 5);
    expect(auswahlSumme(flaechen, new Set()).ha).toBe(0);
  });
  it('Betriebsentwurf', () => {
    const b = betriebEntwurf({ name: ' ', adresse: 'Reutershaus 2', plz: '8506', ort: 'Lanzenneunforn', label: 'ip-suisse', oelnVariante: 1, hoehenzone: 'tal', standort: HOF });
    expect(b).toMatchObject({ name: 'Mein Betrieb', gemeinde: 'Lanzenneunforn', kanton: '', label: 'ip-suisse', burNr: undefined });
  });
});

describe('Netzzugriff (mit Attrappe)', () => {
  const antwort = (daten: unknown, ok = true, status = 200) => async () => ({ ok, status, json: async () => daten });

  it('holeJson: Erfolg, Status, Format, offline, Zeitüberschreitung, Abbruch', async () => {
    expect(await holeJson('x', { fetchFn: antwort({ a: 1 }) })).toEqual({ a: 1 });
    await expect(holeJson('x', { fetchFn: antwort({}, false, 500) })).rejects.toMatchObject({ art: 'status' });
    await expect(holeJson('x', { fetchFn: async () => ({ ok: true, status: 200, json: async () => { throw new Error('kein json'); } }) })).rejects.toMatchObject({ art: 'format' });
    await expect(holeJson('x', { fetchFn: async () => { throw new TypeError('Failed to fetch'); } })).rejects.toMatchObject({ art: 'offline' });
    const haengt: FetchFn = (_u, i) => new Promise((_ok, fehler) => i?.signal?.addEventListener('abort', () => fehler(new Error('abort'))));
    await expect(holeJson('x', { fetchFn: haengt, timeoutMs: 20 })).rejects.toMatchObject({ art: 'zeit' });
    const ctrl = new AbortController();
    const p = holeJson('x', { fetchFn: haengt, signal: ctrl.signal, timeoutMs: 5000 });
    ctrl.abort();
    await expect(p).rejects.toMatchObject({ art: 'abgebrochen' });
    await expect(p).rejects.toBeInstanceOf(NetzFehler);
  });

  it('adressenSuchen: zu kurzer Text ruft nichts ab', async () => {
    let aufrufe = 0;
    const f: FetchFn = async () => { aufrufe++; return { ok: true, status: 200, json: async () => lies('suche-reutershaus.json') }; };
    expect(await adressenSuchen('Re', { fetchFn: f })).toEqual([]);
    expect(aufrufe).toBe(0);
    expect(await adressenSuchen('Reutershaus 2', { fetchFn: f })).toHaveLength(3);
    expect(aufrufe).toBe(1);
  });

  it('flaechenLaden: blättert, bis eine Seite nicht mehr voll ist', async () => {
    const urls: string[] = [];
    const basis = lies('identify-nutzungsflaechen.json').results[0];
    const seite = (start: number, n: number) => ({
      results: Array.from({ length: n }, (_, i) => ({ ...basis, featureId: String(start + i), id: String(start + i), properties: { ...basis.properties, t_id: `T${start + i}` } })),
    });
    const f: FetchFn = async (u) => {
      urls.push(u);
      const offset = Number(new URL(u).searchParams.get('offset'));
      return { ok: true, status: 200, json: async () => (offset === 0 ? seite(0, SEITE) : seite(SEITE, 37)) };
    };
    const zwischen: number[] = [];
    const alle = await flaechenLaden(rahmenUmPunkt(HOF[0], HOF[1], 1500), { fetchFn: f, beiSeite: (b) => zwischen.push(b.length) });
    expect(alle).toHaveLength(SEITE + 37);
    expect(urls).toHaveLength(2);
    expect(new URL(urls[1]).searchParams.get('offset')).toBe(String(SEITE));
    expect(zwischen).toEqual([SEITE, SEITE + 37]);
  });

  it('flaechenLaden: leere Antwort ergibt leere Liste, Seitenzahl ist begrenzt', async () => {
    expect(await flaechenLaden([8, 47, 9, 48], { fetchFn: antwort({ results: [] }) })).toEqual([]);
    let n = 0;
    const basis = lies('identify-nutzungsflaechen.json').results[0];
    const f: FetchFn = async () => {
      const start = n++ * SEITE;
      return { ok: true, status: 200, json: async () => ({ results: Array.from({ length: SEITE }, (_, i) => ({ ...basis, featureId: String(start + i), id: String(start + i) })) }) };
    };
    await flaechenLaden([8, 47, 9, 48], { fetchFn: f });
    expect(n).toBe(MAX_SEITEN);
  });

  it('flaechenNachBur und gemeindeLaden', async () => {
    const f: FetchFn = async () => ({ ok: true, status: 200, json: async () => lies('find-bur.json') });
    expect(await flaechenNachBur('12345678', { fetchFn: f })).toHaveLength(4);
    expect(await flaechenNachBur('12', { fetchFn: f })).toEqual([]);
    expect(await gemeindeLaden(8.9, 47.6, { fetchFn: async () => ({ ok: true, status: 200, json: async () => lies('gemeinde.json') }) })).toEqual({ gemeinde: 'Herdern', kanton: 'TG' });
    expect(await gemeindeLaden(8.9, 47.6, { fetchFn: async () => { throw new Error('x'); } })).toEqual({});
  });
});
