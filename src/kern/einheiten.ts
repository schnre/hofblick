// Einheiten und Zahlenformat (Schweiz: 1'234.5).

/** Aren → Hektaren. */
export const arenZuHa = (a: number) => a / 100;
export const haZuAren = (ha: number) => ha * 100;
/** m² → Aren. */
export const m2ZuAren = (m2: number) => m2 / 100;

export function zahl(n: number, nachkomma = 0, sprache = 'de'): string {
  return new Intl.NumberFormat(`${sprache}-CH`, { minimumFractionDigits: nachkomma, maximumFractionDigits: nachkomma }).format(n);
}

/** Fläche schön: unter 1 ha in Aren, sonst in ha mit 2 Stellen. */
export function flaecheText(aren: number, sprache = 'de'): string {
  return aren < 100 ? `${zahl(aren, 0, sprache)} a` : `${zahl(arenZuHa(aren), 2, sprache)} ha`;
}

/** Menge pro ha → Menge für eine Fläche in Aren. */
export const proFeld = (proHa: number, aren: number) => (proHa * aren) / 100;
/** Menge für eine Fläche in Aren → pro ha. */
export const proHa = (gesamt: number, aren: number) => (aren > 0 ? (gesamt * 100) / aren : 0);
