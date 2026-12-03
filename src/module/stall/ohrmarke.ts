// Ohrmarken (TVD-Nummern): normalisieren, kürzen, suchen.
// Schweizer Nummer: «CH» + 12 Ziffern, geschrieben «CH 120.1234.5678.9» (Länderteil 120, zwei Viererblöcke,
// Prüfziffer). Quelle: TVD-Merkblatt des BLV (Tierverkehrsdatenbank).
import { normalisiereName } from './csv';

export interface NormaleOhrmarke {
  /** Einheitlich geschriebene Nummer. */
  wert: string;
  /** true, wenn es eine vollständige Schweizer Nummer (CH + 12 Ziffern) ist. */
  gueltig: boolean;
}

/** «CH120123456789», «120.1234.5678.9», «ch 120 1234 5678 9» → «CH 120.1234.5678.9». */
export function ohrmarkeNormalisieren(roh: string | undefined): NormaleOhrmarke {
  const s = (roh ?? '').trim().toUpperCase();
  if (!s) return { wert: '', gueltig: false };
  const kompakt = s.replace(/[^A-Z0-9]/g, '');
  let ziffern: string | undefined;
  let land = 'CH';
  const m = /^([A-Z]{2})(\d+)$/.exec(kompakt);
  if (m) {
    land = m[1];
    ziffern = m[2];
  } else if (/^\d+$/.test(kompakt)) ziffern = kompakt;
  if (!ziffern) return { wert: s, gueltig: false };
  if (land === 'CH') {
    if (ziffern.length === 9) ziffern = `120${ziffern}`; // ohne Länderteil
    if (ziffern.length === 12) {
      return { wert: `CH ${ziffern.slice(0, 3)}.${ziffern.slice(3, 7)}.${ziffern.slice(7, 11)}.${ziffern.slice(11)}`, gueltig: true };
    }
    return { wert: `CH ${ziffern}`, gueltig: false };
  }
  return { wert: `${land} ${ziffern}`, gueltig: false };
}

/** Kurzform für Listen: «CH 120.1234.5678.9» → «…5678.9». */
export function ohrmarkeKurz(ohrmarke: string): string {
  const m = /(\d{4}\.\d)$/.exec(ohrmarke);
  if (m) return `…${m[1]}`;
  const ziffern = ohrmarke.replace(/\D/g, '');
  return ziffern.length > 5 ? `…${ziffern.slice(-5)}` : ohrmarke;
}

/** Nur Ziffern einer Nummer. */
export const ziffernVon = (s: string) => s.replace(/\D/g, '');

/** Passt die Suchanfrage zu Name oder Ohrmarke? Auch «5678», «5678.9» oder die letzten 4 Ziffern genügen. */
export function tierPasst(tier: { name?: string; ohrmarke: string; herdebuchNr?: string }, anfrage: string): boolean {
  const q = anfrage.trim();
  if (!q) return true;
  const name = normalisiereName(tier.name ?? '');
  const qn = normalisiereName(q);
  if (qn && name.includes(qn)) return true;
  if (/^[\d\s.]+$/.test(q)) {
    const qz = ziffernVon(q);
    if (!qz) return true;
    if (ziffernVon(tier.ohrmarke).includes(qz)) return true;
    return !!tier.herdebuchNr && ziffernVon(tier.herdebuchNr).includes(qz) && qz.length >= 3;
  }
  return normalisiereName(tier.ohrmarke).includes(qn);
}

/** Sortierschlüssel: Name, sonst Ohrmarke. */
export function tierSortKey(t: { name?: string; ohrmarke: string }): string {
  return (t.name?.trim() || t.ohrmarke).toLocaleLowerCase('de-CH');
}
