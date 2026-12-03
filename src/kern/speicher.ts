// Lokaler Speicher auf dem Gerät (IndexedDB). Alle Module lesen und schreiben nur hierüber.
//
// Verwendung:
//   const felder = sammlung('felder');
//   const alle = await felder.alle();              // nur aktiver Betrieb, ohne gelöschte
//   const f = await felder.speichern({ name: 'Hinter dem Stall', ... });
//   await felder.loeschen(f.id);                    // Grabstein, rückgängig mit wiederherstellen()
//   const weg = beobachten('felder', () => neuZeichnen());
//
// Gelöschte Datensätze bleiben als Grabstein erhalten (für die spätere Synchronisierung mit Supabase).

import { openDB, type IDBPDatabase } from 'idb';
import { neueId } from './id';
import type { Datensatz, Neu, SammlungName, SammlungTypen } from './typen';
import { SAMMLUNGEN } from './typen';
import { aktiverBetriebId, einstellungenAendern } from './betrieb';

const DB_NAME = 'hofblick';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase> | undefined;

export function db(): Promise<IDBPDatabase> {
  dbPromise ??= openDB(DB_NAME, DB_VERSION, {
    upgrade(d) {
      for (const name of SAMMLUNGEN) {
        if (!d.objectStoreNames.contains(name)) {
          const store = d.createObjectStore(name, { keyPath: 'id' });
          store.createIndex('betriebId', 'betriebId');
        }
      }
    },
  });
  return dbPromise;
}

/** Nur für Tests: Datenbank schliessen und vergessen. */
export async function speicherZuruecksetzen(): Promise<void> {
  if (dbPromise) (await dbPromise).close();
  dbPromise = undefined;
  await new Promise<void>((ok, fehler) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => ok();
    req.onerror = () => fehler(req.error);
    req.onblocked = () => ok();
  });
}

// ---------------------------------------------------------------- Beobachter

type Beobachter = (name: SammlungName) => void;
const beobachter = new Map<SammlungName | '*', Set<Beobachter>>();

/** Ruft `fn` nach jeder Änderung in der Sammlung auf ('*' = alle). Gibt eine Abmeldefunktion zurück. */
export function beobachten(name: SammlungName | '*', fn: Beobachter): () => void {
  let set = beobachter.get(name);
  if (!set) beobachter.set(name, (set = new Set()));
  set.add(fn);
  return () => set!.delete(fn);
}

function melden(name: SammlungName) {
  for (const fn of beobachter.get(name) ?? []) fn(name);
  for (const fn of beobachter.get('*') ?? []) fn(name);
}

// ---------------------------------------------------------------- Sammlung

export interface Sammlung<T extends Datensatz> {
  /** Alle Datensätze des aktiven Betriebs (ohne Grabsteine). */
  alle(): Promise<T[]>;
  /** Wie alle(), aber gefiltert. */
  filtern(fn: (t: T) => boolean): Promise<T[]>;
  holen(id: string): Promise<T | undefined>;
  /** Neu anlegen oder vollständig ersetzen. Setzt id, betriebId und Zeitstempel. */
  speichern(daten: Neu<T> | T): Promise<T>;
  speichernViele(liste: (Neu<T> | T)[]): Promise<T[]>;
  /** Teilweise ändern. */
  aendern(id: string, teil: Partial<Omit<T, 'id' | 'betriebId' | 'erstellt'>>): Promise<T | undefined>;
  loeschen(id: string): Promise<void>;
  wiederherstellen(id: string): Promise<void>;
  /** Auch Grabsteine und andere Betriebe – nur für Export und Sync. */
  roh(): Promise<T[]>;
}

export function sammlung<K extends SammlungName>(name: K, betriebId?: string): Sammlung<SammlungTypen[K]> {
  type T = SammlungTypen[K];
  const betrieb = () => {
    // Die Sammlung «betriebe» ist nicht an einen Betrieb gebunden.
    if (name === 'betriebe') return undefined;
    const id = betriebId ?? aktiverBetriebId();
    if (!id) throw new Error('Kein aktiver Betrieb gewählt.');
    return id;
  };

  async function alleRoh(): Promise<T[]> {
    const d = await db();
    const b = betrieb();
    return (b ? await d.getAllFromIndex(name, 'betriebId', b) : await d.getAll(name)) as T[];
  }

  function vorbereiten(daten: Neu<T> | T, jetzt: number): T {
    const v = daten as Partial<T> & Record<string, unknown>;
    const id = (v.id as string | undefined) ?? neueId();
    const b = betrieb();
    return {
      ...v,
      id,
      betriebId: name === 'betriebe' ? id : ((v.betriebId as string | undefined) ?? b),
      erstellt: (v.erstellt as number | undefined) ?? jetzt,
      geaendert: jetzt,
      geloescht: false,
    } as unknown as T;
  }

  return {
    async alle() {
      return (await alleRoh()).filter((t) => !t.geloescht);
    },
    async filtern(fn) {
      return (await alleRoh()).filter((t) => !t.geloescht && fn(t));
    },
    async holen(id) {
      const t = (await (await db()).get(name, id)) as T | undefined;
      return t && !t.geloescht ? t : undefined;
    },
    async speichern(daten) {
      const t = vorbereiten(daten, Date.now());
      await (await db()).put(name, t);
      melden(name);
      return t;
    },
    async speichernViele(liste) {
      const d = await db();
      const tx = d.transaction(name, 'readwrite');
      const jetzt = Date.now();
      const ergebnis = liste.map((x) => vorbereiten(x, jetzt));
      await Promise.all([...ergebnis.map((t) => tx.store.put(t)), tx.done]);
      melden(name);
      return ergebnis;
    },
    async aendern(id, teil) {
      const d = await db();
      const alt = (await d.get(name, id)) as T | undefined;
      if (!alt || alt.geloescht) return undefined;
      const neu = { ...alt, ...teil, geaendert: Date.now() } as T;
      await d.put(name, neu);
      melden(name);
      return neu;
    },
    async loeschen(id) {
      const d = await db();
      const alt = (await d.get(name, id)) as T | undefined;
      if (!alt) return;
      await d.put(name, { ...alt, geloescht: true, geaendert: Date.now() });
      melden(name);
    },
    async wiederherstellen(id) {
      const d = await db();
      const alt = (await d.get(name, id)) as T | undefined;
      if (!alt) return;
      await d.put(name, { ...alt, geloescht: false, geaendert: Date.now() });
      melden(name);
    },
    async roh() {
      return (await (await db()).getAll(name)) as T[];
    },
  };
}

// ---------------------------------------------------------------- Export / Import

export interface Sicherung {
  format: 'hofblick-sicherung';
  version: 1;
  erstellt: string;
  daten: { [K in SammlungName]?: SammlungTypen[K][] };
}

/** Alles (alle Betriebe, inkl. Grabsteine) als JSON-taugliches Objekt. */
export async function sicherungErstellen(): Promise<Sicherung> {
  const d = await db();
  const daten: Sicherung['daten'] = {};
  for (const name of SAMMLUNGEN) (daten as Record<string, unknown>)[name] = await d.getAll(name);
  einstellungenAendern({ letzteSicherung: Date.now() });
  return { format: 'hofblick-sicherung', version: 1, erstellt: new Date().toISOString(), daten };
}

/** Prüft eine Sicherung vollständig, bevor etwas geschrieben wird. Gibt Fehlermeldungen zurück (leer = gültig). */
export function sicherungPruefen(s: unknown): string[] {
  const fehler: string[] = [];
  const x = s as Partial<Sicherung> | null;
  if (!x || x.format !== 'hofblick-sicherung') return ['Keine Hofblick-Sicherung.'];
  if (x.version !== 1) return [`Unbekannte Version: ${String(x.version)}`];
  if (!x.daten || typeof x.daten !== 'object') return ['Keine Daten enthalten.'];
  for (const [name, liste] of Object.entries(x.daten)) {
    if (!SAMMLUNGEN.includes(name as SammlungName)) { fehler.push(`Unbekannte Sammlung: ${name}`); continue; }
    if (!Array.isArray(liste)) { fehler.push(`${name}: keine Liste`); continue; }
    liste.forEach((d: Partial<Datensatz>, i) => {
      if (!d || typeof d.id !== 'string' || typeof d.betriebId !== 'string' || typeof d.geaendert !== 'number') {
        fehler.push(`${name}[${i}]: id, betriebId oder geaendert fehlt`);
      }
    });
  }
  return fehler.slice(0, 20);
}

/** Spielt eine Sicherung ein. Bei gleicher id gewinnt der neuere Stand (geaendert). */
// Alles oder nichts: Die Sicherung wird zuerst vollständig geprüft und dann in einer einzigen
// Transaktion über alle Sammlungen geschrieben. Ein Fehler unterwegs ändert nichts.
export async function sicherungEinspielen(s: Sicherung): Promise<number> {
  const fehler = sicherungPruefen(s);
  if (fehler.length) throw new Error(fehler.join('\n'));
  const d = await db();
  const namen = SAMMLUNGEN.filter((n) => (s.daten[n] ?? []).length);
  if (!namen.length) return 0;
  const tx = d.transaction(namen, 'readwrite');
  let anzahl = 0;
  for (const name of namen) {
    const store = tx.objectStore(name);
    for (const neu of s.daten[name] as Datensatz[]) {
      const alt = (await store.get(neu.id)) as Datensatz | undefined;
      if (!alt || alt.geaendert <= neu.geaendert) {
        await store.put(neu);
        anzahl++;
      }
    }
  }
  await tx.done;
  for (const name of namen) melden(name);
  return anzahl;
}

/**
 * Bittet den Browser, die Daten dauerhaft zu speichern (nicht bei Speicherknappheit zu löschen).
 * Safari und Chrome gewähren das vor allem für installierte Apps (Startbildschirm).
 */
export async function dauerhaftSpeichernAnfragen(): Promise<boolean> {
  try {
    const st = globalThis.navigator?.storage;
    if (!st?.persist) return false;
    if (await st.persisted?.()) return true;
    return await st.persist();
  } catch {
    return false;
  }
}

export async function istDauerhaft(): Promise<boolean> {
  try {
    return (await globalThis.navigator?.storage?.persisted?.()) ?? false;
  } catch {
    return false;
  }
}
