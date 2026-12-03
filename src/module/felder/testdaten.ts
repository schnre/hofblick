// Testdaten für die Entwicklung (nur im DEV-Modus als window.__hofblickTestdaten() erreichbar).
// Legt einen Betrieb an, aktiviert ihn und füllt Felder, Fruchtfolge, Massnahmen und Bodenproben.
import { einstellungenAendern } from '../../kern/betrieb';
import { heute, plusTage } from '../../kern/datum';
import { sammlung } from '../../kern/speicher';
import type { Anbau, Bodenprobe, GeoPolygon, Massnahme, Neu } from '../../kern/typen';
import { naehrstoffeBerechnen } from '../agronomie';

const viereck = (lon: number, lat: number, b: number, h: number, kippung = 0): GeoPolygon => ({
  type: 'Polygon',
  coordinates: [[[lon, lat], [lon + b, lat + kippung], [lon + b * 1.1, lat + h], [lon + b * 0.1, lat + h * 0.9], [lon, lat]]],
});

export async function testdatenAnlegen(): Promise<{ betriebId: string }> {
  const betrieb = await sammlung('betriebe').speichern({
    name: 'Hof Reutershaus (Test)', adresse: 'Reutershaus 2', plz: '8506', ort: 'Lanzenneunforn', gemeinde: 'Herdern', kanton: 'TG',
    standort: [8.97, 47.6], label: 'ip-suisse', oelnVariante: 1, hoehenzone: 'tal',
  });
  einstellungenAendern({ aktiverBetriebId: betrieb.id });

  const F = sammlung('felder');
  const [hinter, gross, moos, bach, hofmatt, obst, blumen, alt] = await F.speichernViele([
    { name: 'Hinter dem Stall', flaecheAren: 185, herkunft: 'gezeichnet', typ: 'acker', aktiv: true, bodenart: 'lehm', gruendigkeit: 'tief', nutzungsart: 'schnitt', nutzungsintensitaet: 'mittel_intensiv', nutzungenProJahr: 3, geometrie: viereck(8.9712, 47.6012, 0.0014, 0.0011, 0.0002) },
    { name: 'Grossacker', flaecheAren: 320, herkunft: 'blw', typ: 'acker', aktiv: true, bodenart: 'sandiger_lehm', hangneigungProzent: 4, geometrie: viereck(8.9738, 47.6004, 0.0021, 0.0013, -0.0002) },
    { name: 'Im Moos', flaecheAren: 240, herkunft: 'blw', typ: 'dauergruen', aktiv: true, bodenart: 'humus', nutzungsart: 'schnitt', nutzungsintensitaet: 'wenig_intensiv', nutzungenProJahr: 2, geometrie: viereck(8.9684, 47.5996, 0.0017, 0.0014) },
    { name: 'Bachwiese', flaecheAren: 110, herkunft: 'gezeichnet', typ: 'dauergruen', aktiv: true, nutzungsart: 'weide', nutzungsintensitaet: 'mittel_intensiv', nutzungenProJahr: 4, geometrie: viereck(8.9702, 47.5986, 0.0009, 0.0016, 0.0003) },
    { name: 'Hofmatt', flaecheAren: 160, herkunft: 'blw', typ: 'acker', aktiv: true, notiz: 'Nasse Stelle in der Ecke beim Bach.' },
    { name: 'Obstgarten', flaecheAren: 40, herkunft: 'gezeichnet', typ: 'spezial', aktiv: true },
    { name: 'Blumenwiese am Wald', flaecheAren: 50, herkunft: 'gezeichnet', typ: 'bff', aktiv: true, nutzungsart: 'schnitt', nutzungsintensitaet: 'extensiv', nutzungenProJahr: 1 },
    { name: 'Alter Rebberg', flaecheAren: 30, herkunft: 'gezeichnet', typ: 'andere', aktiv: false },
  ]);

  const jahre = [2021, 2022, 2023, 2024, 2025, 2026];
  const fruchtfolge = (feldId: string, kulturen: string[]): Neu<Anbau>[] =>
    kulturen.map((kultur, i) => ({ feldId, jahr: jahre[i], kultur, art: 'haupt' as const }));
  const anbau = await sammlung('anbau').speichernViele([
    ...fruchtfolge(hinter.id, ['kunstwiese', 'kunstwiese', 'winterweizen', 'silomais', 'wintergerste', 'kunstwiese']),
    ...fruchtfolge(gross.id, ['silomais', 'winterweizen', 'zuckerrueben', 'winterweizen', 'eiweisserbsen', 'wintergerste']),
    ...fruchtfolge(moos.id, Array(6).fill('naturwiese')),
    ...fruchtfolge(bach.id, ['weide', 'weide', 'naturwiese', 'naturwiese', 'weide', 'weide']),
    ...fruchtfolge(hofmatt.id, ['winterweizen', 'koernermais', 'kunstwiese', 'kunstwiese', 'kunstwiese', 'kunstwiese']),
    ...fruchtfolge(blumen.id, Array(6).fill('extensive_wiese')),
    { feldId: gross.id, jahr: 2027, kultur: 'winterraps', art: 'haupt', saat: '2026-08-28' },
  ]);
  const anbauVon = (feldId: string, jahr: number) => anbau.find((a) => a.feldId === feldId && a.jahr === jahr && a.art === 'haupt')?.id;
  // Winterraps: gesät am 28. Aug. 2026, geerntet 2027 (Erntejahr 2027). Alles ab der Saat gehört zum Anbau 2027.
  const rapsSaat = '2026-08-28';
  const anbauZuDatum = (feldId: string, datum: string) =>
    feldId === gross.id && datum >= rapsSaat && datum < '2027-01-01' ? anbauVon(gross.id, 2027) : anbauVon(feldId, Number(datum.slice(0, 4)));

  const tag = heute();
  const m = (feldId: string, datum: string, typ: Massnahme['typ'], details: Massnahme['details'], extra: Partial<Massnahme> = {}): Neu<Massnahme> => ({
    feldId, datum, typ, details, anbauId: anbauZuDatum(feldId, datum), ...extra,
  });
  // Nährstoffe wie im Erfassungsformular berechnen (25 m³/ha unverdünnte Vollgülle = 97,5 kg Gesamt-N), nicht von Hand setzen.
  const guelle = { typ: 'duengung' as const, produkt: 'rindvieh_vollguelle', menge: 25, einheit: 'm3_ha' as const, naehrstoffe: naehrstoffeBerechnen('rindvieh_vollguelle', 25, 0) };
  await sammlung('massnahmen').speichernViele([
    m(moos.id, '2026-03-20', 'duengung', { ...guelle }, { gruppeId: 'g1' }),
    m(bach.id, '2026-03-20', 'duengung', { ...guelle }, { gruppeId: 'g1' }),
    m(moos.id, '2026-05-20', 'schnitt', { typ: 'ernte', schnitt: 1, konservierung: 'heu', ertragDtHa: 55 }),
    m(moos.id, '2026-07-10', 'schnitt', { typ: 'ernte', schnitt: 2, konservierung: 'silage', ertragDtHa: 48 }),
    m(bach.id, '2026-09-15', 'beweidung', { typ: 'beweidung', tiere: 18, dauerTage: 4 }),
    m(gross.id, '2026-03-05', 'duengung', { typ: 'duengung', produkt: 'ammonsalpeter', menge: 150, einheit: 'kg_ha', naehrstoffe: naehrstoffeBerechnen('ammonsalpeter', 150) }),
    m(gross.id, '2026-04-02', 'pflege', { typ: 'pflege', geraet: 'Striegel' }),
    m(gross.id, '2026-07-18', 'ernte', { typ: 'ernte', ertragDtHa: 71, feuchteProzent: 14 }),
    m(gross.id, '2026-08-28', 'saat', { typ: 'saat', kultur: 'winterraps', sorte: 'Architect', saatmenge: 3.5, saatmengeEinheit: 'kg_ha' }),
    m(gross.id, plusTage(tag, -9), 'pflanzenschutz', { typ: 'pflanzenschutz', mittel: 'Butisan Gold', wNummer: 'W-6572', menge: 1.5, einheit: 'l_ha', indikation: 'Ungräser', wartefristTage: 21 }),
    m(hinter.id, '2025-07-12', 'ernte', { typ: 'ernte', ertragDtHa: 64 }),
    m(hinter.id, '2024-10-18', 'saat', { typ: 'saat', kultur: 'wintergerste', sorte: 'KWS Orbit' }),
    m(hofmatt.id, '2026-06-02', 'notiz', { typ: 'notiz' }, { notiz: 'Zaun am Bach geflickt, Weidetor ersetzen.' }),
  ]);

  const probe = (feldId: string, datum: string, extra: Partial<Bodenprobe>): Neu<Bodenprobe> => ({ feldId, datum, ...extra });
  await sammlung('bodenproben').speichernViele([
    probe(hinter.id, '2019-04-02', { labor: 'Agrolab', ph: 6.8, humusProzent: 3.1, tonProzent: 24, klasseP: 'C', klasseK: 'B', klasseMg: 'C' }),
    probe(gross.id, '2015-10-10', { labor: 'Agrolab', ph: 7.1, humusProzent: 2.6, klasseP: 'B', klasseK: 'C', klasseMg: 'C' }),
    probe(moos.id, '2018-05-14', { ph: 5.9, humusProzent: 8.4, klasseP: 'B', klasseK: 'B' }),
  ]);
  void obst; void alt;
  return { betriebId: betrieb.id };
}
