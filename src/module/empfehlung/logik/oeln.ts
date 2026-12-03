// ÖLN-Check und Planung: Zusammenfassung in einem Satz, Planungsliste, Hinweise für «Heute». Reine Funktionen.
import type { Anbau, Betrieb, Feld } from '../../../kern/typen';
import { oelnCheck, type Ampel, type Betriebsbeduerfnisse, type OelnCheckErgebnis } from '../../agronomie';
import { t } from '../texte';
import { istHerbst } from './zeit';
import type { Datum } from '../../../kern/typen';

export function checkFuerJahr(daten: { betrieb: Betrieb; felder: Feld[]; anbau: Anbau[] }, jahr: number, bedarf?: Betriebsbeduerfnisse): OelnCheckErgebnis {
  return oelnCheck({ betrieb: daten.betrieb, felder: daten.felder, anbauAlle: daten.anbau, jahr, bedarf });
}

export interface Zusammenfassung {
  ampel: Ampel;
  text: string;
}

/** Ein Satz zum Stand: «Alles im grünen Bereich», «2 Felder verletzen Anbaupausen» usw. */
export function zusammenfassen(r: OelnCheckErgebnis): Zusammenfassung {
  if (r.ampel === 'grau') return { ampel: 'grau', text: t('zusLeer', { jahr: r.jahr }) };
  const rotFelder = r.felder.filter((f) => f.ampel === 'rot').length;
  const gelbFelder = r.felder.filter((f) => f.ampel === 'gelb').length;
  const betriebRot = r.betrieb.some((b) => b.wirkung === 'ausschluss');
  const betriebGelb = r.betrieb.filter((b) => b.wirkung === 'abzug').length;
  const teile: string[] = [];
  if (rotFelder) {
    const v1 = r.variante === 1;
    teile.push(rotFelder === 1 ? t(v1 ? 'zusPausenEins' : 'zusVorgabenEins') : t(v1 ? 'zusPausenMehr' : 'zusVorgabenMehr', { n: rotFelder }));
  }
  if (betriebRot) teile.push(t('zusBetrieb'));
  if (teile.length) return { ampel: 'rot', text: teile.length > 1 ? t('zusUnd', { a: teile[0], b: teile[1] }) : teile[0] };
  const hinweise = gelbFelder + betriebGelb;
  if (hinweise) return { ampel: 'gelb', text: hinweise === 1 ? t('zusHinweisEins') : t('zusHinweisMehr', { n: hinweise }) };
  const offen = r.felder.filter((f) => f.ampel === 'grau').length;
  if (offen) return { ampel: 'gelb', text: offen === 1 ? t('zusBisherEins', { jahr: r.jahr }) : t('zusBisher', { n: offen, jahr: r.jahr }) };
  return { ampel: r.ampel, text: r.oelnPflicht ? t('zusGruen') : t('zusGruenKlein') };
}

export interface PlanungsZeile {
  feld: Feld;
  /** Geplanter oder erfasster Anbau (Hauptkultur) im Jahr. */
  anbau?: Anbau;
}

/** Alle aktiven Ackerfelder mit ihrer Hauptkultur im Jahr (oder «noch offen»), nach Name sortiert. */
export function planungsZeilen(felder: readonly Feld[], anbau: readonly Anbau[], jahr: number): PlanungsZeile[] {
  return felder
    .filter((f) => !f.geloescht && f.aktiv && f.typ === 'acker')
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    .map((feld) => ({ feld, anbau: anbau.find((a) => !a.geloescht && a.feldId === feld.id && a.art === 'haupt' && a.jahr === jahr) }));
}

export const felderOhnePlanung = (felder: readonly Feld[], anbau: readonly Anbau[], jahr: number): Feld[] =>
  planungsZeilen(felder, anbau, jahr).filter((z) => !z.anbau).map((z) => z.feld);

/** Gibt es im Jahr schon geplanten oder erfassten Anbau auf Ackerfeldern? */
export const hatAnbauImJahr = (felder: readonly Feld[], anbau: readonly Anbau[], jahr: number): boolean =>
  planungsZeilen(felder, anbau, jahr).some((z) => !!z.anbau);

/** Eintrag für «Heute»: im Herbst, wenn für das nächste Jahr noch Ackerfelder ohne Planung sind. */
export function planungsHinweis(felder: readonly Feld[], anbau: readonly Anbau[], tag: Datum): { jahr: number; felder: Feld[] } | undefined {
  if (!istHerbst(tag)) return undefined;
  const jahr = Number(tag.slice(0, 4)) + 1;
  const offen = felderOhnePlanung(felder, anbau, jahr);
  return offen.length ? { jahr, felder: offen } : undefined;
}
