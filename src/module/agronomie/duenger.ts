// Düngerkatalog: Hofdünger (GRUD 2017 Modul 4, Tab. 6 und 7) und gängige Handelsdünger (Nährstoffformel).
//
// Einheiten
//  * Hofdünger flüssig: kg pro m³ unverdünnter Gülle; fest: kg pro t Frischsubstanz (Mist).
//  * Handelsdünger: Gehalt in % des Produkts (Gewicht).
//  * P2O5 und K2O als Oxid, Mg als Element (wie GRUD Tab. 6 und Tab. 9). N: Gesamt-N und verfügbarer N im Anwendungsjahr.
import type { DuengungDetails, Mehrsprachig, QuellenVerweis } from '../../kern/typen';
import { MAX_GUELLE_GABE_M3, MAX_MIST_GABE_T } from './grenzen';
import { QUELLE } from './quellen';

export type DuengerArt = 'hofduenger_fluessig' | 'hofduenger_fest' | 'mineral_n' | 'mineral_pk' | 'mineral_mehrnaehrstoff' | 'organisch_handel' | 'kalk' | 'andere';
export type Naehrstoff = 'n' | 'nVerfuegbar' | 'p2o5' | 'k2o' | 'mg';
export type Nutzung = 'acker' | 'futterbau';

export interface Duenger {
  code: string;
  name: Mehrsprachig;
  art: DuengerArt;
  /** Einheit, in der erfasst wird. */
  einheit: DuengungDetails['einheit'];
  /**
   * Gehalte pro Einheit (siehe `gehaltBezug`). `nVerfuegbar` = verfügbarer N im Anwendungsjahr im Ackerbau
   * (konservativ); für den Futterbau siehe `nAusnutzung`.
   */
  gehalte: Partial<Record<Naehrstoff, number>>;
  gehaltBezug: 'pro_m3' | 'pro_t' | 'prozent';
  /** Anteil des Gesamt-N, der im Anwendungsjahr verfügbar ist (0–1), GRUD Modul 4 Tab. 7. */
  nAusnutzung?: Partial<Record<Nutzung, number>>;
  /** Höchstmenge pro Gabe in m³/ha bzw. t/ha (GRUD Modul 4 S. 4/12; Werte und Begründung in `grenzen.ts`). */
  maxGabe?: Partial<Record<Nutzung, number>>;
  /** Bio-zugelassen (FiBL Betriebsmittelliste / Bio Suisse). */
  bio?: boolean;
  bioHinweis?: string;
  /** Kurzquelle als Text (Abwärtskompatibilität). */
  quelle?: string;
  quelleRef?: QuellenVerweis;
  /** Wert nicht sicher belegt (siehe `kommentar`). */
  unsicher?: boolean;
  kommentar?: string;
}

const T6 = QUELLE.GRUD4_T6;
const BIO_ZUKAUF = 'Zukauf von Nicht-Bio-Betrieben begrenzt: höchstens 50 % des Nährstoffbedarfs (FiBL 1132 Kurzfassung 2026, S. 4).';

/** Hofdünger aus GRUD Tab. 6/7: Ntot, P2O5, K2O, Mg; Ausnutzung Acker/Futterbau. */
function hof(
  code: string,
  name: Mehrsprachig,
  art: 'hofduenger_fluessig' | 'hofduenger_fest',
  ntot: number,
  p2o5: number,
  k2o: number,
  mg: number,
  acker: number,
  futterbau: number | undefined,
  extra: Partial<Duenger> = {},
): Duenger {
  const fluessig = art === 'hofduenger_fluessig';
  return {
    code,
    name,
    art,
    einheit: fluessig ? 'm3_ha' : 't_ha',
    gehalte: { n: ntot, nVerfuegbar: Math.round(ntot * acker * 100) / 100, p2o5, k2o, mg },
    gehaltBezug: fluessig ? 'pro_m3' : 'pro_t',
    nAusnutzung: { acker, ...(futterbau !== undefined ? { futterbau } : {}) },
    maxGabe: fluessig ? { ...MAX_GUELLE_GABE_M3 } : { acker: MAX_MIST_GABE_T, futterbau: MAX_MIST_GABE_T },
    bio: true,
    quelle: T6.kurz,
    quelleRef: T6,
    ...extra,
  };
}

export const DUENGER: Duenger[] = [
  // ------------------------------------------------------------ Hofdünger Rindvieh
  hof('rindvieh_vollguelle', { de: 'Rindvieh-Vollgülle', fr: 'Lisier complet bovin', it: 'Liquame completo bovino' }, 'hofduenger_fluessig', 3.9, 1.7, 7.5, 0.61, 0.45, 0.55),
  hof('rindvieh_guelle_kotarm', { de: 'Rindvieh-Gülle kotarm (Mistgülle/Jauche)', fr: 'Lisier bovin pauvre en matières fécales', it: 'Liquame bovino povero di feci' }, 'hofduenger_fluessig', 4.5, 1.1, 11, 0.58, 0.6, 0.7),
  hof('rindvieh_mist', { de: 'Rindviehmist (Stapelmist)', fr: 'Fumier bovin (fumier empilé)', it: 'Letame bovino (letame accatastato)' }, 'hofduenger_fest', 4.5, 3.0, 6.1, 0.93, 0.15, 0.2),
  hof('rindvieh_laufstallmist', { de: 'Rindvieh-Laufstallmist', fr: 'Fumier bovin de stabulation libre', it: 'Letame bovino da stabulazione libera' }, 'hofduenger_fest', 4.9, 2.2, 10, 0.82, 0.2, 0.25),
  hof('rindviehmast_vollguelle', { de: 'Rindviehmast-Vollgülle', fr: 'Lisier complet bovins à l’engrais', it: 'Liquame completo bovini da ingrasso' }, 'hofduenger_fluessig', 4.0, 1.3, 4.5, 0.37, 0.45, 0.55),
  hof('rindviehmast_laufstallmist', { de: 'Rindviehmast-Laufstallmist', fr: 'Fumier bovins à l’engrais', it: 'Letame bovini da ingrasso' }, 'hofduenger_fest', 4.1, 1.3, 5.3, 0.42, 0.2, 0.25),
  hof('kaelbermist', { de: 'Kälbermist', fr: 'Fumier de veaux', it: 'Letame di vitelli' }, 'hofduenger_fest', 5.0, 2.5, 5.7, 0.89, 0.2, 0.25, { unsicher: true, kommentar: 'GRUD Tab. 7 nennt keine N-Verfügbarkeit für Kälbermist; Wert von Laufstallmist übernommen.' }),
  // ------------------------------------------------------------ übrige Tierarten
  hof('pferdemist', { de: 'Pferdemist', fr: 'Fumier de cheval', it: 'Letame di cavallo' }, 'hofduenger_fest', 4.4, 2.5, 9.8, 0.6, 0.1, 0.15, { unsicher: true, kommentar: 'GRUD Tab. 6 führt zwei Pferdemist-Zeilen (frisch / Ntot 6,8); in der Datenextraktion nicht eindeutig. Zeile «frisch» verwendet.' }),
  hof('schaf_ziegenmist', { de: 'Schaf-/Ziegenmist', fr: 'Fumier d’ovins/caprins', it: 'Letame di ovini/caprini' }, 'hofduenger_fest', 8.2, 3.7, 17, 1.3, 0.3, 0.4),
  hof('schweineguelle_mast', { de: 'Schweinegülle (Mast)', fr: 'Lisier de porcs à l’engrais', it: 'Liquame di suini da ingrasso' }, 'hofduenger_fluessig', 6.5, 3.2, 3.6, 0.88, 0.5, 0.6, { bioHinweis: BIO_ZUKAUF }),
  hof('schweineguelle_zucht', { de: 'Schweinegülle (Zucht)', fr: 'Lisier de porcs d’élevage', it: 'Liquame di suini da allevamento' }, 'hofduenger_fluessig', 4.7, 2.7, 3.0, 0.56, 0.5, 0.6, { bioHinweis: BIO_ZUKAUF }),
  hof('schweinemist', { de: 'Schweinemist', fr: 'Fumier de porc', it: 'Letame di suino' }, 'hofduenger_fest', 8.8, 6.6, 7.3, 1.5, 0.35, undefined, { bioHinweis: BIO_ZUKAUF, kommentar: 'Im Naturfutterbau nicht empfohlen (GRUD Tab. 7 Fussnote 4).' }),
  hof('hennenkot_kotband', { de: 'Hennenkot (Kotband)', fr: 'Fientes de poules (tapis)', it: 'Pollina (nastro)' }, 'hofduenger_fest', 21, 17, 11, 2.4, 0.4, undefined, { bioHinweis: BIO_ZUKAUF, kommentar: 'Im Naturfutterbau nicht empfohlen.' }),
  hof('hennenmist_bodenhaltung', { de: 'Hennen-/Junghennenmist (Bodenhaltung)', fr: 'Fumier de poules (sol)', it: 'Letame di galline (a terra)' }, 'hofduenger_fest', 26, 30, 20, 4.3, 0.35, undefined, { bioHinweis: BIO_ZUKAUF, kommentar: 'Im Naturfutterbau nicht empfohlen.' }),
  hof('pouletmist', { de: 'Pouletmist', fr: 'Fumier de poulets', it: 'Letame di polli' }, 'hofduenger_fest', 32, 17, 28, 5.5, 0.35, undefined, { bioHinweis: BIO_ZUKAUF, kommentar: 'Im Naturfutterbau nicht empfohlen.' }),
  hof('trutenmist', { de: 'Trutenmist', fr: 'Fumier de dindes', it: 'Letame di tacchini' }, 'hofduenger_fest', 28, 23, 13, 6.0, 0.35, undefined, { bioHinweis: BIO_ZUKAUF, kommentar: 'Im Naturfutterbau nicht empfohlen.' }),
  // ------------------------------------------------------------ Recyclingdünger (keine Richtwerte hinterlegt)
  { code: 'kompost', name: { de: 'Kompost', fr: 'Compost', it: 'Compost' }, art: 'organisch_handel', einheit: 't_ha', gehalte: {}, gehaltBezug: 'pro_t', nAusnutzung: { acker: 0.1, futterbau: 0.1 }, bio: true, unsicher: true, quelleRef: QUELLE.SUISSEBILANZ, kommentar: 'Gehalte schwanken stark (GRUD Tab. 8, Spaltenzuordnung nicht eindeutig lesbar): Analysewerte des Lieferanten verwenden. N-Verfügbarkeit 10 % von Nges (Suisse-Bilanz 1.20). Höchstens 25 t TS/ha in 3 Jahren.' },
  { code: 'gaerguelle', name: { de: 'Gärgülle', fr: 'Lisier de méthanisation', it: 'Liquame digerito' }, art: 'hofduenger_fluessig', einheit: 'm3_ha', gehalte: {}, gehaltBezug: 'pro_m3', bio: true, unsicher: true, quelleRef: QUELLE.SUISSEBILANZ, kommentar: 'Gehalte nur aus Analyse/HODUFLU; Ausnutzungsgrad ca. 65 % von Nges (Suisse-Bilanz 1.20, Kap. 3.9). Bio: nur aus Bio-zugelassenen Anlagen, Zukaufgrenzen beachten.' },
  // ------------------------------------------------------------ Handelsdünger Stickstoff
  { code: 'ammonsalpeter', name: { de: 'Ammonsalpeter 27 %', fr: 'Nitrate d’ammonium 27 %', it: 'Nitrato ammonico 27 %' }, art: 'mineral_n', einheit: 'kg_ha', gehalte: { n: 27, nVerfuegbar: 27 }, gehaltBezug: 'prozent', bio: false, unsicher: true, quelle: 'Produktformel', kommentar: 'Nominalgehalt (27 %); Etikett des gekauften Produkts massgebend (je nach Hersteller 26–27,5 %).' },
  { code: 'ammonsulfatsalpeter', name: { de: 'Ammonsulfatsalpeter 26 (13 S)', fr: 'Nitrosulfate d’ammonium 26', it: 'Nitrosolfato ammonico 26' }, art: 'mineral_n', einheit: 'kg_ha', gehalte: { n: 26, nVerfuegbar: 26 }, gehaltBezug: 'prozent', bio: false, quelle: QUELLE.GRUD4_T13.kurz, quelleRef: QUELLE.GRUD4_T13, kommentar: 'Enthält ca. 13 % S (GRUD Modul 4 Tab. 13).' },
  { code: 'ammonsulfat', name: { de: 'Ammonsulfat 21 (24 S)', fr: 'Sulfate d’ammonium 21', it: 'Solfato ammonico 21' }, art: 'mineral_n', einheit: 'kg_ha', gehalte: { n: 21, nVerfuegbar: 21 }, gehaltBezug: 'prozent', bio: false, quelle: QUELLE.GRUD4_T13.kurz, quelleRef: QUELLE.GRUD4_T13, kommentar: 'Enthält ca. 24 % S (GRUD Modul 4 Tab. 13).' },
  { code: 'harnstoff', name: { de: 'Harnstoff 46 %', fr: 'Urée 46 %', it: 'Urea 46 %' }, art: 'mineral_n', einheit: 'kg_ha', gehalte: { n: 46, nVerfuegbar: 46 }, gehaltBezug: 'prozent', bio: false, unsicher: true, quelle: 'Produktformel', kommentar: 'Nominalgehalt. Wirkt verzögert; Verflüchtigungsrisiko auf neutralen/alkalischen Böden (GRUD Modul 4 Tab. 9).' },
  // ------------------------------------------------------------ Handelsdünger P, K, Mg
  { code: 'superphosphat', name: { de: 'Superphosphat 18 %', fr: 'Superphosphate 18 %', it: 'Perfosfato 18 %' }, art: 'mineral_pk', einheit: 'kg_ha', gehalte: { p2o5: 18 }, gehaltBezug: 'prozent', bio: false, quelle: QUELLE.GRUD4_T13.kurz, quelleRef: QUELLE.GRUD4_T13, kommentar: 'Enthält ca. 12 % S. Bio: nur Rohphosphat/weicherdiges Phosphat zugelassen (Betriebsmittelliste).' },
  { code: 'tripelsuperphosphat', name: { de: 'Triple-Superphosphat 46 %', fr: 'Superphosphate triple 46 %', it: 'Perfosfato triplo 46 %' }, art: 'mineral_pk', einheit: 'kg_ha', gehalte: { p2o5: 46 }, gehaltBezug: 'prozent', bio: false, unsicher: true, quelle: 'Produktformel', kommentar: 'Nominalgehalt.' },
  { code: 'kaliumchlorid', name: { de: 'Kalisalz (Kaliumchlorid) 60 %', fr: 'Chlorure de potassium 60 %', it: 'Cloruro di potassio 60 %' }, art: 'mineral_pk', einheit: 'kg_ha', gehalte: { k2o: 60 }, gehaltBezug: 'prozent', bio: false, unsicher: true, quelle: 'Produktformel', kommentar: 'Enthält 40–50 % Chlor, bei chlorempfindlichen Kulturen (z. B. Kartoffeln) einschränken; Einzelgabe höchstens 300 kg K2O/ha (GRUD Modul 4 Tab. 11). Bio verboten (Bio Suisse Teil V 4.2.4).' },
  { code: 'kaliumsulfat', name: { de: 'Kaliumsulfat 50 %', fr: 'Sulfate de potassium 50 %', it: 'Solfato di potassio 50 %' }, art: 'mineral_pk', einheit: 'kg_ha', gehalte: { k2o: 50 }, gehaltBezug: 'prozent', bio: true, bioHinweis: 'Nachweis des Bedarfs bei mehr als 150 kg mineralischem K/ha und Jahr (Bio Suisse Teil V 4.2.4).', unsicher: true, quelle: QUELLE.GRUD4_T13.kurz, quelleRef: QUELLE.GRUD4_T13, kommentar: 'Gehalt aus GRUD (50 % K2O, 18 % S). Bio-Zulassung nicht in der FiBL-Betriebsmittelliste geprüft.' },
  { code: 'patentkali', name: { de: 'Patentkali (30 K2O, 6 Mg, 17 S)', fr: 'Patentkali', it: 'Patentkali' }, art: 'mineral_pk', einheit: 'kg_ha', gehalte: { k2o: 30, mg: 6 }, gehaltBezug: 'prozent', bio: true, bioHinweis: 'Nachweis des Bedarfs bei mehr als 150 kg mineralischem K/ha und Jahr.', unsicher: true, quelle: QUELLE.GRUD4_T13.kurz, quelleRef: QUELLE.GRUD4_T13, kommentar: 'Gehalt aus GRUD. Bio-Zulassung nicht in der FiBL-Betriebsmittelliste geprüft.' },
  { code: 'kieserit', name: { de: 'Kieserit (15 Mg, 20 S)', fr: 'Kiesérite', it: 'Kieserite' }, art: 'mineral_pk', einheit: 'kg_ha', gehalte: { mg: 15 }, gehaltBezug: 'prozent', bio: true, unsicher: true, quelle: QUELLE.GRUD4_T13.kurz, quelleRef: QUELLE.GRUD4_T13, kommentar: 'Gehalt aus GRUD (Mg als Element). Bio-Zulassung nicht in der FiBL-Betriebsmittelliste geprüft.' },
  { code: 'npk_15_15_15', name: { de: 'NPK 15-15-15', fr: 'NPK 15-15-15', it: 'NPK 15-15-15' }, art: 'mineral_mehrnaehrstoff', einheit: 'kg_ha', gehalte: { n: 15, nVerfuegbar: 15, p2o5: 15, k2o: 15 }, gehaltBezug: 'prozent', bio: false, unsicher: true, quelle: 'Nährstoffformel', kommentar: 'Formelgehalt N-P2O5-K2O; Etikett des Produkts massgebend.' },
];

const NACH_CODE = new Map(DUENGER.map((d) => [d.code, d]));
export function duengerHolen(code: string): Duenger | undefined {
  return NACH_CODE.get(code);
}

const NAEHRSTOFFE: Naehrstoff[] = ['n', 'nVerfuegbar', 'p2o5', 'k2o', 'mg'];
const r1 = (x: number) => Math.round(x * 10) / 10;

/** Anteil des Gesamt-N, der im Anwendungsjahr verfügbar ist (0–1), nach Nutzung. */
export function nAusnutzung(d: Duenger, nutzung: Nutzung = 'acker'): number | undefined {
  return d.nAusnutzung?.[nutzung] ?? d.nAusnutzung?.acker;
}

/**
 * Nährstoffe in kg/ha aus Gehalten (`gehalte`, Bezug wie bei `Duenger`) und Menge pro ha.
 * Flüssige Hofdünger: `verduennung` = Teile Wasser auf 1 Teil Gülle (1:1 → 1; 1:1,5 → 1,5); `mengeProHa` ist die
 * ausgebrachte Menge der verdünnten Gülle in m³/ha (GRUD Modul 4 Tab. 6 Fussnote 1: Gehalt / (1 + Verdünnung)).
 */
export function naehrstoffeAusGehalten(gehalte: Partial<Record<Naehrstoff, number>>, bezug: Duenger['gehaltBezug'], mengeProHa: number, verduennung = 0): Partial<Record<Naehrstoff, number>> {
  const faktor = bezug === 'prozent' ? mengeProHa / 100 : mengeProHa / (1 + verduennung);
  const r: Partial<Record<Naehrstoff, number>> = {};
  for (const k of NAEHRSTOFFE) {
    const v = gehalte[k];
    if (v !== undefined) r[k] = r1(v * faktor);
  }
  return r;
}

/**
 * Nährstoffe in kg/ha aus Produkt und Menge pro ha (m³/ha, t/ha oder kg/ha je nach `einheit` des Produkts).
 * `nutzung` bestimmt den im Anwendungsjahr verfügbaren Stickstoff (`nVerfuegbar`); ohne Angabe Ackerbau (vorsichtiger Wert).
 * Beispiel: 30 m³ Rindvieh-Vollgülle 1:1 verdünnt → `naehrstoffeBerechnen('rindvieh_vollguelle', 30, 1)`.
 */
export function naehrstoffeBerechnen(code: string, mengeProHa: number, verduennung = 0, nutzung: Nutzung = 'acker'): Partial<Record<Naehrstoff, number>> {
  const d = duengerHolen(code);
  if (!d) return {};
  const g = { ...d.gehalte };
  const a = nAusnutzung(d, nutzung);
  if (a !== undefined && g.n !== undefined) g.nVerfuegbar = g.n * a;
  return naehrstoffeAusGehalten(g, d.gehaltBezug, mengeProHa, verduennung);
}

/** Alle Dünger, die im Bio-Landbau eingesetzt werden dürfen. */
export function bioDuenger(): Duenger[] {
  return DUENGER.filter((d) => d.bio);
}
