// Speichern von Arbeiten (Massnahmen) auf mehreren Feldern, mit Pflege der Anbau-Einträge.
// Kein DOM – mit fake-indexeddb testbar.
import { neueId } from '../../kern/id';
import { zuletztMerken } from '../../kern/betrieb';
import { sammlung } from '../../kern/speicher';
import type { Anbau, Datum, Feld, Massnahme, MassnahmeDetails, MassnahmeTyp, Neu, SaatDetails } from '../../kern/typen';
import { kulturHolen } from '../agronomie';
import { anbauFuerMassnahme, ertragFuerAnbau, planSaat } from './logik/anbau';

export interface Erfassung {
  felder: Feld[];
  datum: Datum;
  typ: MassnahmeTyp;
  details: MassnahmeDetails;
  notiz?: string;
  /** Schlüssel unter `felder.<typ>` für «zuletzt verwendet»; ohne Angabe wird `details` gemerkt. */
  merken?: unknown;
}

/** Was beim Speichern passiert ist – genug, um alles rückgängig zu machen. */
export interface Ergebnis {
  gruppeId: string;
  massnahmen: Massnahme[];
  neueAnbau: Anbau[];
  /** Zustand vor der Änderung. */
  alteAnbau: Anbau[];
}

const istWinter = (code: string) => !!kulturHolen(code).winter;

/** Legt pro Feld eine Massnahme an (gemeinsame gruppeId) und führt den Anbau nach. */
export async function arbeitErfassen(e: Erfassung): Promise<Ergebnis> {
  const gruppeId = neueId();
  const anbauSammlung = sammlung('anbau');
  const alleAnbau = await anbauSammlung.alle();
  const ergebnis: Ergebnis = { gruppeId, massnahmen: [], neueAnbau: [], alteAnbau: [] };
  const betroffen = new Set<string>();
  const neueMassnahmen: Neu<Massnahme>[] = [];

  for (const feld of e.felder) {
    let anbauListe = alleAnbau.filter((a) => a.feldId === feld.id);
    let anbauId: string | undefined;

    if (e.typ === 'saat') {
      const s = e.details as SaatDetails;
      const plan = planSaat(anbauListe, { feldId: feld.id, datum: e.datum, kultur: s.kultur, winter: istWinter(s.kultur), sorte: s.sorte });
      if (plan.aktion === 'neu') {
        const neu = await anbauSammlung.speichern(plan.anbau);
        ergebnis.neueAnbau.push(neu);
        anbauListe = [...anbauListe, neu];
        anbauId = neu.id;
      } else {
        const alt = anbauListe.find((a) => a.id === plan.id)!;
        ergebnis.alteAnbau.push(alt);
        const neu = (await anbauSammlung.aendern(plan.id, plan.teil))!;
        anbauListe = anbauListe.map((a) => (a.id === neu.id ? neu : a));
        anbauId = neu.id;
      }
    } else {
      anbauId = anbauFuerMassnahme(e.datum, anbauListe, istWinter)?.id;
    }

    let details = e.details;
    if ((e.typ === 'ernte' || e.typ === 'schnitt') && 'ertragDtHa' in details && typeof details.ertragDtHa === 'number') {
      details = { ...details, mengeDt: Math.round((details.ertragDtHa * feld.flaecheAren) / 10) / 10 };
    }
    neueMassnahmen.push({
      id: neueId(),
      feldId: feld.id, anbauId, datum: e.datum, typ: e.typ, details, notiz: e.notiz || undefined, gruppeId,
    });
    if (anbauId && (e.typ === 'ernte' || e.typ === 'schnitt')) betroffen.add(anbauId);
  }

  ergebnis.massnahmen = await sammlung('massnahmen').speichernViele(neueMassnahmen);
  for (const id of betroffen) await ertragNachfuehren(id, e.typ === 'ernte' ? e.datum : undefined, ergebnis);
  zuletztMerken(`felder.${e.typ}`, e.merken ?? e.details);
  return ergebnis;
}

/** Ertrag (und Erntedatum) im Anbau aus den Massnahmen nachführen. */
async function ertragNachfuehren(anbauId: string, erntedatum: Datum | undefined, ergebnis: Ergebnis): Promise<void> {
  const anbauSammlung = sammlung('anbau');
  const vorher = await anbauSammlung.holen(anbauId);
  if (!vorher) return;
  const massnahmen = await sammlung('massnahmen').filtern((m) => m.anbauId === anbauId);
  const ertrag = ertragFuerAnbau(massnahmen, anbauId);
  const teil: Partial<Anbau> = {};
  if (ertrag !== undefined) teil.ertragDtHa = ertrag;
  if (erntedatum && (!vorher.ernte || vorher.ernte < erntedatum)) teil.ernte = erntedatum;
  if (!Object.keys(teil).length) return;
  if (!ergebnis.alteAnbau.some((a) => a.id === vorher.id) && !ergebnis.neueAnbau.some((a) => a.id === vorher.id)) ergebnis.alteAnbau.push(vorher);
  await anbauSammlung.aendern(anbauId, teil);
}

/** Macht eine Erfassung rückgängig: Massnahmen löschen, neue Anbau-Einträge löschen, geänderte zurücksetzen. */
export async function erfassungRueckgaengig(e: Ergebnis): Promise<void> {
  const m = sammlung('massnahmen');
  for (const x of e.massnahmen) await m.loeschen(x.id);
  const a = sammlung('anbau');
  for (const x of e.neueAnbau) await a.loeschen(x.id);
  for (const alt of e.alteAnbau) await a.speichern(alt);
}

/** Ändert eine einzelne Massnahme (Datum, Details, Notiz) und führt Anbau nach. */
export async function massnahmeAendern(alt: Massnahme, neu: { datum: Datum; details: MassnahmeDetails; notiz?: string }, feld: Feld): Promise<Ergebnis> {
  const ergebnis: Ergebnis = { gruppeId: alt.gruppeId ?? alt.id, massnahmen: [], neueAnbau: [], alteAnbau: [] };
  const anbauSammlung = sammlung('anbau');
  const anbauListe = (await anbauSammlung.alle()).filter((a) => a.feldId === alt.feldId);
  let anbauId = alt.anbauId;
  if (alt.typ === 'saat') {
    const s = neu.details as SaatDetails;
    const plan = planSaat(anbauListe, { feldId: alt.feldId, datum: neu.datum, kultur: s.kultur, winter: istWinter(s.kultur), sorte: s.sorte });
    if (plan.aktion === 'neu') {
      const n = await anbauSammlung.speichern(plan.anbau);
      ergebnis.neueAnbau.push(n);
      anbauId = n.id;
    } else {
      ergebnis.alteAnbau.push(anbauListe.find((a) => a.id === plan.id)!);
      await anbauSammlung.aendern(plan.id, plan.teil);
      anbauId = plan.id;
    }
  } else if (!anbauId || neu.datum !== alt.datum) {
    anbauId = anbauFuerMassnahme(neu.datum, anbauListe, istWinter)?.id ?? anbauId;
  }
  let details = neu.details;
  if ((alt.typ === 'ernte' || alt.typ === 'schnitt') && 'ertragDtHa' in details && typeof details.ertragDtHa === 'number') {
    details = { ...details, mengeDt: Math.round((details.ertragDtHa * feld.flaecheAren) / 10) / 10 };
  }
  const gespeichert = await sammlung('massnahmen').speichern({ ...alt, anbauId, datum: neu.datum, details, notiz: neu.notiz || undefined });
  ergebnis.massnahmen.push(gespeichert);
  if (anbauId && (alt.typ === 'ernte' || alt.typ === 'schnitt')) await ertragNachfuehren(anbauId, alt.typ === 'ernte' ? neu.datum : undefined, ergebnis);
  return ergebnis;
}
