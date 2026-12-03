// Protokoll von Änderungen, damit jede Erfassung mit einem Tipp rückgängig gemacht werden kann
// («Rückgängig»-Toast statt Bestätigungsdialog).
import { sammlung } from '../../kern/speicher';
import type { Datensatz, Neu, SammlungTypen } from '../../kern/typen';

export type StallSammlung = 'tiere' | 'tierereignisse' | 'milch';

export class Aenderung {
  private angelegt: [StallSammlung, string][] = [];
  private bisher: [StallSammlung, Datensatz][] = [];

  /** Neuer Datensatz. */
  async anlegen<K extends StallSammlung>(name: K, daten: Neu<SammlungTypen[K]>): Promise<SammlungTypen[K]> {
    const s = await sammlung(name).speichern(daten as never);
    this.angelegt.push([name, s.id]);
    return s as SammlungTypen[K];
  }

  async anlegenViele<K extends StallSammlung>(name: K, liste: Neu<SammlungTypen[K]>[]): Promise<SammlungTypen[K][]> {
    if (!liste.length) return [];
    const s = await sammlung(name).speichernViele(liste as never[]);
    for (const x of s) this.angelegt.push([name, x.id]);
    return s as SammlungTypen[K][];
  }

  /** Teilweise ändern; der alte Stand wird gemerkt. */
  async aendern<K extends StallSammlung>(name: K, alt: SammlungTypen[K], teil: Partial<SammlungTypen[K]>): Promise<SammlungTypen[K] | undefined> {
    this.bisher.push([name, alt]);
    return (await sammlung(name).aendern(alt.id, teil as never)) as SammlungTypen[K] | undefined;
  }

  /** Datensatz löschen (Grabstein); wiederherstellbar. */
  async loeschen(name: StallSammlung, id: string): Promise<void> {
    await sammlung(name).loeschen(id);
    this.geloescht.push([name, id]);
  }
  private geloescht: [StallSammlung, string][] = [];

  get leer(): boolean {
    return !this.angelegt.length && !this.bisher.length && !this.geloescht.length;
  }

  async rueckgaengig(): Promise<void> {
    for (const [name, id] of this.angelegt) await sammlung(name).loeschen(id);
    for (const [name, id] of this.geloescht) await sammlung(name).wiederherstellen(id);
    // Älteste Stände zuerst zurückschreiben, damit bei mehrfacher Änderung der ursprüngliche gewinnt
    const gesehen = new Set<string>();
    for (const [name, alt] of this.bisher) {
      const k = `${name}|${alt.id}`;
      if (gesehen.has(k)) continue;
      gesehen.add(k);
      await sammlung(name).speichern(alt as never);
    }
  }
}
