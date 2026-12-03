// Ereignisse erfassen und ihre Nebenwirkungen auf das Tier (Abkalbung, Trockenstellen, Abgang, Umstallen).
// Das Behandlungsjournal folgt der Tierarzneimittelverordnung (TAMV, SR 812.212.27) und den Vorlagen des BLV und der
// Kantone («Anleitung Behandlungsjournal und Inventarliste», z. B. Kanton Graubünden, Stand 2026). Danach muss das
// Journal enthalten und drei Jahre aufbewahrt werden:
//   1. Behandlungsdatum (bei mehreren Gaben mindestens erste und letzte Behandlung)
//   2. Tierkennzeichnung (Ohrmarke/TVD-Nr., Name)
//   3. Behandlungsgrund (Diagnose)
//   4. Präparat (Handelsname des Tierarzneimittels)
//   5. Menge (Dosis)
//   6. Absetzfristen in Tagen, getrennt für Milch und Fleisch (Fleisch gilt auch für Organe)
//   7. Freigabedatum für Milch und Fleisch
//   8. Herkunft des Arzneimittels (Bezugsquelle, meist der Tierarzt)
// Zusätzlich sind Anwendungsart und Tierarzt üblich und im Journal enthalten.
import { alsDate, alsDatum, plusTage, tageZwischen } from '../../kern/datum';
import { neueId } from '../../kern/id';
import { sammlung } from '../../kern/speicher';
import type { Behandlung, Datum, Geschlecht, Neu, Tier, Tierereignis, TierereignisTyp } from '../../kern/typen';
import { Aenderung } from './aenderung';
import { csvSchreiben } from './csv';
import { wartefristBis } from './fristen';

/** Das Behandlungsjournal ist 3 Jahre aufzubewahren (TAMV). */
export const JOURNAL_AUFBEWAHRUNG_JAHRE = 3;

/** Frühestes Behandlungsdatum, das heute noch im Journal stehen muss. */
export function journalAbDatum(heute: Datum): Datum {
  const d = alsDate(heute);
  d.setFullYear(d.getFullYear() - JOURNAL_AUFBEWAHRUNG_JAHRE);
  return alsDatum(d);
}

/**
 * Darf ein Tier gelöscht werden? Nein, solange es Behandlungen aus der Aufbewahrungsfrist gibt – dann nur «Abgang»
 * (das Tier bleibt mit Ohrmarke im Journal). Gelöschte Tiere ohne solche Behandlungen sind unkritisch.
 */
export function tierLoeschbar(tierId: string, ereignisse: readonly Tierereignis[], heute: Datum): boolean {
  const ab = journalAbDatum(heute);
  return !ereignisse.some((e) => {
    if (e.geloescht || e.tierId !== tierId || e.typ !== 'behandlung' || !e.behandlung) return false;
    const letzte = e.behandlung.behandlungEnde && e.behandlung.behandlungEnde > e.datum ? e.behandlung.behandlungEnde : e.datum;
    return letzte >= ab;
  });
}

/** Behandlung mit den Angaben des Journals, die über das gemeinsame Datenmodell hinausgehen. */
export interface BehandlungJournal extends Behandlung {
  /** Letzte Gabe, wenn die Behandlung über mehrere Tage ging. Die Wartefristen zählen ab diesem Tag. */
  behandlungEnde?: Datum;
  /** Herkunft des Arzneimittels (Bezugsquelle); sonst gilt der Tierarzt. */
  herkunft?: string;
}

export interface EreignisEingabe {
  tierIds: string[];
  typ: TierereignisTyp;
  datum: Datum;
  besamung?: Tierereignis['besamung'];
  traechtigkeit?: Tierereignis['traechtigkeit'];
  abkalbung?: Tierereignis['abkalbung'];
  behandlung?: BehandlungJournal;
  gewichtKg?: number;
  notiz?: string;
  /** Nur bei einer Abkalbung eines einzelnen Tiers: Kalb gleich anlegen. */
  kalb?: { ohrmarke: string; geschlecht: Geschlecht; rasse?: string; name?: string };
}

export interface EreignisErgebnis {
  aenderung: Aenderung;
  ereignisse: Tierereignis[];
  kalb?: Tier;
}

/** Wartefristen aus Tagen berechnen: Milch/Fleisch «bis und mit» ab Behandlungsende. */
export function behandlungMitFristen(
  b: Omit<BehandlungJournal, 'wartefristMilchBis' | 'wartefristFleischBis'>,
  datum: Datum,
  milchTage?: number,
  fleischTage?: number,
): BehandlungJournal {
  const basis = b.behandlungEnde && b.behandlungEnde >= datum ? b.behandlungEnde : datum;
  const r: BehandlungJournal = { ...b };
  if (milchTage !== undefined && milchTage >= 0) r.wartefristMilchBis = wartefristBis(basis, milchTage);
  if (fleischTage !== undefined && fleischTage >= 0) r.wartefristFleischBis = wartefristBis(basis, fleischTage);
  return r;
}

function ohneLeere<T extends object>(o: T): T {
  const r = o as Record<string, unknown>;
  for (const k of Object.keys(r)) if (r[k] === undefined || r[k] === '') delete r[k];
  return o;
}

/** Legt die Ereignisse an und passt Tiere an. Gibt ein Protokoll für «Rückgängig» zurück. */
export async function ereignisErfassen(e: EreignisEingabe): Promise<EreignisErgebnis> {
  const tiere = sammlung('tiere');
  const alle = await sammlung('tierereignisse').alle();
  const aenderung = new Aenderung();
  const gruppeId = e.tierIds.length > 1 ? neueId() : undefined;
  const ereignisse: Tierereignis[] = [];
  let kalb: Tier | undefined;

  for (const tierId of e.tierIds) {
    const tier = await tiere.holen(tierId);
    if (!tier) continue;
    const roh: Neu<Tierereignis> = ohneLeere({
      tierId,
      datum: e.datum,
      typ: e.typ,
      besamung: e.typ === 'besamung' ? e.besamung : undefined,
      traechtigkeit: e.typ === 'traechtigkeit' ? e.traechtigkeit : undefined,
      abkalbung: e.typ === 'abkalbung' ? ohneLeere({ ...(e.abkalbung ?? {}) }) : undefined,
      behandlung: e.typ === 'behandlung' && e.behandlung ? ohneLeere({ ...e.behandlung }) : undefined,
      gewichtKg: e.typ === 'gewicht' ? e.gewichtKg : undefined,
      notiz: e.notiz?.trim() || undefined,
      gruppeId,
    });
    if (e.typ === 'abkalbung' && e.kalb && e.tierIds.length === 1 && !e.abkalbung?.totgeburt) {
      roh.abkalbung = { ...(roh.abkalbung ?? {}), kalbOhrmarke: e.kalb.ohrmarke, kalbGeschlecht: e.kalb.geschlecht };
    }
    ereignisse.push(await aenderung.anlegen('tierereignisse', roh));

    if (e.typ === 'abkalbung') {
      await aenderung.aendern('tiere', tier, { laktation: (tier.laktation ?? 0) + 1, gruppe: 'laktierend' });
      if (e.kalb && e.tierIds.length === 1 && !e.abkalbung?.totgeburt) {
        // Vater: letzter Stier einer Besamung vor dem Abkalbedatum
        const bes = alle
          .filter((x) => x.tierId === tierId && x.typ === 'besamung' && x.datum <= e.datum && x.besamung?.stier)
          .sort((a, b) => (a.datum < b.datum ? 1 : -1))[0];
        const neuesKalb: Neu<Tier> = ohneLeere({
          ohrmarke: e.kalb.ohrmarke,
          name: e.kalb.name?.trim() || undefined,
          geschlecht: e.kalb.geschlecht,
          rasse: e.kalb.rasse ?? tier.rasse,
          geburt: e.datum,
          mutterOhrmarke: tier.ohrmarke,
          vater: bes?.besamung?.stier,
          gruppe: 'kalb' as const,
          status: 'aktiv' as const,
          zugang: { datum: e.datum, grund: 'geburt' as const },
        });
        kalb = await aenderung.anlegen('tiere', neuesKalb);
      }
    } else if (e.typ === 'trockenstellen') {
      await aenderung.aendern('tiere', tier, { gruppe: 'galt' });
    }
  }
  return { aenderung, ereignisse, kalb };
}

/** Tiere in eine andere Gruppe umstallen; hält das fest (Notiz-Ereignis) und ist rückgängig machbar. */
export async function gruppeWechseln(tierIds: string[], gruppe: Tier['gruppe'], datum: Datum, notizText: (von: string, nach: string) => string, gruppeName: (g: Tier['gruppe']) => string): Promise<Aenderung> {
  const aenderung = new Aenderung();
  const gruppeId = tierIds.length > 1 ? neueId() : undefined;
  for (const id of tierIds) {
    const tier = await sammlung('tiere').holen(id);
    if (!tier || tier.gruppe === gruppe) continue;
    await aenderung.aendern('tiere', tier, { gruppe });
    await aenderung.anlegen('tierereignisse', ohneLeere({ tierId: id, datum, typ: 'notiz' as const, notiz: notizText(gruppeName(tier.gruppe), gruppeName(gruppe)), gruppeId }));
  }
  return aenderung;
}

/** Abgang eines Tiers erfassen (Verkauf, Schlachtung, Tod …). */
export async function abgangErfassen(tierId: string, abgang: NonNullable<Tier['abgang']>): Promise<Aenderung> {
  const aenderung = new Aenderung();
  const tier = await sammlung('tiere').holen(tierId);
  if (!tier) return aenderung;
  await aenderung.aendern('tiere', tier, { status: 'abgang', abgang: ohneLeere({ ...abgang }) });
  await aenderung.anlegen('tierereignisse', ohneLeere({ tierId, datum: abgang.datum, typ: 'abgang' as const, notiz: abgang.an ? `→ ${abgang.an}` : undefined }));
  return aenderung;
}

/** Abgang rückgängig: Tier wieder aktiv. */
export async function abgangAufheben(tierId: string): Promise<Aenderung> {
  const aenderung = new Aenderung();
  const tier = await sammlung('tiere').holen(tierId);
  if (!tier) return aenderung;
  await aenderung.aendern('tiere', tier, { status: 'aktiv' });
  const r = { ...((await sammlung('tiere').holen(tierId)) as Tier) };
  delete r.abgang;
  await sammlung('tiere').speichern(r);
  return aenderung;
}

// ---------------------------------------------------------------- Milchmessungen von Hand

export interface MilchEingabe {
  tierId: string;
  mengeKg: number;
}

/** Tagesmenge je Tier speichern; eine vorhandene Handmessung desselben Tags wird ersetzt. */
export async function milchErfassen(liste: MilchEingabe[], datum: Datum): Promise<Aenderung> {
  const aenderung = new Aenderung();
  const vorhanden = await sammlung('milch').filtern((m) => m.datum === datum);
  const neu: Neu<import('../../kern/typen').Milchmessung>[] = [];
  for (const l of liste) {
    if (!(l.mengeKg >= 0)) continue;
    const alt = vorhanden.find((m) => m.tierId === l.tierId && m.quelle === 'hand');
    if (alt) await aenderung.aendern('milch', alt, { mengeKg: l.mengeKg });
    else neu.push({ tierId: l.tierId, datum, mengeKg: l.mengeKg, quelle: 'hand' });
  }
  await aenderung.anlegenViele('milch', neu);
  return aenderung;
}

// ---------------------------------------------------------------- Behandlungsjournal als CSV

/** Gesetzliches Behandlungsjournal (alle Behandlungen) als CSV-Zeilen mit Kopfzeile. */
export function behandlungsjournalZeilen(tiere: Tier[], ereignisse: Tierereignis[], text: Record<string, string>): string[][] {
  const kopf = [
    text.datumVon, text.datumBis, text.tierNr, text.tierName, text.grund, text.praeparat, text.menge, text.anwendung,
    text.fristMilchTage, text.freigabeMilch, text.fristFleischTage, text.freigabeFleisch, text.tierarzt, text.herkunft,
  ];
  const nachId = new Map(tiere.map((t) => [t.id, t]));
  const zeilen = ereignisse
    .filter((e) => e.typ === 'behandlung' && e.behandlung)
    .sort((a, b) => (a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : 0))
    .map((e) => {
      const b = e.behandlung as BehandlungJournal;
      const t = nachId.get(e.tierId);
      const ende = b.behandlungEnde && b.behandlungEnde >= e.datum ? b.behandlungEnde : e.datum;
      const tage = (bis?: Datum) => (bis ? String(tageZwischen(ende, bis)) : '');
      return [
        e.datum, ende, t?.ohrmarke ?? '', t?.name ?? '', b.diagnose, b.medikament, b.menge ?? '', b.anwendung ? (text[`anwendung_${b.anwendung}`] ?? b.anwendung) : '',
        tage(b.wartefristMilchBis), b.wartefristMilchBis ? plusTage(b.wartefristMilchBis, 1) : '',
        tage(b.wartefristFleischBis), b.wartefristFleischBis ? plusTage(b.wartefristFleischBis, 1) : '',
        b.tierarzt ?? '', b.herkunft ?? b.tierarzt ?? '',
      ];
    });
  return [kopf, ...zeilen];
}

export const behandlungsjournalCsv = (tiere: Tier[], ereignisse: Tierereignis[], text: Record<string, string>) =>
  csvSchreiben(behandlungsjournalZeilen(tiere, ereignisse, text));
