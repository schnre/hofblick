// Mehrere Felder zu einem zusammenführen (z. B. Parzellen, die nur gemeinsam bewirtschaftet werden).
// Die Planung ist eine reine Funktion (testbar), das Ausführen schreibt alles und liefert «Rückgängig».
import { sammlung } from '../../kern/speicher';
import type { Anbau, Bodenprobe, Feld, Massnahme } from '../../kern/typen';
import { bereinigen, flaechenVereinigen } from './geometrie';

export interface ZusammenfuehrenPlan {
  /** Das Feld, das bleibt (das grösste); die anderen gehen darin auf. */
  ziel: Feld;
  zielNeu: Feld;
  felderWeg: Feld[];
  /** Anbau, der zum Ziel umzieht (neue Fassung), und Anbau, der wegfällt, weil das Ziel im selben Jahr schon einen hat. */
  anbauUmziehen: Anbau[];
  anbauWeg: Anbau[];
  massnahmenUmziehen: Massnahme[];
  /** Dieselbe Arbeit, die als Gruppe auf mehreren der Felder erfasst war: nur einmal behalten (sonst doppelt gezählt). */
  massnahmenWeg: Massnahme[];
  bodenprobenUmziehen: Bodenprobe[];
}

/**
 * Plant das Zusammenführen. Regeln:
 * - Es bleibt das grösste Feld mit Name, Typ, Bodenangaben und BLW-Kennung. Fläche = Summe, Umriss = vereinigt.
 * - Anbau: pro Jahr und Art gilt der Eintrag des grössten Felds, das einen hat. Die übrigen fallen weg.
 * - Arbeiten und Bodenproben ziehen alle um. Arbeiten, die als Gruppe auf mehreren dieser Felder erfasst
 *   wurden (gleiche gruppeId), bleiben nur einmal, weil sie pro Hektare gelten.
 */
export function zusammenfuehrenPlanen(
  felder: Feld[], anbau: Anbau[], massnahmen: Massnahme[], bodenproben: Bodenprobe[],
): ZusammenfuehrenPlan | undefined {
  if (felder.length < 2) return undefined;
  // Grösstes Feld zuerst; bei gleicher Fläche die bisherige Reihenfolge.
  const sortiert = felder.map((f, i) => ({ f, i })).sort((a, b) => b.f.flaecheAren - a.f.flaecheAren || a.i - b.i).map((x) => x.f);
  const ziel = sortiert[0];
  const felderWeg = sortiert.slice(1);
  const ids = new Set(felder.map((f) => f.id));
  const rang = new Map(sortiert.map((f, i) => [f.id, i]));

  const geometrien = sortiert.flatMap((f) => (f.geometrie ? [f.geometrie] : []));
  const geometrie = flaechenVereinigen(geometrien);
  const notizen = sortiert.map((f) => f.notiz?.trim()).filter((n): n is string => !!n);
  const zielNeu: Feld = {
    ...ziel,
    geometrie: geometrie ? bereinigen(geometrie) : ziel.geometrie,
    flaecheAren: Math.round(sortiert.reduce((s, f) => s + f.flaecheAren, 0) * 100) / 100,
    notiz: notizen.length ? [...new Set(notizen)].join('\n') : undefined,
    aktiv: true,
  };

  // Anbau: pro (Jahr, Art) den Eintrag des grössten Felds behalten.
  const betroffen = anbau.filter((a) => ids.has(a.feldId)).sort((a, b) => rang.get(a.feldId)! - rang.get(b.feldId)!);
  const belegt = new Map<string, Anbau>();
  const ersetztDurch = new Map<string, string>();
  const anbauUmziehen: Anbau[] = [];
  const anbauWeg: Anbau[] = [];
  for (const a of betroffen) {
    const schluessel = `${a.jahr}|${a.art}`;
    const da = belegt.get(schluessel);
    if (da) {
      anbauWeg.push(a);
      ersetztDurch.set(a.id, da.id);
    } else {
      belegt.set(schluessel, a);
      if (a.feldId !== ziel.id) anbauUmziehen.push({ ...a, feldId: ziel.id });
    }
  }

  // Arbeiten: Gruppen nur einmal behalten (die vom grössten Feld), Rest umziehen.
  const arbeiten = massnahmen.filter((m) => ids.has(m.feldId)).sort((a, b) => rang.get(a.feldId)! - rang.get(b.feldId)!);
  const gruppen = new Set<string>();
  const massnahmenUmziehen: Massnahme[] = [];
  const massnahmenWeg: Massnahme[] = [];
  for (const m of arbeiten) {
    if (m.gruppeId) {
      if (gruppen.has(m.gruppeId)) { massnahmenWeg.push(m); continue; }
      gruppen.add(m.gruppeId);
    }
    const anbauId = m.anbauId && ersetztDurch.has(m.anbauId) ? ersetztDurch.get(m.anbauId) : m.anbauId;
    if (m.feldId !== ziel.id || anbauId !== m.anbauId) massnahmenUmziehen.push({ ...m, feldId: ziel.id, anbauId });
  }

  const bodenprobenUmziehen = bodenproben.filter((b) => ids.has(b.feldId) && b.feldId !== ziel.id).map((b) => ({ ...b, feldId: ziel.id }));

  return { ziel, zielNeu, felderWeg, anbauUmziehen, anbauWeg, massnahmenUmziehen, massnahmenWeg, bodenprobenUmziehen };
}

/** Lädt die nötigen Daten, führt die Felder zusammen und gibt das Ziel samt «Rückgängig» zurück. */
export async function felderZusammenfuehren(feldIds: string[]): Promise<{ ziel: Feld; rueckgaengig: () => Promise<void> } | undefined> {
  const ids = new Set(feldIds);
  const [felder, anbau, massnahmen, bodenproben] = await Promise.all([
    sammlung('felder').filtern((f) => ids.has(f.id)),
    sammlung('anbau').filtern((a) => ids.has(a.feldId)),
    sammlung('massnahmen').filtern((m) => ids.has(m.feldId)),
    sammlung('bodenproben').filtern((b) => ids.has(b.feldId)),
  ]);
  // Reihenfolge wie gewählt (für gleich grosse Felder).
  felder.sort((a, b) => feldIds.indexOf(a.id) - feldIds.indexOf(b.id));
  const plan = zusammenfuehrenPlanen(felder, anbau, massnahmen, bodenproben);
  if (!plan) return undefined;

  // Für «Rückgängig» die Fassungen vor dem Zusammenführen merken.
  const vorher = {
    felder: [plan.ziel, ...plan.felderWeg],
    anbau: anbau.filter((a) => plan.anbauUmziehen.some((x) => x.id === a.id) || plan.anbauWeg.some((x) => x.id === a.id)),
    massnahmen: massnahmen.filter((m) => plan.massnahmenUmziehen.some((x) => x.id === m.id) || plan.massnahmenWeg.some((x) => x.id === m.id)),
    bodenproben: bodenproben.filter((b) => plan.bodenprobenUmziehen.some((x) => x.id === b.id)),
  };

  // Erst Einträge umziehen, dann Felder löschen: bricht etwas ab, geht nichts verloren.
  if (plan.anbauUmziehen.length) await sammlung('anbau').speichernViele(plan.anbauUmziehen);
  if (plan.massnahmenUmziehen.length) await sammlung('massnahmen').speichernViele(plan.massnahmenUmziehen);
  if (plan.bodenprobenUmziehen.length) await sammlung('bodenproben').speichernViele(plan.bodenprobenUmziehen);
  for (const m of plan.massnahmenWeg) await sammlung('massnahmen').loeschen(m.id);
  for (const a of plan.anbauWeg) await sammlung('anbau').loeschen(a.id);
  await sammlung('felder').speichern(plan.zielNeu);
  for (const f of plan.felderWeg) await sammlung('felder').loeschen(f.id);

  return {
    ziel: plan.zielNeu,
    rueckgaengig: async () => {
      // speichern() setzt auch gelöschte Einträge wieder in Kraft.
      await sammlung('felder').speichernViele(vorher.felder);
      if (vorher.anbau.length) await sammlung('anbau').speichernViele(vorher.anbau);
      if (vorher.massnahmen.length) await sammlung('massnahmen').speichernViele(vorher.massnahmen);
      if (vorher.bodenproben.length) await sammlung('bodenproben').speichernViele(vorher.bodenproben);
    },
  };
}
