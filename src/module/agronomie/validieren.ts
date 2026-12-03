// Konsistenzprüfung der Regeldaten (wird von scripts/validate-daten.ts automatisch geladen).
import { ackerKulturen, KULTUREN, kulturHolen } from './kulturen';
import { DUENGER } from './duenger';
import { KALENDER } from './kalender';
import { FACH_REGELN, HOECHSTANTEILE, PAUSEN_REGELN } from './fruchtfolge';
import { NORMEN, normHolen, GRASLAND_NORMEN } from './duengung';
import { t } from './texte';

export function pruefen(): { fehler: string[]; warnungen: string[] } {
  const fehler: string[] = [];
  const warnungen: string[] = [];
  const codes = new Set(KULTUREN.map((k) => k.code));

  // ---- Kulturen
  for (const k of KULTUREN) {
    if (!k.ffGruppe) fehler.push(`Kultur ${k.code}: ffGruppe fehlt`);
    if (k.ffGruppe === 'getreide' && !k.getreideArt) fehler.push(`Getreide ${k.code}: getreideArt fehlt`);
    if (k.unsicher && !k.kommentar) fehler.push(`Kultur ${k.code}: unsicher ohne kommentar`);
    for (const c of k.lnfCodes) if (c < 501 || c > 998) fehler.push(`Kultur ${k.code}: LNF-Code ${c} ausserhalb 501–998`);
    if (k.acker && k.feldTyp === 'dauergruen') fehler.push(`Kultur ${k.code}: Ackerkultur mit feldTyp dauergruen`);
    if (!k.lnfCodes.length && !['unbekannt', 'gruenduengung', 'zwischenfutter', 'brache', 'fruehkartoffeln'].includes(k.code)) warnungen.push(`Kultur ${k.code}: kein LNF-Code`);
  }
  if (!codes.has('unbekannt')) fehler.push('Kultur «unbekannt» fehlt');

  // ---- Normen: jede Ackerkultur mit Düngungsbedarf braucht eine Norm
  for (const n of NORMEN) {
    if (!codes.has(n.kultur)) fehler.push(`Norm für unbekannte Kultur ${n.kultur}`);
    if (!n.quelle?.kurz) fehler.push(`Norm ${n.kultur}: Quelle fehlt`);
    if (n.referenzertrag <= 0) fehler.push(`Norm ${n.kultur}: Referenzertrag ungültig`);
    for (const f of ['n', 'p2o5', 'k2o', 'mg'] as const) if (!(n[f] >= 0)) fehler.push(`Norm ${n.kultur}: ${f} ungültig`);
  }
  for (const k of ackerKulturen()) {
    if (['getreide', 'mais', 'hackfrucht', 'oelsaat', 'leguminose'].includes(k.kategorie) && !normHolen(k.code)) warnungen.push(`Ackerkultur ${k.code}: keine GRUD-Norm hinterlegt`);
    if (k.kategorie === 'kunstwiese' && !GRASLAND_NORMEN.intensiv) fehler.push('Grasland-Norm fehlt');
  }

  // ---- Regeln: Quelle und Text
  for (const r of PAUSEN_REGELN) if (!r.quelle?.kurz) fehler.push(`Pausenregel ${r.id}: Quelle fehlt`);
  for (const r of HOECHSTANTEILE) {
    if (!r.quelle?.kurz) fehler.push(`Höchstanteil ${r.id}: Quelle fehlt`);
    if (t(r.name) === r.name) fehler.push(`Höchstanteil ${r.id}: Text ${r.name} fehlt`);
  }
  for (const r of FACH_REGELN) {
    if (!r.quelle?.kurz) fehler.push(`Fachregel ${r.id}: Quelle fehlt`);
    if (t(r.text as Parameters<typeof t>[0]) === r.text) fehler.push(`Fachregel ${r.id}: Text ${r.text} fehlt`);
    if (r.unsicher) warnungen.push(`Fachregel ${r.id} ist als unsicher markiert`);
  }
  for (const r of PAUSEN_REGELN) if (t(r.text) === r.text) fehler.push(`Pausenregel ${r.id}: Text fehlt`);

  // ---- Dünger
  const dc = new Set<string>();
  for (const d of DUENGER) {
    if (dc.has(d.code)) fehler.push(`Dünger doppelt: ${d.code}`);
    dc.add(d.code);
    for (const [k, v] of Object.entries(d.gehalte)) if (!(v >= 0)) fehler.push(`Dünger ${d.code}: Gehalt ${k} ungültig`);
    if (d.bio === undefined) fehler.push(`Dünger ${d.code}: Bio-Zulassung nicht gekennzeichnet`);
    if (d.art.startsWith('hofduenger') && Object.keys(d.gehalte).length && !d.nAusnutzung) fehler.push(`Hofdünger ${d.code}: nAusnutzung fehlt`);
    if (d.art.startsWith('hofduenger') && Object.keys(d.gehalte).length && !d.quelleRef) fehler.push(`Hofdünger ${d.code}: Quelle fehlt`);
    if (!Object.keys(d.gehalte).length) warnungen.push(`Dünger ${d.code}: keine Gehalte hinterlegt`);
    if (d.unsicher && !d.kommentar) fehler.push(`Dünger ${d.code}: unsicher ohne kommentar`);
    if (d.gehaltBezug === 'prozent') {
      const summe = (d.gehalte.n ?? 0) + (d.gehalte.p2o5 ?? 0) + (d.gehalte.k2o ?? 0) + (d.gehalte.mg ?? 0);
      if (summe > 100) fehler.push(`Dünger ${d.code}: Gehalte über 100 %`);
    }
  }

  // ---- Kalender
  const mmdd = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
  for (const [code, k] of Object.entries(KALENDER)) {
    if (!codes.has(code) || !kulturHolen(code).acker) fehler.push(`Kalender: Kultur ${code} unbekannt`);
    for (const f of [k.saat, k.ernte, ...k.duengung.map((g) => g.fenster)]) {
      if (!mmdd.test(f.von) || !mmdd.test(f.bis)) fehler.push(`Kalender ${code}: Datumsformat ungültig`);
      else if (f.von > f.bis) fehler.push(`Kalender ${code}: Fenster ${f.von}–${f.bis} umgekehrt`);
    }
    if (!normHolen(code) && k.duengung.length) warnungen.push(`Kalender ${code}: Düngetermine ohne Norm`);
  }
  warnungen.push(`Kalenderfenster (${Object.keys(KALENDER).length} Kulturen) sind Richtwerte ohne Primärquelle (unsicher)`);
  return { fehler, warnungen };
}
