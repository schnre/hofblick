// Datumshilfen. Ein `Datum` ist immer 'YYYY-MM-DD' in lokaler Zeit (Europe/Zurich).
import type { Datum } from './typen';

export function heute(): Datum {
  return alsDatum(new Date());
}

export function alsDatum(d: Date): Datum {
  const j = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const t = String(d.getDate()).padStart(2, '0');
  return `${j}-${m}-${t}`;
}

export function alsDate(d: Datum): Date {
  const [j, m, t] = d.split('-').map(Number);
  return new Date(j, m - 1, t);
}

export function plusTage(d: Datum, tage: number): Datum {
  const x = alsDate(d);
  x.setDate(x.getDate() + tage);
  return alsDatum(x);
}

/** Tage von a bis b (b − a), ganzzahlig. */
export function tageZwischen(a: Datum, b: Datum): number {
  return Math.round((alsDate(b).getTime() - alsDate(a).getTime()) / 86_400_000);
}

export function jahrVon(d: Datum): number {
  return Number(d.slice(0, 4));
}

export function istGueltigesDatum(s: string): s is Datum {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return alsDatum(alsDate(s)) === s;
}

/** Formatiert für die Anzeige in der aktuellen Sprache, z. B. «2. Dez. 2026». */
export function datumAnzeigen(d: Datum, sprache: string, opt: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
  return new Intl.DateTimeFormat(`${sprache}-CH`, opt).format(alsDate(d));
}
