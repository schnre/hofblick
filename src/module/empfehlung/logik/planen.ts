// Kultur für ein Erntejahr planen: Anbau anlegen oder ändern, mit Rückgängig. (Speicherzugriff, kein DOM.)
import { sammlung } from '../../../kern/speicher';
import type { Anbau } from '../../../kern/typen';
import { istNurPlan } from './zeit';

export interface Rueckgaengig {
  fn: () => Promise<void>;
}

/**
 * Trägt die Hauptkultur für das Erntejahr ein. Gibt es schon einen Hauptanbau in diesem Jahr, wird dessen Kultur geändert,
 * sonst wird ein neuer Eintrag angelegt. Gibt `undefined` zurück, wenn schon diese Kultur eingetragen ist.
 */
export async function kulturPlanen(feldId: string, jahr: number, kultur: string, vorhanden: readonly Anbau[]): Promise<Rueckgaengig | undefined> {
  const alt = vorhanden.find((a) => !a.geloescht && a.feldId === feldId && a.art === 'haupt' && a.jahr === jahr);
  if (alt) {
    if (alt.kultur === kultur) return undefined;
    await sammlung('anbau').aendern(alt.id, { kultur });
    return { fn: async () => void (await sammlung('anbau').aendern(alt.id, { kultur: alt.kultur })) };
  }
  const neu = await sammlung('anbau').speichern({ feldId, jahr, kultur, art: 'haupt' });
  return { fn: () => sammlung('anbau').loeschen(neu.id) };
}

/** Entfernt eine Planung (nur Einträge ohne Saat, Ernte und Ertrag). */
export async function planungEntfernen(anbau: Anbau): Promise<Rueckgaengig | undefined> {
  if (!istNurPlan(anbau)) return undefined;
  await sammlung('anbau').loeschen(anbau.id);
  return { fn: () => sammlung('anbau').wiederherstellen(anbau.id) };
}
