// Fruchtfolge: Regeltabellen (Daten) und reine Funktionen `kulturVorschlaege` und `oelnCheck`.
//
// Zeitmodell: `Anbau.jahr` ist das Erntejahr. Eine «Anbaupause von p Jahren» heisst: zwischen zwei
// Hauptkulturen der betroffenen Art liegen p Jahre mit anderen Kulturen. Bei Erntejahren y (früher) und Y (später)
// ist die Pause also Y − y − 1 und muss ≥ p sein (KIP 2026 S. 8: «Ein Jahr entspricht 12 Monaten»).
import type { Anbau, Begruendung, Betrieb, Feld, Hoehenzone, Label, QuellenVerweis } from '../../kern/typen';
import { ackerKulturen, kulturHolen, type Kultur, type FruchtfolgeGruppe } from './kulturen';
import { mehrsprachig } from '../../i18n';
import { QUELLE } from './quellen';
import { jahreText, t } from './texte';

// ------------------------------------------------------------------ Typen

export type Eignung = 'gut' | 'moeglich' | 'nicht_erlaubt';
export type Ampel = 'gruen' | 'gelb' | 'rot' | 'grau';

/** Begründung mit Regelkennung; `unsicher` = Regel/Wert nicht abschliessend belegt. */
export interface BegruendungAgro extends Begruendung {
  regel: string;
  unsicher?: boolean;
}

export type FruchtfolgeBetrieb = Pick<Betrieb, 'label' | 'oelnVariante' | 'hoehenzone'>;

export interface Betriebsbeduerfnisse {
  /** Bedarf an Raufutter (Milchvieh): «hoch» bevorzugt Kunstwiese und Silomais leicht. */
  raufutterBedarf?: 'tief' | 'normal' | 'hoch';
}

export interface VorschlagEingabe {
  feld: Feld;
  /** Anbau-Historie dieses Felds (beliebig viele Jahre; nur `art: 'haupt'` zählt). */
  historie: Anbau[];
  betrieb: FruchtfolgeBetrieb;
  /** Erntejahr der Kultur, die gesucht wird. Standard: letztes Jahr der Historie + 1. */
  jahr?: number;
  /** Alle Felder und deren Anbau (für Flächenanteile, Variante 2). Anbau des Zieljahrs = bereits geplante Belegung. */
  felder?: Feld[];
  anbauAlle?: Anbau[];
  bedarf?: Betriebsbeduerfnisse;
  /** Nur diese Kulturcodes bewerten (Standard: alle Ackerkulturen). */
  kulturen?: string[];
  /** Anbauform, falls der Mais schon feststeht (sonst gilt die strengste Variante). */
  maisAnbauform?: MaisForm;
}

export interface KulturVorschlag {
  kultur: Kultur;
  eignung: Eignung;
  /** 0–100; bei `nicht_erlaubt` immer 0. */
  punkte: number;
  begruendungen: BegruendungAgro[];
}

// ------------------------------------------------------------------ Konstanten und Regeltabellen

/** Schwelle für beide ÖLN-Fruchtfolgevarianten: mehr als 3 ha offene Ackerfläche (KIP 2026 S. 8, 10). */
export const OELN_SCHWELLE_ARE = 300;

/** Ab dieser Zahl Hauptnutzungsjahre zählt eine Kunstwiese als Dauergrünland (KIP 2026 S. 10). */
export const KUNSTWIESE_MAX_JAHRE = 6;

/** Minimale Anzahl Kulturen in Variante 2 (Betriebe nördlich der Alpen, KIP 2026 S. 10). */
export const V2_MIN_KULTUREN = 4;

/** Eine Kultur zählt in Variante 2 erst ab diesem Anteil der Ackerfläche (kleinere Anteile werden addiert). */
export const V2_KULTUR_MIN_ANTEIL = 10;

type Programm = 'oeln' | 'ip-suisse' | 'bio-suisse';

/** Mais-Anbauform (Erfassung im Anbau); fehlt sie, gilt die strengste Variante «übrige». */
export type MaisForm = NonNullable<Anbau['maisAnbauform']>;

/**
 * KIP 2026 S. 8–11, Mais je Anbauform: maximale Jahre in Folge, Anbaupause danach (Variante 1) und Höchstanteil an der Ackerfläche (Variante 2).
 * Maiswiese 3 J. / 2 J. Pause / 60 %; Untersaat, Mulch-/Streifenfrässaat, Direktsaat 2 J. / 2 J. / 50 %; übrige 2 J. / 3 J. / 40 %.
 */
export const MAIS_REGELN: Record<MaisForm, { maxJahre: number; pause: number; maxAnteil: number }> = {
  maiswiese: { maxJahre: 3, pause: 2, maxAnteil: 60 },
  untersaat: { maxJahre: 2, pause: 2, maxAnteil: 50 },
  mulch_direktsaat: { maxJahre: 2, pause: 2, maxAnteil: 50 },
  uebrige: { maxJahre: 2, pause: 3, maxAnteil: 40 },
};
const MAIS_STRENGSTE: MaisForm = 'uebrige';
const MAIS_MILDESTE: MaisForm = 'maiswiese';

/** Strengste Form einer Menge von Formen (unbekannt = strengste); leere Menge = strengste. */
function maisStrengste(formen: (MaisForm | undefined)[]): { form: MaisForm; bekannt: boolean } {
  if (!formen.length) return { form: MAIS_STRENGSTE, bekannt: false };
  let form: MaisForm = MAIS_MILDESTE;
  let bekannt = true;
  for (const f of formen) {
    if (!f) {
      bekannt = false;
      return { form: MAIS_STRENGSTE, bekannt };
    }
    if (MAIS_REGELN[f].maxAnteil < MAIS_REGELN[form].maxAnteil || (MAIS_REGELN[f].pause > MAIS_REGELN[form].pause)) form = f;
  }
  return { form, bekannt };
}
const MAIS_FORM_TEXT: Record<MaisForm, 'formMaiswiese' | 'formUntersaat' | 'formMulch' | 'formUebrige'> = { maiswiese: 'formMaiswiese', untersaat: 'formUntersaat', mulch_direktsaat: 'formMulch', uebrige: 'formUebrige' };

export interface PausenRegel {
  id: string;
  programm: Programm;
  /** Textschlüssel (texte.ts). */
  text: 'pauseOeln' | 'pauseIps' | 'pauseBio';
  /** Trifft die Regel auf (spätere Kultur, frühere Kultur)? */
  trifft: (spaeter: Kultur, frueher: Kultur) => boolean;
  /** Anbaupause in Jahren (kann von den Kulturen abhängen). */
  pause: (spaeter: Kultur, frueher: Kultur) => number;
  quelle: QuellenVerweis;
  unsicher?: boolean;
}

const gruppe = (k: Kultur, ...g: FruchtfolgeGruppe[]) => g.includes(k.ffGruppe);
const kartoffel = (k: Kultur) => k.ffGruppe === 'kartoffel';
const gleicheFamilie = (a: Kultur, b: Kultur) => !!a.familie && a.familie === b.familie;

/** «Art» im Sinne von «Hauptkulturen derselben Art» (Bio Suisse, Teil V 4.2.1). */
function artSchluessel(k: Kultur): string {
  if (k.ffGruppe === 'getreide' || k.ffGruppe === 'hafer') return k.getreideArt && k.getreideArt !== 'andere' ? `getreide_${k.getreideArt}` : k.code;
  if (k.ffGruppe === 'mais') return 'mais';
  if (k.ffGruppe === 'ruebe') return 'ruebe';
  if (k.ffGruppe === 'kartoffel') return 'kartoffel';
  if (k.ffGruppe === 'raps') return 'raps';
  return k.code;
}

/**
 * Einfache Anbaupausen. Getreide-Folgen (Anzahl Jahre hintereinander) und Mais werden separat geprüft,
 * weil sie von der Länge der Folge abhängen.
 */
export const PAUSEN_REGELN: PausenRegel[] = [
  // ---- ÖLN Variante 1 (KIP 2026 S. 8–9)
  { id: 'oeln.getreide_art', programm: 'oeln', text: 'pauseOeln', trifft: (s, f) => gruppe(s, 'getreide') && gruppe(f, 'getreide') && !!s.getreideArt && s.getreideArt !== 'andere' && s.getreideArt === f.getreideArt, pause: () => 1, quelle: QUELLE.KIP_V1 },
  { id: 'oeln.hafer', programm: 'oeln', text: 'pauseOeln', trifft: (s, f) => gruppe(s, 'hafer') && gruppe(f, 'hafer'), pause: () => 3, quelle: QUELLE.KIP_V1 },
  { id: 'oeln.ruebe', programm: 'oeln', text: 'pauseOeln', trifft: (s, f) => gruppe(s, 'ruebe') && gruppe(f, 'ruebe'), pause: () => 3, quelle: QUELLE.KIP_V1 },
  { id: 'oeln.kartoffel', programm: 'oeln', text: 'pauseOeln', trifft: (s, f) => kartoffel(s) && kartoffel(f), pause: (s, f) => (s.code === 'fruehkartoffeln' || f.code === 'fruehkartoffeln' ? 2 : 3), quelle: QUELLE.KIP_V1 },
  { id: 'oeln.soja', programm: 'oeln', text: 'pauseOeln', trifft: (s, f) => gruppe(s, 'soja') && gruppe(f, 'soja'), pause: () => 3, quelle: QUELLE.KIP_V1 },
  { id: 'oeln.ackerbohne', programm: 'oeln', text: 'pauseOeln', trifft: (s, f) => gruppe(s, 'ackerbohne') && gruppe(f, 'ackerbohne'), pause: () => 3, quelle: QUELLE.KIP_V1 },
  { id: 'oeln.proteinerbse', programm: 'oeln', text: 'pauseOeln', trifft: (s, f) => gruppe(s, 'proteinerbse') && gruppe(f, 'proteinerbse'), pause: () => 6, quelle: QUELLE.KIP_V1 },
  { id: 'oeln.raps', programm: 'oeln', text: 'pauseOeln', trifft: (s, f) => gruppe(s, 'raps') && gruppe(f, 'raps'), pause: () => 3, quelle: QUELLE.KIP_V1 },
  { id: 'oeln.sonnenblume', programm: 'oeln', text: 'pauseOeln', trifft: (s, f) => gruppe(s, 'sonnenblume') && gruppe(f, 'sonnenblume'), pause: () => 3, quelle: QUELLE.KIP_V1 },
  { id: 'oeln.raps_sonnenblume', programm: 'oeln', text: 'pauseOeln', trifft: (s, f) => (gruppe(s, 'raps') && gruppe(f, 'sonnenblume')) || (gruppe(s, 'sonnenblume') && gruppe(f, 'raps')), pause: () => 2, quelle: QUELLE.KIP_V1 },
  { id: 'oeln.uebrige_familie', programm: 'oeln', text: 'pauseOeln', trifft: (s, f) => gruppe(s, 'uebrige') && gruppe(f, 'uebrige') && gleicheFamilie(s, f), pause: () => 2, quelle: QUELLE.KIP_V1 },
  // ---- IP-SUISSE (Richtlinien Pflanzenbau V 21.06, Dez. 2023): nur Regeln, die strenger sind als der ÖLN
  { id: 'ips.ackerbohne_erbse', programm: 'ip-suisse', text: 'pauseIps', trifft: (s, f) => gruppe(s, 'ackerbohne', 'proteinerbse') && gruppe(f, 'ackerbohne', 'proteinerbse'), pause: () => 6, quelle: QUELLE.IPS },
  { id: 'ips.kartoffel', programm: 'ip-suisse', text: 'pauseIps', trifft: (s, f) => kartoffel(s) && kartoffel(f), pause: () => 3, quelle: QUELLE.IPS },
  { id: 'ips.lein', programm: 'ip-suisse', text: 'pauseIps', trifft: (s, f) => s.code === 'lein' && f.code === 'lein', pause: () => 6, quelle: QUELLE.IPS },
  { id: 'ips.buchweizen', programm: 'ip-suisse', text: 'pauseIps', trifft: (s, f) => s.code === 'buchweizen' && f.code === 'buchweizen', pause: () => 3, quelle: QUELLE.IPS },
  // ---- Bio Suisse (Teil V 4.2.1): ≥ 12 Monate zwischen zwei Hauptkulturen derselben Art (Acker, ohne Gemüse)
  { id: 'bio.gleiche_art', programm: 'bio-suisse', text: 'pauseBio', trifft: (s, f) => !gruppe(s, 'kunstwiese', 'brache', 'gemuese', 'keine') && !gruppe(f, 'kunstwiese', 'brache', 'gemuese', 'keine') && artSchluessel(s) === artSchluessel(f), pause: () => 1, quelle: QUELLE.BIO_FIBL },
];

export interface Hoechstanteil {
  id: string;
  /** Textschlüssel des Gruppennamens. */
  name: 'anteilGetreide' | 'anteilWeizen' | 'anteilHafer' | 'anteilMais' | 'anteilRuebe' | 'anteilKartoffel' | 'anteilSoja' | 'anteilAckerbohne' | 'anteilProteinerbse' | 'anteilSonnenblume' | 'anteilRaps' | 'anteilRapsSonnenblume';
  trifft: (k: Kultur) => boolean;
  /** Höchstanteil an der Ackerfläche in %. */
  prozent: number;
  /** Mais: ab hier schon Abzug, `prozent` ist dann die Grenze der günstigsten Anbauform. */
  abzugAb?: number;
  quelle: QuellenVerweis;
  unsicher?: boolean;
}

/** ÖLN Variante 2: Höchstanteile an der Ackerfläche pro Jahr (KIP 2026 S. 10–11). */
export const HOECHSTANTEILE: Hoechstanteil[] = [
  { id: 'v2.getreide', name: 'anteilGetreide', trifft: (k) => k.ffGruppe === 'getreide', prozent: 66, quelle: QUELLE.KIP_V2 },
  { id: 'v2.weizen', name: 'anteilWeizen', trifft: (k) => k.ffGruppe === 'getreide' && k.getreideArt === 'weizen_dinkel', prozent: 50, quelle: QUELLE.KIP_V2 },
  { id: 'v2.hafer', name: 'anteilHafer', trifft: (k) => k.ffGruppe === 'hafer', prozent: 25, quelle: QUELLE.KIP_V2 },
  // Mais: 40 % (übrige Anbauformen), 50 % (Untersaat, Mulch-/Streifenfrässaat, Direktsaat, nach Zwischenfutter/Kunstwiese), 60 % (Maiswiese).
  { id: 'v2.mais', name: 'anteilMais', trifft: (k) => k.ffGruppe === 'mais', prozent: 60, abzugAb: 40, quelle: QUELLE.KIP_V2, unsicher: true },
  { id: 'v2.ruebe', name: 'anteilRuebe', trifft: (k) => k.ffGruppe === 'ruebe', prozent: 25, quelle: QUELLE.KIP_V2 },
  { id: 'v2.kartoffel', name: 'anteilKartoffel', trifft: (k) => k.ffGruppe === 'kartoffel', prozent: 25, quelle: QUELLE.KIP_V2 },
  { id: 'v2.soja', name: 'anteilSoja', trifft: (k) => k.ffGruppe === 'soja', prozent: 25, quelle: QUELLE.KIP_V2 },
  { id: 'v2.ackerbohne', name: 'anteilAckerbohne', trifft: (k) => k.ffGruppe === 'ackerbohne', prozent: 25, quelle: QUELLE.KIP_V2 },
  { id: 'v2.proteinerbse', name: 'anteilProteinerbse', trifft: (k) => k.ffGruppe === 'proteinerbse', prozent: 15, quelle: QUELLE.KIP_V2 },
  { id: 'v2.sonnenblume', name: 'anteilSonnenblume', trifft: (k) => k.ffGruppe === 'sonnenblume', prozent: 25, quelle: QUELLE.KIP_V2 },
  { id: 'v2.raps', name: 'anteilRaps', trifft: (k) => k.ffGruppe === 'raps', prozent: 25, quelle: QUELLE.KIP_V2 },
  { id: 'v2.raps_sonnenblume', name: 'anteilRapsSonnenblume', trifft: (k) => k.ffGruppe === 'raps' || k.ffGruppe === 'sonnenblume', prozent: 33, quelle: QUELLE.KIP_V2 },
];

/** Vorjahres-Kontext für fachliche Regeln. */
interface FachKontext {
  kandidat: Kultur;
  /** Kulturen im Vorjahr (Y−1) und im Vor-Vorjahr (Y−2). */
  v1: Kultur[];
  v2: Kultur[];
  /** Anzahl aufeinanderfolgender Kunstwiesenjahre direkt vor dem Kandidaten. */
  kunstwieseJahre: number;
  hangProzent?: number;
  betrieb: FruchtfolgeBetrieb;
  bedarf?: Betriebsbeduerfnisse;
  /** Jahre (Y−10…Y−1), in denen Kunstwiese/Brache lag. */
  gruenlandJahre10: number;
}

export interface FachRegel {
  id: string;
  wirkung: 'abzug' | 'plus' | 'info';
  /** Punkte (negativ bei Abzug). */
  delta: number | ((c: FachKontext) => number);
  trifft: (c: FachKontext) => boolean;
  text: string;
  /** Platzhalter für den Text. */
  werte?: (c: FachKontext) => Record<string, string | number>;
  quelle: QuellenVerweis;
  unsicher?: boolean;
}

const hat = (liste: Kultur[], pred: (k: Kultur) => boolean) => liste.some(pred);
const weizenDinkel = (k: Kultur) => k.ffGruppe === 'getreide' && k.getreideArt === 'weizen_dinkel';
const getreideAlle = (k: Kultur) => k.ffGruppe === 'getreide' || k.ffGruppe === 'hafer';
const sklerotinia = (k: Kultur) => gruppe(k, 'raps', 'sonnenblume', 'soja', 'ackerbohne', 'proteinerbse');
const reihenkultur = (k: Kultur) => gruppe(k, 'mais', 'ruebe', 'kartoffel', 'soja', 'sonnenblume');
const namen = (liste: Kultur[], pred: (k: Kultur) => boolean) => liste.filter(pred).map((k) => mehrsprachig(k.name)).join(', ');

/** Fachliche Regeln (Abzug/Plus/Info). Belegte und unsichere Regeln sind getrennt markiert. */
export const FACH_REGELN: FachRegel[] = [
  { id: 'fach.fusarium_koernermais', wirkung: 'abzug', delta: -20, trifft: (c) => weizenDinkel(c.kandidat) && hat(c.v1, (k) => k.code === 'koernermais'), text: 'fusariumMais', werte: (c) => ({ kultur: mehrsprachig(c.kandidat.name) }), quelle: QUELLE.FUSARIEN },
  { id: 'fach.fusarium_silomais', wirkung: 'abzug', delta: -12, trifft: (c) => weizenDinkel(c.kandidat) && hat(c.v1, (k) => k.code === 'silomais'), text: 'fusariumMais', werte: (c) => ({ kultur: mehrsprachig(c.kandidat.name) }), quelle: QUELLE.FUSARIEN, unsicher: true },
  { id: 'fach.fusarium_getreide_andere', wirkung: 'abzug', delta: -8, trifft: (c) => getreideAlle(c.kandidat) && !weizenDinkel(c.kandidat) && hat(c.v1, (k) => k.ffGruppe === 'mais'), text: 'fusariumMais', werte: (c) => ({ kultur: mehrsprachig(c.kandidat.name) }), quelle: QUELLE.FUSARIEN, unsicher: true },
  { id: 'fach.getreide_nach_getreide', wirkung: 'abzug', delta: -15, trifft: (c) => getreideAlle(c.kandidat) && hat(c.v1, getreideAlle), text: 'getreideNachGetreide', werte: (c) => ({ kultur: mehrsprachig(c.kandidat.name), vorher: namen(c.v1, getreideAlle) }), quelle: QUELLE.FACHWISSEN, unsicher: true },
  { id: 'fach.sklerotinia', wirkung: 'abzug', delta: -10, trifft: (c) => sklerotinia(c.kandidat) && hat(c.v1, (k) => sklerotinia(k) && k.ffGruppe !== c.kandidat.ffGruppe), text: 'sklerotinia', werte: (c) => ({ kultur: mehrsprachig(c.kandidat.name), vorher: namen(c.v1, sklerotinia) }), quelle: QUELLE.KIP_V1, unsicher: true },
  { id: 'fach.kartoffel_nach_kunstwiese', wirkung: 'abzug', delta: -8, trifft: (c) => c.kandidat.ffGruppe === 'kartoffel' && hat(c.v1, (k) => k.ffGruppe === 'kunstwiese'), text: 'drahtwurm', quelle: QUELLE.FACHWISSEN, unsicher: true },
  { id: 'fach.erosion_hang', wirkung: 'abzug', delta: -8, trifft: (c) => reihenkultur(c.kandidat) && (c.hangProzent ?? 0) >= 10, text: 'erosionHang', werte: (c) => ({ hang: c.hangProzent ?? 0 }), quelle: QUELLE.KIP_BODEN, unsicher: true },
  { id: 'info.schaedlinge_nach_kunstwiese', wirkung: 'info', delta: 0, trifft: (c) => c.kunstwieseJahre > 0 && gruppe(c.kandidat, 'raps', 'mais'), text: 'schaedlingeNachKunstwiese', werte: (c) => ({ kultur: mehrsprachig(c.kandidat.name) }), quelle: QUELLE.FACHWISSEN, unsicher: true },
  // ---- Plus
  { id: 'plus.nach_kunstwiese', wirkung: 'plus', delta: 12, trifft: (c) => c.kunstwieseJahre > 0 && (weizenDinkel(c.kandidat) || gruppe(c.kandidat, 'mais', 'ruebe', 'kartoffel', 'raps')), text: 'nachKunstwiese', werte: (c) => ({ jahre: jahreText(c.kunstwieseJahre), bereich: c.kunstwieseJahre >= 3 ? '30–40' : c.kunstwieseJahre === 2 ? '20–30' : '10–20' }), quelle: QUELLE.GRUD8_T13 },
  { id: 'plus.nach_koernerleguminosen', wirkung: 'plus', delta: 10, trifft: (c) => hat(c.v1, (k) => !!k.stickstoffbindend && k.kategorie === 'leguminose') && !c.kandidat.stickstoffbindend && c.kandidat.acker && c.kandidat.ffGruppe !== 'brache', text: 'nachLeguminosen', werte: (c) => ({ vorher: namen(c.v1, (k) => !!k.stickstoffbindend) }), quelle: QUELLE.GRUD8_T13 },
  { id: 'plus.weizen_nach_raps', wirkung: 'plus', delta: 8, trifft: (c) => weizenDinkel(c.kandidat) && hat(c.v1, (k) => k.ffGruppe === 'raps'), text: 'weizenNachRaps', quelle: QUELLE.AGRIDEA_FFW, unsicher: true },
  // ---- Betrieb
  { id: 'betrieb.raufutter_kunstwiese', wirkung: 'plus', delta: 8, trifft: (c) => c.bedarf?.raufutterBedarf === 'hoch' && c.kandidat.code === 'kunstwiese', text: 'raufutterKunstwiese', quelle: QUELLE.BETRIEB },
  { id: 'betrieb.raufutter_silomais', wirkung: 'plus', delta: 6, trifft: (c) => c.bedarf?.raufutterBedarf === 'hoch' && c.kandidat.code === 'silomais', text: 'raufutterSilomais', quelle: QUELLE.BETRIEB },
  { id: 'betrieb.bio_gruenland', wirkung: 'plus', delta: 10, trifft: (c) => c.betrieb.label === 'bio-suisse' && !!c.kandidat.bioGruenland && c.gruenlandJahre10 === 0, text: 'bioGruenland', quelle: QUELLE.BIO_FIBL },
  { id: 'betrieb.bio_boden', wirkung: 'plus', delta: 4, trifft: (c) => c.betrieb.label === 'bio-suisse' && !!c.kandidat.bioBodenschuetzend && c.gruenlandJahre10 > 0, text: 'bioBoden', quelle: QUELLE.BIO_RL },
  // ---- Info
  { id: 'info.winterbedeckung', wirkung: 'info', delta: 0, trifft: (c) => c.kandidat.acker && !c.kandidat.winter && !gruppe(c.kandidat, 'kunstwiese', 'brache', 'gemuese') && c.kandidat.kategorie !== 'zwischenkultur', text: 'winterbedeckung', quelle: QUELLE.KIP_BODEN },
];

// ------------------------------------------------------------------ Hilfsfunktionen

type Historie = Map<number, Kultur[]>;

/** Mais-Anbauformen je Jahr, parallel zu den Kulturen der Historie (nur Mais-Einträge; `undefined` = nicht erfasst). */
const MAIS_FORMEN = new WeakMap<Historie, Map<number, (MaisForm | undefined)[]>>();
const maisFormenImJahr = (h: Historie, jahr: number): (MaisForm | undefined)[] => MAIS_FORMEN.get(h)?.get(jahr) ?? [];

/** Historie bis ausschliesslich `jahr` (behält die Mais-Anbauformen). */
export function historieBis(h: Historie, jahr: number): Historie {
  const neu: Historie = new Map([...h].filter(([j]) => j < jahr));
  const formen = MAIS_FORMEN.get(h);
  if (formen) MAIS_FORMEN.set(neu, new Map([...formen].filter(([j]) => j < jahr)));
  return neu;
}

/** Hauptkulturen eines Felds je Erntejahr. */
export function historieAufbauen(anbau: Anbau[], feldId?: string): Historie {
  const m: Historie = new Map();
  const formen = new Map<number, (MaisForm | undefined)[]>();
  for (const a of anbau) {
    if (a.geloescht || a.art !== 'haupt') continue;
    if (feldId && a.feldId !== feldId) continue;
    const l = m.get(a.jahr) ?? [];
    const kultur = kulturHolen(a.kultur);
    l.push(kultur);
    m.set(a.jahr, l);
    if (kultur.ffGruppe === 'mais') formen.set(a.jahr, [...(formen.get(a.jahr) ?? []), a.maisAnbauform]);
  }
  MAIS_FORMEN.set(m, formen);
  return m;
}

function kulturenImJahr(h: Historie, jahr: number): Kultur[] {
  return h.get(jahr) ?? [];
}

function aufeinanderfolgend(h: Historie, bisJahr: number, pred: (k: Kultur) => boolean): number {
  let n = 0;
  for (let j = bisJahr; kulturenImJahr(h, j).some(pred); j--) n++;
  return n;
}

const bg = (regel: string, wirkung: Begruendung['wirkung'], text: string, quelle: QuellenVerweis, unsicher?: boolean): BegruendungAgro => ({ regel, wirkung, text, quelle, ...(unsicher ? { unsicher } : {}) });

export interface FolgePruefung {
  ausschluesse: BegruendungAgro[];
  abzuege: BegruendungAgro[];
  plus: BegruendungAgro[];
  info: BegruendungAgro[];
  /** Summe der Punkte (Abzug negativ, Plus positiv). */
  delta: number;
}

/**
 * Prüft eine Kultur für das Erntejahr `jahr` gegen die Anbau-Historie eines Felds:
 * Anbaupausen (ÖLN V1, Label) und fachliche Regeln. Quelle der Wahrheit für `kulturVorschlaege` und `oelnCheck`.
 * @param oelnPflicht false = ÖLN-Fruchtfolge nicht verbindlich (≤ 3 ha offene Ackerfläche): Ausschlüsse werden zu Abzügen.
 */
export function folgePruefen(kandidat: Kultur, jahr: number, h: Historie, betrieb: FruchtfolgeBetrieb, opt: { hangProzent?: number; bedarf?: Betriebsbeduerfnisse; oelnPflicht?: boolean; maisForm?: MaisForm } = {}): FolgePruefung {
  const res: FolgePruefung = { ausschluesse: [], abzuege: [], plus: [], info: [], delta: 0 };
  const oelnPflicht = opt.oelnPflicht ?? true;
  const label: Label = betrieb.label;

  const ausschluss = (b: BegruendungAgro, programm: Programm) => {
    if (programm === 'oeln' && !oelnPflicht) {
      res.abzuege.push({ ...b, wirkung: 'abzug', text: `${b.text} ${t('nichtVerbindlich')}` });
      res.delta -= 25;
    } else res.ausschluesse.push(b);
  };

  // Anbaupausen aus Tabelle
  for (const r of PAUSEN_REGELN) {
    if (r.programm === 'ip-suisse' && label !== 'ip-suisse') continue;
    if (r.programm === 'bio-suisse' && label !== 'bio-suisse') continue;
    // ÖLN-Regeln gelten für alle Labels (Bio: nicht abschliessend geprüft, siehe QUELLEN.md).
    // Variante 2 kennt keine Anbaupausen je Kultur, nur die Pause von 2 Jahren für übrige Kulturen derselben Familie.
    if (r.programm === 'oeln' && betrieb.oelnVariante === 2 && r.id !== 'oeln.uebrige_familie') continue;
    const maxPause = 6;
    for (let y = jahr - 1; y >= jahr - maxPause - 1; y--) {
      for (const f of kulturenImJahr(h, y)) {
        if (!r.trifft(kandidat, f)) continue;
        const pause = r.pause(kandidat, f);
        const abstand = jahr - y - 1;
        if (abstand < pause) {
          const text = t(r.text, { kultur: mehrsprachig(kandidat.name), vorher: mehrsprachig(f.name), jahr: y, pause: jahreText(pause), abstand: jahreText(abstand) });
          ausschluss(bg(r.id, 'ausschluss', text, r.quelle, r.unsicher), r.programm);
        }
      }
    }
  }

  // Getreide-Folgen (ohne Hafer): nach 2 Jahren Getreide 1 Jahr Pause, nach 3 Jahren 2 Jahre (KIP 2026 S. 8)
  if (kandidat.ffGruppe === 'getreide' && betrieb.oelnVariante === 1) {
    const istG = (k: Kultur) => k.ffGruppe === 'getreide';
    for (let gap = 0; gap <= 1; gap++) {
      const ende = jahr - 1 - gap;
      const n = aufeinanderfolgend(h, ende, istG);
      const noetig = n >= 3 ? 2 : n === 2 ? 1 : 0;
      if (n > 0 && gap < noetig) {
        ausschluss(bg('oeln.getreide_folge', 'ausschluss', t('getreideFolge', { n, pause: jahreText(noetig), abstand: jahreText(gap) }), QUELLE.KIP_V1), 'oeln');
        break;
      }
    }
  }

  // Mais je Anbauform (KIP 2026 S. 8–9): Maiswiese max. 3 Jahre in Folge, dann 2 Jahre Pause; Untersaat/Mulch-/Direktsaat max. 2 Jahre, dann 2 Jahre Pause;
  // übrige max. 2 Jahre, dann 3 Jahre Pause (und höchstens 2 von 5 Jahren). Fehlt die Anbauform, gilt die strengste Variante und es gibt einen Hinweis.
  if (kandidat.ffGruppe === 'mais' && betrieb.oelnVariante === 1) {
    const istM = (k: Kultur) => k.ffGruppe === 'mais';
    const kForm = opt.maisForm;
    const kStreng = maisStrengste([kForm]);
    let formUnbekannt = !kStreng.bekannt;
    let verletzt = false;
    // letzter Maislauf vor dem Kandidaten (nur wenn weniger als 3 Jahre Abstand, länger ist keine Pause nötig)
    let gap = 0;
    while (gap <= 3 && !kulturenImJahr(h, jahr - 1 - gap).some(istM)) gap++;
    if (gap <= 3) {
      const ende = jahr - 1 - gap;
      const n = aufeinanderfolgend(h, ende, istM);
      const lauf: (MaisForm | undefined)[] = [];
      for (let y = ende; y > ende - n; y--) lauf.push(...maisFormenImJahr(h, y));
      if (gap === 0) {
        // der Kandidat verlängert den Lauf: Form = strengste von Lauf und Kandidat
        const alle = maisStrengste([...lauf, kForm]);
        if (!alle.bekannt) formUnbekannt = true;
        const max = MAIS_REGELN[alle.form].maxJahre;
        if (n + 1 > max) {
          verletzt = true;
          ausschluss(bg('oeln.mais_folge', 'ausschluss', t('maisFolgeMax', { form: t(MAIS_FORM_TEXT[alle.form]), max, n: n + 1 }), QUELLE.KIP_V1, !alle.bekannt), 'oeln');
        }
      } else {
        // Pause nach dem Lauf richtet sich nach der Form des Laufs
        const vorher = maisStrengste(lauf);
        if (!vorher.bekannt) formUnbekannt = true;
        const noetig = n >= 2 ? MAIS_REGELN[vorher.form].pause : 1;
        if (gap < noetig) {
          verletzt = true;
          ausschluss(bg('oeln.mais_folge', 'ausschluss', t('maisFolge', { form: t(MAIS_FORM_TEXT[vorher.form]), n, pause: jahreText(noetig), abstand: jahreText(gap) }), QUELLE.KIP_V1, !vorher.bekannt), 'oeln');
        }
      }
    }
    // «2 von 5 Jahren» gilt nur für übrige Anbauformen
    if (!verletzt && kStreng.form === 'uebrige') {
      let imFenster = 0;
      for (let y = jahr - 4; y <= jahr - 1; y++) if (kulturenImJahr(h, y).some(istM)) imFenster++;
      if (imFenster >= 2) ausschluss(bg('oeln.mais_2von5', 'ausschluss', t('mais2von5', { n: imFenster }), QUELLE.KIP_V1, !kStreng.bekannt), 'oeln');
    }
    if (formUnbekannt && gap <= 3) res.info.push(bg('oeln.mais_form_fehlt', 'info', t('maisFormFehlt'), QUELLE.KIP_V1));
  }

  // Kunstwiese: ab dem 7. Hauptnutzungsjahr Dauergrünland (KIP 2026 S. 10)
  const kwJahre = aufeinanderfolgend(h, jahr - 1, (k) => k.ffGruppe === 'kunstwiese');
  if (kandidat.ffGruppe === 'kunstwiese' && kwJahre >= KUNSTWIESE_MAX_JAHRE) {
    ausschluss(bg('oeln.kunstwiese_max', 'ausschluss', t('kunstwieseMax', { n: kwJahre + 1, max: KUNSTWIESE_MAX_JAHRE }), QUELLE.KIP_V1), 'oeln');
  }

  // Fachliche Regeln
  let gruenland10 = 0;
  for (let y = jahr - 10; y <= jahr - 1; y++) if (kulturenImJahr(h, y).some((k) => k.bioGruenland)) gruenland10++;
  const ctx: FachKontext = {
    kandidat,
    v1: kulturenImJahr(h, jahr - 1),
    v2: kulturenImJahr(h, jahr - 2),
    kunstwieseJahre: kwJahre,
    hangProzent: opt.hangProzent,
    betrieb,
    bedarf: opt.bedarf,
    gruenlandJahre10: gruenland10,
  };
  for (const r of FACH_REGELN) {
    if (!r.trifft(ctx)) continue;
    const delta = typeof r.delta === 'function' ? r.delta(ctx) : r.delta;
    const b = bg(r.id, r.wirkung, t(r.text as Parameters<typeof t>[0], r.werte?.(ctx)), r.quelle, r.unsicher);
    if (r.wirkung === 'abzug') res.abzuege.push(b);
    else if (r.wirkung === 'plus') res.plus.push(b);
    else res.info.push(b);
    res.delta += delta;
  }
  return res;
}

// ------------------------------------------------------------------ Flächenanteile (Variante 2)

export interface PlanEintrag {
  feldId: string;
  flaecheAren: number;
  kultur: Kultur;
  /** Nur Mais: erfasste Anbauform (`undefined` = nicht erfasst, strengste Grenze). */
  maisForm?: MaisForm;
}

/** Belegung eines Jahres aus Feldern und Anbau (nur Hauptkulturen auf Ackerflächen inkl. Kunstwiese). */
export function planAufbauen(felder: Feld[], anbau: Anbau[], jahr: number, ersetze?: { feldId: string; kultur: Kultur; maisForm?: MaisForm }): PlanEintrag[] {
  const nachFeld = new Map(felder.map((f) => [f.id, f]));
  const plan: PlanEintrag[] = [];
  for (const a of anbau) {
    if (a.geloescht || a.art !== 'haupt' || a.jahr !== jahr) continue;
    const f = nachFeld.get(a.feldId);
    if (!f || f.geloescht || !f.aktiv) continue;
    if (ersetze && ersetze.feldId === f.id) continue;
    const k = kulturHolen(a.kultur);
    if (k.acker && k.kategorie !== 'zwischenkultur') plan.push({ feldId: f.id, flaecheAren: f.flaecheAren, kultur: k, ...(k.ffGruppe === 'mais' && a.maisAnbauform ? { maisForm: a.maisAnbauform } : {}) });
  }
  if (ersetze) {
    const f = nachFeld.get(ersetze.feldId);
    if (f && ersetze.kultur.acker) plan.push({ feldId: f.id, flaecheAren: f.flaecheAren, kultur: ersetze.kultur, ...(ersetze.maisForm ? { maisForm: ersetze.maisForm } : {}) });
  }
  return plan;
}

export interface Kennzahlen {
  /** Ackerfläche inkl. Kunstwiese (Bezugsgrösse der Anteile). */
  ackerflaecheAren: number;
  /** Offene Ackerfläche (ohne Kunstwiese) – Bezugsgrösse der 3-ha-Schwelle. */
  offeneAckerflaecheAren: number;
  anteile: { id: string; name: Hoechstanteil['name']; prozent: number; max: number; abzugAb?: number; ueberschritten: boolean; unsicher?: boolean }[];
  /** Anzahl Kulturen im Sinne der KIP (Variante 2). */
  anzahlKulturen: number;
  /** Anteil bodenschützender Kulturen (Bio) in %. */
  bioBodenschuetzendProzent: number;
  /** Anteil Grünland (Kunstwiese, Bunt-/Rotationsbrache) in %. */
  bioGruenlandProzent: number;
}

/** Zählt Kulturen nach KIP 2026 S. 10: ≥ 10 % je Kultur; kleinere Anteile werden addiert (> 10 % eine, > 20 % zwei, > 30 % drei). */
export function kulturenZaehlen(anteile: Map<string, number>): number {
  let n = 0;
  let rest = 0;
  for (const p of anteile.values()) {
    if (p >= V2_KULTUR_MIN_ANTEIL) n++;
    else rest += p;
  }
  n += rest > 30 ? 3 : rest > 20 ? 2 : rest > 10 ? 1 : 0;
  return n;
}

export function kennzahlenBerechnen(plan: PlanEintrag[]): Kennzahlen {
  const total = plan.reduce((s, p) => s + p.flaecheAren, 0);
  const offen = plan.filter((p) => p.kultur.kategorie !== 'kunstwiese').reduce((s, p) => s + p.flaecheAren, 0);
  const pct = (aren: number) => (total > 0 ? (aren / total) * 100 : 0);
  const anteile = HOECHSTANTEILE.map((h) => {
    const betroffen = plan.filter((x) => h.trifft(x.kultur));
    const p = pct(betroffen.reduce((s, x) => s + x.flaecheAren, 0));
    if (h.id === 'v2.mais') {
      // Höchstanteil nach Anbauform, bei gemischten Formen nach Fläche gewichtet (KIP 2026 S. 11). Unbekannte Form: strengste (40 %) bzw. mildeste Grenze (60 %).
      const fl = betroffen.reduce((s, x) => s + x.flaecheAren, 0);
      const gew = (f: (x: PlanEintrag) => number) => (fl > 0 ? Math.round((betroffen.reduce((s, x) => s + f(x) * x.flaecheAren, 0) / fl) * 10) / 10 : f({ maisForm: undefined } as PlanEintrag));
      const max = gew((x) => MAIS_REGELN[x.maisForm ?? MAIS_MILDESTE].maxAnteil);
      const streng = gew((x) => MAIS_REGELN[x.maisForm ?? MAIS_STRENGSTE].maxAnteil);
      const abzugAb = streng < max ? streng : undefined;
      return { id: h.id, name: h.name, prozent: Math.round(p * 10) / 10, max, abzugAb, ueberschritten: p > (abzugAb ?? max), unsicher: abzugAb !== undefined };
    }
    return { id: h.id, name: h.name, prozent: Math.round(p * 10) / 10, max: h.prozent, abzugAb: h.abzugAb, ueberschritten: p > (h.abzugAb ?? h.prozent), unsicher: h.unsicher };
  });
  const nachKultur = new Map<string, number>();
  for (const p of plan) nachKultur.set(p.kultur.code, (nachKultur.get(p.kultur.code) ?? 0) + pct(p.flaecheAren));
  return {
    ackerflaecheAren: total,
    offeneAckerflaecheAren: offen,
    anteile,
    anzahlKulturen: kulturenZaehlen(nachKultur),
    bioBodenschuetzendProzent: Math.round(pct(plan.filter((x) => x.kultur.bioBodenschuetzend).reduce((s, x) => s + x.flaecheAren, 0)) * 10) / 10,
    bioGruenlandProzent: Math.round(pct(plan.filter((x) => x.kultur.bioGruenland).reduce((s, x) => s + x.flaecheAren, 0)) * 10) / 10,
  };
}

/** Aktive Ackerfelder, für die im Jahr noch kein Hauptanbau eingetragen ist (die Planung ist dann unvollständig). */
function felderOhneAnbau(felder: Feld[], anbau: Anbau[], jahr: number, ausserFeldId?: string): Feld[] {
  const belegt = new Set(anbau.filter((a) => !a.geloescht && a.art === 'haupt' && a.jahr === jahr).map((a) => a.feldId));
  return felder.filter((f) => !f.geloescht && f.aktiv && f.typ === 'acker' && f.id !== ausserFeldId && !belegt.has(f.id));
}

/** Anteilsregel bei unvollständiger Planung: kein Verstoss, höchstens «vorläufig» (gelb). */
const vorlaeufig = (b: BegruendungAgro): BegruendungAgro => ({ ...b, wirkung: 'abzug', text: t('vorlaeufig', { text: b.text }) });

function anteileBegruenden(kz: Kennzahlen, kandidat: Kultur | undefined, nurBetroffene: boolean, unvollstaendig = false): { ausschluss: BegruendungAgro[]; abzug: BegruendungAgro[] } {
  const ausschluss: BegruendungAgro[] = [];
  const abzug: BegruendungAgro[] = [];
  for (const a of kz.anteile) {
    const h = HOECHSTANTEILE.find((x) => x.id === a.id)!;
    if (nurBetroffene && kandidat && !h.trifft(kandidat)) continue;
    const werte = { gruppe: t(a.name), prozent: Math.round(a.prozent), max: a.max, abzugAb: a.abzugAb ?? a.max };
    if (a.prozent > a.max) (unvollstaendig ? abzug : ausschluss).push(unvollstaendig ? vorlaeufig(bg(a.id, 'abzug', t('anteilUeberschritten', werte), h.quelle, h.unsicher)) : bg(a.id, 'ausschluss', t('anteilUeberschritten', werte), h.quelle, h.unsicher));
    else if (a.abzugAb !== undefined && a.prozent > a.abzugAb) abzug.push(unvollstaendig ? vorlaeufig(bg(a.id, 'abzug', t('anteilMaisHoch', werte), h.quelle, true)) : bg(a.id, 'abzug', t('anteilMaisHoch', werte), h.quelle, true));
  }
  return { ausschluss, abzug };
}

// ------------------------------------------------------------------ kulturVorschlaege

/** Punktzahl-Schwelle für «gut geeignet». */
const GUT_AB = 55;

/**
 * Bewertet für ein Feld alle möglichen Hauptkulturen des Zieljahrs.
 *
 * - `nicht_erlaubt`: harte Regel verletzt (Anbaupause ÖLN V1, Höchstanteil V2, Label-Regel, Kunstwiese > 6 Jahre).
 * - `gut` / `moeglich`: nach Punkten (Start 50; Abzug/Plus aus den fachlichen Regeln).
 * Sortiert: gut → möglich → nicht erlaubt, innerhalb nach Punkten.
 */
export function kulturVorschlaege(e: VorschlagEingabe): KulturVorschlag[] {
  const h = historieAufbauen(e.historie, e.feld.id);
  const letztes = Math.max(0, ...[...h.keys()]);
  const jahr = e.jahr ?? (letztes ? letztes + 1 : new Date().getFullYear());
  const hatBetriebsdaten = !!e.felder && !!e.anbauAlle;
  const kandidaten = (e.kulturen ? e.kulturen.map((c) => kulturHolen(c)) : ackerKulturen()).filter((k) => k.code !== 'unbekannt');
  const hang = e.feld.hangneigungProzent;

  // Ist die ÖLN-Fruchtfolge verbindlich? (> 3 ha offene Ackerfläche; ohne Betriebsdaten angenommen: ja)
  let oelnPflicht = true;
  if (hatBetriebsdaten) {
    const kz = kennzahlenBerechnen(planAufbauen(e.felder!, e.anbauAlle!, jahr));
    const eigenOffen = kz.offeneAckerflaecheAren;
    oelnPflicht = Math.max(eigenOffen, e.feld.flaecheAren) > OELN_SCHWELLE_ARE;
  }

  const res: KulturVorschlag[] = kandidaten.map((k) => {
    const p = folgePruefen(k, jahr, h, e.betrieb, { hangProzent: hang, bedarf: e.bedarf, oelnPflicht, maisForm: e.maisAnbauform });
    const ausschluesse = [...p.ausschluesse];
    const abzuege = [...p.abzuege];
    let delta = p.delta;
    // Variante 2: Höchstanteile und Anzahl Kulturen
    if (hatBetriebsdaten && e.betrieb.oelnVariante === 2 && oelnPflicht) {
      const plan = planAufbauen(e.felder!, e.anbauAlle!, jahr, { feldId: e.feld.id, kultur: k, maisForm: e.maisAnbauform });
      const kz = kennzahlenBerechnen(plan);
      const a = anteileBegruenden(kz, k, true, felderOhneAnbau(e.felder!, e.anbauAlle!, jahr, e.feld.id).length > 0);
      ausschluesse.push(...a.ausschluss);
      abzuege.push(...a.abzug);
      delta -= a.abzug.length * 8;
      const ohne = kennzahlenBerechnen(planAufbauen(e.felder!, e.anbauAlle!, jahr, { feldId: e.feld.id, kultur: kulturHolen('unbekannt') }));
      if (kz.anzahlKulturen > ohne.anzahlKulturen && kz.anzahlKulturen <= V2_MIN_KULTUREN) {
        p.plus.push(bg('v2.kulturenzahl', 'plus', t('kulturenZahlPlus', { n: kz.anzahlKulturen, min: V2_MIN_KULTUREN }), QUELLE.KIP_V2));
        delta += 6;
      }
    }
    const begruendungen: BegruendungAgro[] = [...ausschluesse, ...abzuege, ...p.plus, ...p.info];
    if (ausschluesse.length) return { kultur: k, eignung: 'nicht_erlaubt', punkte: 0, begruendungen };
    const punkte = Math.max(0, Math.min(100, 50 + delta));
    return { kultur: k, eignung: punkte >= GUT_AB ? 'gut' : 'moeglich', punkte, begruendungen };
  });
  const rang: Record<Eignung, number> = { gut: 0, moeglich: 1, nicht_erlaubt: 2 };
  // Bei gleichen Punkten: zuerst Kulturen, die der Betrieb schon anbaut (falls Daten da sind), dann gängigere Kulturen, dann Code.
  const angebaut = anbauHaeufigkeit(e.anbauAlle ?? e.historie, e.felder);
  return res.sort(
    (a, b) =>
      rang[a.eignung] - rang[b.eignung] ||
      b.punkte - a.punkte ||
      (angebaut.get(b.kultur.code) ?? 0) - (angebaut.get(a.kultur.code) ?? 0) ||
      gaengigkeit(a.kultur.code) - gaengigkeit(b.kultur.code) ||
      a.kultur.code.localeCompare(b.kultur.code),
  );
}

/**
 * Reihenfolge der in der Schweiz gängigen Ackerkulturen (häufig zuerst), nur für den Gleichstand der Punkte.
 * Fachliche Einschätzung nach Anbaufläche (UNSICHER, keine Primärquelle); nicht aufgeführte Kulturen folgen danach nach Code.
 */
export const GAENGIGE_KULTUREN = [
  'winterweizen', 'wintergerste', 'winterraps', 'koernermais', 'silomais', 'kunstwiese', 'zuckerrueben', 'kartoffeln', 'sommergerste', 'triticale',
  'dinkel', 'roggen', 'eiweisserbsen', 'sonnenblumen', 'futterweizen', 'sommerweizen', 'soja', 'hafer', 'ackerbohnen', 'futterrueben', 'hartweizen',
];
const gaengigkeit = (code: string): number => {
  const i = GAENGIGE_KULTUREN.indexOf(code);
  return i < 0 ? GAENGIGE_KULTUREN.length : i;
};

/** Wie oft hat der Betrieb eine Kultur (Hauptkultur) angebaut? Nur nicht gelöschte Anbau-Einträge; bei Betriebsfeldern nur aktive Felder. */
function anbauHaeufigkeit(anbau: Anbau[], felder?: Feld[]): Map<string, number> {
  const aktiv = felder ? new Set(felder.filter((f) => !f.geloescht && f.aktiv).map((f) => f.id)) : undefined;
  const m = new Map<string, number>();
  for (const a of anbau) {
    if (a.geloescht || a.art !== 'haupt' || (aktiv && !aktiv.has(a.feldId))) continue;
    m.set(a.kultur, (m.get(a.kultur) ?? 0) + 1);
  }
  return m;
}

// ------------------------------------------------------------------ oelnCheck

export interface OelnCheckEingabe {
  betrieb: FruchtfolgeBetrieb;
  felder: Feld[];
  /** Anbau aller Felder (Historie und Belegung des geprüften Jahres). */
  anbauAlle: Anbau[];
  /** Erntejahr, das geprüft wird (geplante oder tatsächliche Belegung). */
  jahr: number;
  bedarf?: Betriebsbeduerfnisse;
}

export interface OelnFeldErgebnis {
  feldId: string;
  name: string;
  kultur?: string;
  ampel: Ampel;
  begruendungen: BegruendungAgro[];
}

export interface OelnCheckErgebnis {
  jahr: number;
  /** Gesamtampel: rot = ÖLN/Label verletzt, gelb = Hinweise/Abzüge, grau = nicht prüfbar. */
  ampel: Ampel;
  variante: 1 | 2;
  /** Ist die ÖLN-Fruchtfolge verbindlich (> 3 ha offene Ackerfläche)? */
  oelnPflicht: boolean;
  kennzahlen: Kennzahlen;
  felder: OelnFeldErgebnis[];
  /** Befunde auf Betriebsebene (Anzahl Kulturen, Bio-Anteile, Schwelle). */
  betrieb: BegruendungAgro[];
}

function ampelAus(b: BegruendungAgro[]): Ampel {
  if (b.some((x) => x.wirkung === 'ausschluss')) return 'rot';
  if (b.some((x) => x.wirkung === 'abzug')) return 'gelb';
  return 'gruen';
}

/**
 * ÖLN-Prüfung (und Label-Regeln) über alle Ackerfelder des Betriebs für ein Jahr.
 * Variante 1: Anbaupausen je Feld. Variante 2: Mindestzahl Kulturen und Höchstanteile für den Betrieb.
 * Die Regeln gelten erst bei mehr als 3 ha offener Ackerfläche (KIP 2026 S. 8, 10); darunter erscheint nur ein Hinweis.
 */
export function oelnCheck(e: OelnCheckEingabe): OelnCheckErgebnis {
  const plan = planAufbauen(e.felder, e.anbauAlle, e.jahr);
  const kz = kennzahlenBerechnen(plan);
  // Unvollständig geplantes Jahr: Anteile und Kulturenzahl sind nur vorläufig (gelb höchstens), nie ein Verstoss.
  const ohneAnbau = felderOhneAnbau(e.felder, e.anbauAlle, e.jahr);
  const unvollstaendig = ohneAnbau.length > 0 && plan.length > 0;
  const unbelegteAren = unvollstaendig ? ohneAnbau.reduce((s, f) => s + f.flaecheAren, 0) : 0;
  const oelnPflicht = kz.offeneAckerflaecheAren + unbelegteAren > OELN_SCHWELLE_ARE;
  const betrieb: BegruendungAgro[] = [];
  const felderErg: OelnFeldErgebnis[] = [];

  if (!oelnPflicht) betrieb.push(bg('oeln.schwelle', 'info', t('unterSchwelle', { ha: (kz.offeneAckerflaecheAren / 100).toFixed(1) }), QUELLE.KIP_V1));
  if (unvollstaendig && (e.betrieb.oelnVariante === 2 || e.betrieb.label === 'bio-suisse')) {
    const anzahl = e.felder.filter((f) => !f.geloescht && f.aktiv && f.typ === 'acker').length;
    betrieb.push(bg('check.unvollstaendig', 'info', t('planUnvollstaendig', { n: ohneAnbau.length, m: anzahl, jahr: e.jahr }), QUELLE.KIP_V2));
  }

  const anteilFehler = e.betrieb.oelnVariante === 2 ? anteileBegruenden(kz, undefined, false, unvollstaendig) : { ausschluss: [], abzug: [] };
  const betroffeneGruppen = new Set(anteilFehler.ausschluss.concat(anteilFehler.abzug).map((b) => b.regel));

  for (const f of e.felder) {
    if (f.geloescht || !f.aktiv) continue;
    const eintraege = plan.filter((p) => p.feldId === f.id);
    if (!eintraege.length) {
      if (f.typ === 'acker') felderErg.push({ feldId: f.id, name: f.name, ampel: 'grau', begruendungen: [bg('check.kein_anbau', 'info', t('keinAnbau', { jahr: e.jahr }), QUELLE.KIP_V1)] });
      continue;
    }
    const h = historieAufbauen(e.anbauAlle, f.id);
    const histVorher: Historie = historieBis(h, e.jahr);
    const b: BegruendungAgro[] = [];
    for (const p of eintraege) {
      const r = folgePruefen(p.kultur, e.jahr, histVorher, e.betrieb, { hangProzent: f.hangneigungProzent, bedarf: e.bedarf, oelnPflicht, maisForm: p.maisForm });
      b.push(...r.ausschluesse, ...r.abzuege, ...r.info);
      if (e.betrieb.oelnVariante === 2 && oelnPflicht) {
        for (const a of anteilFehler.ausschluss.concat(anteilFehler.abzug)) {
          const hh = HOECHSTANTEILE.find((x) => x.id === a.regel)!;
          if (hh.trifft(p.kultur)) b.push(a);
        }
      }
    }
    felderErg.push({ feldId: f.id, name: f.name, kultur: eintraege[0].kultur.code, ampel: ampelAus(b), begruendungen: b });
  }
  void betroffeneGruppen;

  // Betriebsebene
  if (e.betrieb.oelnVariante === 2 && oelnPflicht) {
    if (kz.anzahlKulturen < V2_MIN_KULTUREN) {
      const b = bg('v2.kulturenzahl', 'ausschluss', t('kulturenZuWenig', { n: kz.anzahlKulturen, min: V2_MIN_KULTUREN }), QUELLE.KIP_V2);
      betrieb.push(unvollstaendig ? vorlaeufig({ ...b, wirkung: 'abzug' }) : b);
    }
    for (const b of [...anteilFehler.ausschluss, ...anteilFehler.abzug]) betrieb.push(b);
  }
  if (e.betrieb.label === 'bio-suisse' && kz.offeneAckerflaecheAren > 100) {
    const anteilsBefund = (b: BegruendungAgro) => (unvollstaendig && b.wirkung === 'ausschluss' ? vorlaeufig(b) : b);
    if (kz.bioBodenschuetzendProzent < 20) betrieb.push(anteilsBefund(bg('bio.20prozent', 'ausschluss', t('bio20', { prozent: Math.round(kz.bioBodenschuetzendProzent) }), QUELLE.BIO_RL)));
    if (kz.bioGruenlandProzent < 10) betrieb.push(anteilsBefund(bg('bio.gruenland', 'ausschluss', t('bioGruenlandZuWenig', { prozent: Math.round(kz.bioGruenlandProzent) }), QUELLE.BIO_FIBL)));
    else if (kz.bioGruenlandProzent < 20) betrieb.push(bg('bio.gruenland', 'abzug', t('bioGruenlandViehschwach', { prozent: Math.round(kz.bioGruenlandProzent) }), QUELLE.BIO_FIBL));
  }
  if (e.betrieb.label === 'bio-suisse') betrieb.push(bg('bio.bodenbedeckung', 'info', t('bioBodenbedeckung'), QUELLE.BIO_FIBL));
  if (e.betrieb.label !== 'oeln') betrieb.push(bg('label.oeln_basis', 'info', t('oelnBasis'), QUELLE.KIP_V1, true));

  const alle = [...betrieb, ...felderErg.flatMap((f) => f.begruendungen)];
  const gesamt: Ampel = plan.length === 0 ? 'grau' : ampelAus(alle);
  return { jahr: e.jahr, ampel: gesamt, variante: e.betrieb.oelnVariante, oelnPflicht, kennzahlen: kz, felder: felderErg, betrieb };
}

export type { Hoehenzone };
