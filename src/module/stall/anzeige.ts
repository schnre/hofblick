// Anzeigetexte: Status-Zeile, Alter, Ereignisse, Gruppen. Alles über texte.ts.
import { jahrVon, tageZwischen } from '../../kern/datum';
import type { Datum, Tier, TierGruppe, Tierereignis, TierereignisTyp } from '../../kern/typen';
import { sprache } from '../../i18n';
import { FRISTEN, alterInMonaten, type TierStatus } from './fristen';
import { ohrmarkeKurz } from './ohrmarke';
import { datumText } from './datumtext';
import { t } from './texte';

/** «12. März», im anderen Jahr als `heute` mit Jahr. */
export function datumKurz(d: Datum, heute?: Datum, lang = false): string {
  const mitJahr = heute ? jahrVon(d) !== jahrVon(heute) : false;
  return datumText(d, sprache(), { day: 'numeric', month: lang ? 'long' : 'short', ...(mitJahr ? { year: 'numeric' } : {}) });
}
export const datumMitJahr = (d: Datum) => datumText(d, sprache(), { day: 'numeric', month: 'short', year: 'numeric' });

export function tageText(n: number): string {
  return n === 1 ? t('tag1') : t('tage', { n });
}

/** «heute», «morgen», «in 5 Tagen», «vor 3 Tagen». */
export function relativ(d: Datum, heute: Datum): string {
  const n = tageZwischen(heute, d);
  if (n === 0) return t('heute');
  if (n === 1) return t('morgen');
  if (n === -1) return t('gestern');
  if (n > 0) return t('inTagen', { n });
  return t('vorTagen', { n: -n });
}

export function alterText(geburt: Datum | undefined, heute: Datum): string {
  if (!geburt) return '';
  const m = alterInMonaten(geburt, heute);
  if (m < 24) return t('monate', { n: m });
  const j = Math.floor(m / 12);
  const rest = m % 12;
  return rest ? t('jahrMonate', { j, m: rest }) : t('jahre', { n: j });
}

export function gruppeName(g: TierGruppe): string {
  const k = { laktierend: 'gruppeLaktierend', galt: 'gruppeGalt', rind: 'gruppeRind', kalb: 'gruppeKalb', stier: 'gruppeStier', mast: 'gruppeMast', andere: 'gruppeAndere' } as const;
  return t(k[g]);
}
export function gruppeEinzahl(g: TierGruppe): string {
  const k = { laktierend: 'gruppeEinzahlLaktierend', galt: 'gruppeEinzahlGalt', rind: 'gruppeEinzahlRind', kalb: 'gruppeEinzahlKalb', stier: 'gruppeEinzahlStier', mast: 'gruppeEinzahlMast', andere: 'gruppeEinzahlAndere' } as const;
  return t(k[g]);
}

/** Anzeigename: Name, sonst Kurzform der Ohrmarke. */
export const tierTitel = (tier: { name?: string; ohrmarke: string }) => tier.name?.trim() || ohrmarkeKurz(tier.ohrmarke);

export interface Pille {
  text: string;
  farbe: 'rot' | 'gelb' | 'grau' | 'gruen';
}

/** Wichtigste Pille für die Liste: laufende Wartefrist zuerst, dann anstehende Termine. */
export function pilleFuer(tier: Tier, st: TierStatus, heute: Datum): Pille | undefined {
  if (tier.status === 'abgang') return undefined;
  if (st.milchGesperrt && st.wartefristMilchBis) return { text: t('pilleWartefristMilch', { datum: datumKurz(st.wartefristMilchBis, heute) }), farbe: 'rot' };
  if (st.fleischGesperrt && st.wartefristFleischBis) return { text: t('pilleWartefristFleisch', { datum: datumKurz(st.wartefristFleischBis, heute) }), farbe: 'rot' };
  if (st.erwarteteAbkalbung && tageZwischen(heute, st.erwarteteAbkalbung) <= FRISTEN.abkalbungVorwarnTage && st.fortpflanzung !== 'keine') {
    return { text: t('pilleAbkalbungBald'), farbe: 'gelb' };
  }
  if (st.trockenstellenFaellig && tageZwischen(heute, st.trockenstellenFaellig) <= FRISTEN.trockenstellenVorwarnTage && st.fortpflanzung === 'traechtig') {
    return { text: t('pilleTrockenstellen'), farbe: 'gelb' };
  }
  if (st.traechtigkeitsuntersuchungFaellig && st.traechtigkeitsuntersuchungFaellig <= heute) return { text: t('pilleTU'), farbe: 'gelb' };
  if (st.erwarteteBrunst && Math.abs(tageZwischen(heute, st.erwarteteBrunst)) <= FRISTEN.brunstToleranzTage) return { text: t('pilleBrunst'), farbe: 'gelb' };
  return undefined;
}

/** Untertitel in der Herdenliste. */
export function statusZeile(tier: Tier, st: TierStatus, heute: Datum): string {
  if (tier.status === 'abgang') {
    return t('stAbgang', { datum: tier.abgang ? datumKurz(tier.abgang.datum, heute) : '–', grund: tier.abgang ? abgangGrundName(tier.abgang.grund) : '' });
  }
  const alter = alterText(tier.geburt, heute);
  switch (tier.gruppe) {
    case 'kalb': return t('stKalbAlter', { alter });
    case 'stier': return t('stStierAlter', { alter });
    case 'mast': return t('stMastAlter', { alter });
    case 'andere': return t('stAndereAlter', { alter });
    default:
  }
  const galt = tier.gruppe === 'galt';
  if (st.fortpflanzung === 'traechtig' && st.erwarteteAbkalbung) {
    return t(galt ? 'stTraechtigGalt' : 'stTraechtig', { n: st.tageTraechtig ?? 0, datum: datumKurz(st.erwarteteAbkalbung, heute, true) });
  }
  if (st.fortpflanzung === 'besamt') {
    const n = st.tageSeitBesamung ?? 0;
    if (n === 0) return t('stBesamtHeute');
    if (st.traechtigkeitsuntersuchungFaellig && st.traechtigkeitsuntersuchungFaellig <= heute) return t('stBesamtPruefen', { n });
    if (n <= FRISTEN.brunstzyklusTage + FRISTEN.brunstToleranzTage) return t('stBesamtBrunst', { n });
    return t('stBesamt', { n });
  }
  if (tier.gruppe === 'rind' && st.fortpflanzung === 'offen' && !st.letzteAbkalbung) {
    return st.letzteBrunst ? t('stRindAlter', { alter }) + ' · ' + t('stOffenBrunst', { datum: datumKurz(st.letzteBrunst, heute) }) : t('stRindAlter', { alter });
  }
  if (st.letzteAbkalbung && st.tageSeitAbkalbung !== undefined) {
    if (st.fruehestensBesamung && st.fruehestensBesamung > heute) return t('stNachAbkalbungWarten', { n: st.tageSeitAbkalbung, datum: datumKurz(st.fruehestensBesamung, heute) });
    if (!galt) return t('stNachAbkalbungBereit', { n: st.tageSeitAbkalbung });
  }
  if (st.letzteBrunst) return t('stOffenBrunst', { datum: datumKurz(st.letzteBrunst, heute) });
  return galt ? t('stOffenGalt') : t('stOffen');
}

export function abgangGrundName(g: NonNullable<Tier['abgang']>['grund']): string {
  const k = { verkauf: 'abgangVerkauf', schlachtung: 'abgangSchlachtung', tod: 'abgangTod', alp: 'abgangAlp', andere: 'abgangAndere' } as const;
  return t(k[g]);
}

// ---------------------------------------------------------------- Ereignisse

export const EREIGNIS_EMOJI: Record<TierereignisTyp, string> = {
  brunst: '💞',
  besamung: '🧬',
  traechtigkeit: '🤰',
  abkalbung: '🐮',
  trockenstellen: '🌙',
  behandlung: '💉',
  klauenpflege: '🦶',
  gewicht: '⚖️',
  weidegang: '🌿',
  umstallen: '🔀',
  zugang: '📥',
  abgang: '📤',
  notiz: '📝',
};

export function ereignisName(typ: TierereignisTyp): string {
  const k = {
    brunst: 'evBrunst', besamung: 'evBesamung', traechtigkeit: 'evTraechtigkeit', abkalbung: 'evAbkalbung', trockenstellen: 'evTrockenstellen',
    behandlung: 'evBehandlung', klauenpflege: 'evKlauenpflege', gewicht: 'evGewicht', weidegang: 'evWeidegang', umstallen: 'evUmstallen', zugang: 'evZugang', abgang: 'evAbgang', notiz: 'evNotiz',
  } as const;
  return t(k[typ]);
}

/** Zusammenfassung der Einzelheiten eines Ereignisses für die Zeitleiste. */
export function ereignisDetail(e: Tierereignis, heute: Datum): string {
  const teile: string[] = [];
  if (e.besamung) {
    if (e.besamung.stier) teile.push(t('evStier', { name: e.besamung.stier }));
    if (e.besamung.besamer) teile.push(t('evBesamer', { name: e.besamung.besamer }));
    if (e.besamung.art === 'natursprung') teile.push(t('evArtNatur'));
    if (e.besamung.art === 'et') teile.push(t('evArtEt'));
  }
  if (e.traechtigkeit) {
    teile.push(t(e.traechtigkeit.ergebnis === 'positiv' ? 'evTraechtigkeitPositiv' : e.traechtigkeit.ergebnis === 'negativ' ? 'evTraechtigkeitNegativ' : 'evTraechtigkeitUnklar'));
  }
  if (e.abkalbung) {
    if (e.abkalbung.totgeburt) teile.push(t('evTotgeburt'));
    if (e.abkalbung.kalbOhrmarke) teile.push(t('evKalb', { ohrmarke: ohrmarkeKurz(e.abkalbung.kalbOhrmarke) }));
    if (e.abkalbung.verlauf && e.abkalbung.verlauf !== 'leicht') {
      const k = { leicht: 'evVerlaufLeicht', mittel: 'evVerlaufMittel', schwer: 'evVerlaufSchwer', kaiserschnitt: 'evVerlaufKaiserschnitt' } as const;
      teile.push(t(k[e.abkalbung.verlauf]));
    }
  }
  if (e.behandlung) {
    teile.push([e.behandlung.diagnose, e.behandlung.medikament].filter(Boolean).join(' · '));
    if (e.behandlung.menge) teile.push(e.behandlung.menge);
    if (e.behandlung.wartefristMilchBis) teile.push(t('evMilchBis', { datum: datumKurz(e.behandlung.wartefristMilchBis, heute) }));
    if (e.behandlung.wartefristFleischBis) teile.push(t('evFleischBis', { datum: datumKurz(e.behandlung.wartefristFleischBis, heute) }));
  }
  if (e.gewichtKg !== undefined) teile.push(t('kg', { n: e.gewichtKg }));
  if (e.notiz) teile.push(e.notiz);
  return teile.join(' · ');
}
