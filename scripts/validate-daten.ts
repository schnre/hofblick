// Prüft Regeldaten und Texte vor dem Build. Fehler brechen den Build ab, Warnungen nicht.
// Module können eigene Prüfungen in src/module/<name>/validieren.ts anbieten (Export: pruefen()).
import { KULTUREN } from '../src/module/agronomie/kulturen';
import { fehlendeUebersetzungen } from '../src/i18n';
import '../src/i18n/alle';

const fehler: string[] = [];
const warnungen: string[] = [];

// Kulturen: Codes eindeutig, Farben gültig, LNF-Codes nicht doppelt vergeben.
const codes = new Set<string>();
const lnf = new Map<number, string>();
for (const k of KULTUREN) {
  if (codes.has(k.code)) fehler.push(`Kulturcode doppelt: ${k.code}`);
  codes.add(k.code);
  if (!/^[a-z0-9_]+$/.test(k.code)) fehler.push(`Kulturcode ungültig: ${k.code}`);
  if (!/^#[0-9a-f]{6}$/i.test(k.farbe)) fehler.push(`Farbe ungültig bei ${k.code}: ${k.farbe}`);
  for (const c of k.lnfCodes) {
    if (lnf.has(c)) fehler.push(`LNF-Code ${c} bei ${k.code} und ${lnf.get(c)}`);
    lnf.set(c, k.code);
  }
}

// Modul-eigene Prüfungen
const module = import.meta.glob('../src/module/*/validieren.ts', { eager: true }) as Record<string, { pruefen?: () => { fehler: string[]; warnungen: string[] } }>;
for (const [pfad, m] of Object.entries(module)) {
  const r = m.pruefen?.();
  if (!r) continue;
  fehler.push(...r.fehler.map((f) => `${pfad}: ${f}`));
  warnungen.push(...r.warnungen.map((w) => `${pfad}: ${w}`));
}

const fehlt = fehlendeUebersetzungen();
if (fehlt.length) warnungen.push(`${fehlt.length} fehlende Übersetzungen (FR/IT), z. B. ${fehlt.slice(0, 3).map((f) => f.join('.')).join(', ')}`);

for (const w of warnungen) console.warn(`⚠️  ${w}`);
if (fehler.length) {
  for (const f of fehler) console.error(`❌ ${f}`);
  process.exit(1);
}
console.log(`✅ Daten geprüft: ${KULTUREN.length} Kulturen, ${warnungen.length} Warnungen`);
