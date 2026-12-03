// CSV lesen: Zeichensatz, Trennzeichen, Datum und Zahlen. Reine Funktionen ohne neue Pakete.
import { istGueltigesDatum } from '../../kern/datum';
import type { Datum } from '../../kern/typen';

/** Wandelt Bytes in Text: UTF-8 (mit oder ohne BOM), sonst Windows-1252 (typisch für Excel und ältere Software). */
export function dekodieren(bytes: ArrayBuffer | Uint8Array): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  // UTF-16 mit BOM (Excel «Unicode-Text»)
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b).replace(/^﻿/, '');
  if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b).replace(/^﻿/, '');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^﻿/, '');
  } catch {
    return new TextDecoder('windows-1252').decode(b);
  }
}

export type Trenner = ';' | ',' | '\t';

/** Erkennt das Trennzeichen aus den ersten Zeilen (ausserhalb von Anführungszeichen). */
export function trennerErkennen(text: string): Trenner {
  const kandidaten: Trenner[] = [';', '\t', ','];
  const zeilen = text.split(/\r\n|\n|\r/).filter((z) => z.trim()).slice(0, 8);
  let bester: Trenner = ';';
  let besterWert = -1;
  for (const k of kandidaten) {
    const zahlen = zeilen.map((z) => zaehlenAusserhalb(z, k));
    const erste = zahlen[0] ?? 0;
    if (erste === 0) continue;
    const gleich = zahlen.filter((n) => n === erste).length;
    const wert = gleich * 1000 + erste;
    if (wert > besterWert) {
      besterWert = wert;
      bester = k;
    }
  }
  return bester;
}

function zaehlenAusserhalb(zeile: string, zeichen: string): number {
  let n = 0;
  let in_ = false;
  for (const c of zeile) {
    if (c === '"') in_ = !in_;
    else if (c === zeichen && !in_) n++;
  }
  return n;
}

/** Zerlegt CSV-Text in Zeilen und Zellen (Anführungszeichen, "" als Escape, Zeilenumbrüche in Zellen). */
export function csvParsen(text: string, trenner: Trenner = trennerErkennen(text)): string[][] {
  const zeilen: string[][] = [];
  let zeile: string[] = [];
  let zelle = '';
  let inAnf = false;
  const fertigZelle = () => {
    zeile.push(zelle.trim());
    zelle = '';
  };
  const fertigZeile = () => {
    fertigZelle();
    if (zeile.some((z) => z !== '')) zeilen.push(zeile);
    zeile = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inAnf) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          zelle += '"';
          i++;
        } else inAnf = false;
      } else zelle += c;
    } else if (c === '"' && zelle === '') inAnf = true;
    else if (c === trenner) fertigZelle();
    else if (c === '\n') fertigZeile();
    else if (c === '\r') {
      if (text[i + 1] === '\n') i++;
      fertigZeile();
    } else zelle += c;
  }
  if (zelle !== '' || zeile.length) fertigZeile();
  return zeilen;
}

export interface Tabelle {
  kopf: string[];
  zeilen: string[][];
  trenner: Trenner;
}

/**
 * Liest eine Tabelle mit Kopfzeile. Vorspann (z. B. «Tierliste vom …», Leerzeilen) wird übersprungen:
 * Kopfzeile ist die erste Zeile mit der häufigsten Spaltenzahl.
 */
export function tabelleLesen(text: string): Tabelle {
  const trenner = trennerErkennen(text);
  const alle = csvParsen(text, trenner);
  if (!alle.length) return { kopf: [], zeilen: [], trenner };
  const haeufigkeit = new Map<number, number>();
  for (const z of alle) haeufigkeit.set(z.length, (haeufigkeit.get(z.length) ?? 0) + 1);
  let breite = alle[0].length;
  let max = 0;
  for (const [b, n] of haeufigkeit) {
    if (n > max || (n === max && b > breite)) {
      max = n;
      breite = b;
    }
  }
  // Kopfzeile: gefüllt (mindestens die Hälfte der Zellen), damit Titelzeilen wie «Tierliste;;;;» übersprungen werden
  const start = Math.max(0, alle.findIndex((z) => z.length === breite && z.filter((c) => c !== '').length >= Math.ceil(breite / 2)));
  const kopf = alle[start];
  const zeilen = alle.slice(start + 1).filter((z) => z.length >= Math.min(2, breite));
  return { kopf, zeilen, trenner };
}

/** Datum aus «dd.mm.yyyy», «d.m.yy», «yyyy-mm-dd», «dd/mm/yyyy» (auch mit Uhrzeit dahinter). */
export function datumParsen(roh: string | undefined): Datum | undefined {
  const s = (roh ?? '').trim();
  if (!s) return undefined;
  let j: number, m: number, t: number;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(s);
  if (r) {
    [j, m, t] = [Number(r[1]), Number(r[2]), Number(r[3])];
  } else {
    r = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4}|\d{2})(?:[T\s].*)?$/.exec(s);
    if (!r) return undefined;
    [t, m, j] = [Number(r[1]), Number(r[2]), Number(r[3])];
    if (r[3].length === 2) j += j <= 50 ? 2000 : 1900;
  }
  const d = `${String(j).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')}`;
  return istGueltigesDatum(d) ? d : undefined;
}

/** Zahl aus «12.5», «12,5», «1'234.5», «1.234,5». */
export function zahlParsen(roh: string | undefined): number | undefined {
  let s = (roh ?? '').trim().replace(/[\s'’ ]/g, '');
  if (!s || !/^[+-]?[\d.,]+$/.test(s)) return undefined;
  const komma = s.lastIndexOf(',');
  const punkt = s.lastIndexOf('.');
  if (komma >= 0 && punkt >= 0) {
    // das letzte Zeichen ist das Dezimalzeichen
    s = komma > punkt ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (komma >= 0) {
    s = s.replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

/** Vereinfacht Spaltennamen zum Vergleichen: Kleinbuchstaben, ohne Akzente, nur Buchstaben und Ziffern. */
export function normalisiereName(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

/** CSV schreiben (für die Ausgabe des Behandlungsjournals), Trennzeichen «;». */
export function csvSchreiben(zeilen: string[][]): string {
  const z = (s: string) => (/[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return zeilen.map((r) => r.map(z).join(';')).join('\r\n');
}
