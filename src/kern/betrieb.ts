// Aktiver Betrieb und Geräte-Einstellungen (localStorage, nicht synchronisiert).
import type { GeraetEinstellungen } from './typen';

const SCHLUESSEL = 'hofblick.einstellungen';

const STANDARD: GeraetEinstellungen = {
  sprache: 'de',
  thema: 'auto',
  kontrast: 'normal',
  karte3d: true,
  zuletzt: {},
};

let cache: GeraetEinstellungen | undefined;
const beobachter = new Set<(e: GeraetEinstellungen) => void>();

function speicherVerfuegbar(): Storage | undefined {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    return undefined;
  }
}

export function einstellungen(): GeraetEinstellungen {
  if (cache) return cache;
  let gelesen: Partial<GeraetEinstellungen> = {};
  try {
    gelesen = JSON.parse(speicherVerfuegbar()?.getItem(SCHLUESSEL) ?? '{}');
  } catch {
    gelesen = {};
  }
  cache = { ...STANDARD, ...gelesen, zuletzt: { ...(gelesen.zuletzt ?? {}) } };
  return cache;
}

export function einstellungenAendern(teil: Partial<GeraetEinstellungen>): GeraetEinstellungen {
  cache = { ...einstellungen(), ...teil };
  try {
    speicherVerfuegbar()?.setItem(SCHLUESSEL, JSON.stringify(cache));
  } catch {
    /* privater Modus o. ä. – nur im Speicher behalten */
  }
  for (const fn of beobachter) fn(cache);
  return cache;
}

export function einstellungenBeobachten(fn: (e: GeraetEinstellungen) => void): () => void {
  beobachter.add(fn);
  return () => beobachter.delete(fn);
}

export function aktiverBetriebId(): string | undefined {
  return einstellungen().aktiverBetriebId;
}

/** Zuletzt verwendeten Wert merken/lesen, damit Formulare vorausgefüllt sind. Schlüssel z. B. 'felder.duengung'. */
export function zuletztLesen<T>(schluessel: string): T | undefined {
  return einstellungen().zuletzt[schluessel] as T | undefined;
}
export function zuletztMerken(schluessel: string, wert: unknown): void {
  einstellungenAendern({ zuletzt: { ...einstellungen().zuletzt, [schluessel]: wert } });
}
