// Modul-Registry: Jedes Modul meldet hier Tabs, Routen, Plus-Aktionen und «Heute»-Quellen an –
// in seiner eigenen Datei src/module/<name>/index.ts. Die App-Hülle (main.ts) liest nur von hier.
import type { HeuteEintrag } from '../kern/typen';
import type { IconName } from '../ui/icons';

/** Eine Ansicht (Seite). Wird einmal gebaut und bei jedem Aufruf mit neuen Parametern angezeigt. */
export interface Ansicht {
  el: HTMLElement;
  /** Titel für document.title (bereits übersetzt). */
  titel(): string;
  /** Wird bei jedem Aufruf der Route aufgerufen. `arg` ist der Pfadteil nach dem Namen (z. B. die id). */
  anzeigen(arg: string, params: URLSearchParams): void | Promise<void>;
  verlassen?(): void;
}

export interface TabDefinition {
  /** Routenname, z. B. 'felder' → #/felder */
  name: string;
  /** Reihenfolge in der Tab-Leiste (10 Heute, 20 Hof, 30 Felder, 40 Stall, 90 Mehr). */
  reihenfolge: number;
  titel: () => string;
  icon: IconName;
  bauen: () => Ansicht;
  /** Vollbild ohne grossen Titel (z. B. Karte). */
  vollbild?: boolean;
}

export interface RouteDefinition {
  /** z. B. 'feld' → #/feld/<id> */
  name: string;
  /** Zu welchem Tab gehört die Route (für die Hervorhebung)? */
  tab: string;
  bauen: () => Ansicht;
  /** Tab-Leiste auf dem Handy ausblenden (z. B. Formulare). */
  ohneTabbar?: boolean;
}

export interface PlusAktion {
  id: string;
  reihenfolge: number;
  titel: () => string;
  emoji: string;
  /** Kontext: aktuelle Route, damit z. B. das offene Feld vorausgewählt ist. */
  ausfuehren(kontext: { route: string; arg: string }): void;
}

export type HeuteQuelle = () => Promise<HeuteEintrag[]>;

const tabs: TabDefinition[] = [];
const routen: RouteDefinition[] = [];
const plusAktionen: PlusAktion[] = [];
const heuteQuellen = new Map<string, HeuteQuelle>();

export interface ModulDefinition {
  name: string;
  tabs?: TabDefinition[];
  routen?: RouteDefinition[];
  plusAktionen?: PlusAktion[];
  heute?: HeuteQuelle;
}

export function modulRegistrieren(m: ModulDefinition): void {
  for (const t of m.tabs ?? []) {
    if (tabs.some((x) => x.name === t.name)) throw new Error(`Tab doppelt: ${t.name}`);
    tabs.push(t);
  }
  for (const r of m.routen ?? []) {
    if (routen.some((x) => x.name === r.name)) throw new Error(`Route doppelt: ${r.name}`);
    routen.push(r);
  }
  plusAktionen.push(...(m.plusAktionen ?? []));
  if (m.heute) heuteQuellen.set(m.name, m.heute);
}

export const registry = {
  tabs: () => [...tabs].sort((a, b) => a.reihenfolge - b.reihenfolge),
  routen: () => [...routen],
  plusAktionen: () => [...plusAktionen].sort((a, b) => a.reihenfolge - b.reihenfolge),
  heuteQuellen: () => [...heuteQuellen.entries()],
};

/** Navigation per Code, z. B. navigieren('feld', id). */
export function navigieren(name: string, arg = '', params?: Record<string, string>): void {
  const q = params ? `?${new URLSearchParams(params)}` : '';
  location.hash = `#/${name}${arg ? `/${encodeURIComponent(arg)}` : ''}${q}`;
}

export function routeLesen(): { name: string; arg: string; params: URLSearchParams } {
  const roh = location.hash.replace(/^#\/?/, '');
  const [pfad, query] = roh.split('?');
  const [name, ...rest] = (pfad || '').split('/');
  return { name, arg: decodeURIComponent(rest.join('/')), params: new URLSearchParams(query ?? '') };
}

// ---------------------------------------------------------------- Befehle zwischen Modulen
// Ein Modul bietet einen Befehl an, andere rufen ihn auf, ohne das Modul direkt zu importieren.
// Bekannte Befehle (Name → Argumente):
//   'massnahme-erfassen'   { feldIds?: string[]; typ?: MassnahmeTyp }   (Modul felder)
//   'tierereignis-erfassen' { tierIds?: string[]; typ?: TierereignisTyp } (Modul stall)
//   'karte-zeigen'          { feldId?: string }                          (Modul karte)

type BefehlFn = (args: Record<string, unknown>) => void | Promise<void>;
const befehle = new Map<string, BefehlFn>();

export function befehlAnbieten(name: string, fn: BefehlFn): void {
  befehle.set(name, fn);
}

/** Führt einen Befehl aus. Gibt false zurück, wenn ihn (noch) kein Modul anbietet. */
export function befehl(name: string, args: Record<string, unknown> = {}): boolean {
  const fn = befehle.get(name);
  if (!fn) return false;
  void fn(args);
  return true;
}

// ---------------------------------------------------------------- Abschnitte (Erweiterungspunkte)
// Ein Modul zeigt in einer fremden Ansicht einen eigenen Abschnitt an.
// Bekannte Stellen:
//   'feldakte'  (Kontext: { feldId })   – z. B. Empfehlungen zur nächsten Kultur und Düngung
//   'tierkarte' (Kontext: { tierId })   – z. B. Fristen und Hinweise zu einer Kuh
//   'betrieb'   (Kontext: {})           – z. B. ÖLN-Check über alle Felder (Seite «Felder» oben)
//   'einrichten-start' (Kontext: {})    – unter der Begrüssung der Einrichtung (z. B. Beispielhof)

export interface Abschnitt {
  id: string;
  reihenfolge: number;
  /** Liefert ein Element oder null (nichts anzeigen). */
  bauen(kontext: Record<string, string>): HTMLElement | null | Promise<HTMLElement | null>;
}
const abschnitte = new Map<string, Abschnitt[]>();

export function abschnittRegistrieren(stelle: string, a: Abschnitt): void {
  const liste = abschnitte.get(stelle) ?? [];
  liste.push(a);
  liste.sort((x, y) => x.reihenfolge - y.reihenfolge);
  abschnitte.set(stelle, liste);
}

/** Baut alle Abschnitte einer Stelle in den Behälter (ersetzt den Inhalt). Fehler eines Abschnitts stören die anderen nicht. */
export async function abschnitteEinfuegen(stelle: string, behaelter: HTMLElement, kontext: Record<string, string>): Promise<void> {
  const els: HTMLElement[] = [];
  for (const a of abschnitte.get(stelle) ?? []) {
    try {
      const el = await a.bauen(kontext);
      if (el) els.push(el);
    } catch (e) {
      console.error(`Abschnitt ${a.id} an ${stelle}:`, e);
    }
  }
  behaelter.replaceChildren(...els);
}
