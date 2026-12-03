import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { csvParsen, csvSchreiben, datumParsen, dekodieren, tabelleLesen, trennerErkennen, zahlParsen } from '../../src/module/stall/csv';
import { ohrmarkeKurz, ohrmarkeNormalisieren, tierPasst } from '../../src/module/stall/ohrmarke';

const datei = (n: string) => readFileSync(new URL(`../fixtures/stall/${n}`, import.meta.url));

describe('CSV', () => {
  it('erkennt Trennzeichen', () => {
    expect(trennerErkennen('a;b;c\n1;2;3')).toBe(';');
    expect(trennerErkennen('a,b,c\n1,2,3')).toBe(',');
    expect(trennerErkennen('a\tb\tc\n1\t2\t3')).toBe('\t');
    expect(trennerErkennen('a;b;"x,y,z"\n1;2;3')).toBe(';');
    expect(trennerErkennen('"a,b";"c,d"\n1;2')).toBe(';');
  });

  it('parst Anführungszeichen, Escape und Zeilenumbrüche', () => {
    const z = csvParsen('a;b\r\n"x ""y"" z";"zwei\nZeilen"\r\n\r\n3;4\n', ';');
    expect(z).toEqual([['a', 'b'], ['x "y" z', 'zwei\nZeilen'], ['3', '4']]);
  });

  it('dekodiert UTF-8, BOM und Windows-1252', () => {
    expect(dekodieren(new TextEncoder().encode('Zürich'))).toBe('Zürich');
    expect(dekodieren(new Uint8Array([0xef, 0xbb, 0xbf, 0x41]))).toBe('A');
    expect(dekodieren(datei('agate-tierliste-fr-windows1252.csv'))).toContain('Étoile');
    expect(dekodieren(datei('agate-tierliste-fr-windows1252.csv'))).toContain('Numéro de l\'animal');
    // UTF-16 LE mit BOM
    const u16 = new Uint8Array([0xff, 0xfe, 0x41, 0x00, 0xe4, 0x00]);
    expect(dekodieren(u16)).toBe('Aä');
  });

  it('liest Tabelle und überspringt Titelzeile', () => {
    const t = tabelleLesen(dekodieren(datei('agate-tierliste.csv')));
    expect(t.trenner).toBe(';');
    expect(t.kopf[0]).toBe('Nr. TVD');
    expect(t.zeilen).toHaveLength(7);
    expect(t.zeilen[2][1]).toBe('Rösli "Zwei"');
  });

  it('Datumsformate', () => {
    expect(datumParsen('14.03.2019')).toBe('2019-03-14');
    expect(datumParsen('4.3.2019')).toBe('2019-03-04');
    expect(datumParsen('2019-03-14')).toBe('2019-03-14');
    expect(datumParsen('2019-03-14T10:00:00')).toBe('2019-03-14');
    expect(datumParsen('14.03.2019 08:15')).toBe('2019-03-14');
    expect(datumParsen('14/03/19')).toBe('2019-03-14');
    expect(datumParsen('31.02.2020')).toBeUndefined();
    expect(datumParsen('abc')).toBeUndefined();
    expect(datumParsen('')).toBeUndefined();
  });

  it('Zahlenformate', () => {
    expect(zahlParsen('12,4')).toBe(12.4);
    expect(zahlParsen('12.4')).toBe(12.4);
    expect(zahlParsen("1'234.5")).toBe(1234.5);
    expect(zahlParsen('1.234,5')).toBe(1234.5);
    expect(zahlParsen('1,234.5')).toBe(1234.5);
    expect(zahlParsen('')).toBeUndefined();
    expect(zahlParsen('abc')).toBeUndefined();
  });

  it('schreibt CSV mit Quoting', () => {
    expect(csvSchreiben([['a', 'b;c', 'd"e']])).toBe('a;"b;c";"d""e"');
  });
});

describe('Ohrmarken', () => {
  it('normalisiert verschiedene Schreibweisen', () => {
    for (const roh of ['CH 120.1234.5678.9', 'CH120123456789', '120.1234.5678.9', 'ch 120 1234 5678 9', ' 120123456789 ']) {
      expect(ohrmarkeNormalisieren(roh)).toEqual({ wert: 'CH 120.1234.5678.9', gueltig: true });
    }
    expect(ohrmarkeNormalisieren('123456789').wert).toBe('CH 120.1234.5678.9');
  });
  it('lässt fremde und unvollständige Nummern erkennbar', () => {
    expect(ohrmarkeNormalisieren('DE 0123456789')).toEqual({ wert: 'DE 0123456789', gueltig: false });
    expect(ohrmarkeNormalisieren('12345')).toEqual({ wert: 'CH 12345', gueltig: false });
    expect(ohrmarkeNormalisieren('')).toEqual({ wert: '', gueltig: false });
  });
  it('Kurzform', () => {
    expect(ohrmarkeKurz('CH 120.1234.5678.9')).toBe('…5678.9');
    expect(ohrmarkeKurz('DE 0123456789')).toBe('…56789');
  });
  it('Suche nach Name und letzten Ziffern', () => {
    const t = { name: 'Bella', ohrmarke: 'CH 120.1234.5678.9' };
    expect(tierPasst(t, 'bel')).toBe(true);
    expect(tierPasst(t, '5678')).toBe(true);
    expect(tierPasst(t, '5678.9')).toBe(true);
    expect(tierPasst(t, '8 9')).toBe(true);
    expect(tierPasst(t, '9999')).toBe(false);
    expect(tierPasst(t, 'lotte')).toBe(false);
    expect(tierPasst(t, '')).toBe(true);
    expect(tierPasst({ ohrmarke: 'CH 120.1234.5678.9' }, 'ch 120')).toBe(true);
  });
});
