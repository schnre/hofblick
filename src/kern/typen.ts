// Gemeinsames Datenmodell von Hofblick. Gilt für alle Module.
// Änderungen nur durch den Architekten (siehe docs/PLAN.md, Abschnitt 5).
//
// Grundsätze
// * Jeder gespeicherte Datensatz erweitert `Datensatz` (UUID, Betrieb, Zeitstempel, Grabstein).
// * Datum ohne Uhrzeit als ISO-Text 'YYYY-MM-DD' (Typ `Datum`), Zeitpunkte als ms seit 1970.
// * Flächen in Aren (a), Erträge in dt/ha, Nährstoffe in kg/ha (N, P2O5, K2O, Mg).
// * Geometrien als GeoJSON in WGS84 (Längengrad, Breitengrad).

export type Datum = string; // 'YYYY-MM-DD'
export type Sprache = 'de' | 'fr' | 'it';
export type Mehrsprachig = { de: string; fr?: string; it?: string };

export interface Datensatz {
  id: string;
  betriebId: string;
  erstellt: number;
  geaendert: number;
  /** Grabstein statt Löschen (für spätere Synchronisierung). */
  geloescht?: boolean;
}

// ------------------------------------------------------------------ Betrieb

export type Label = 'oeln' | 'ip-suisse' | 'bio-suisse';
export type Hoehenzone = 'tal' | 'huegel' | 'berg1' | 'berg2' | 'berg3' | 'berg4';

export interface Betrieb extends Datensatz {
  name: string;
  adresse: string;
  plz: string;
  ort: string;
  gemeinde: string;
  kanton: string; // 'TG'
  /** Hofstandort WGS84 [lon, lat]. */
  standort?: [number, number];
  burNr?: string;
  tvdNr?: string; // TVD-Betriebsnummer
  label: Label;
  /** ÖLN-Fruchtfolge: 1 = Anbaupausen, 2 = Anzahl Kulturen und Flächenanteile. */
  oelnVariante: 1 | 2;
  hoehenzone: Hoehenzone;
}

// ------------------------------------------------------------------ Felder

export type GeoPolygon =
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] };

export type FeldHerkunft = 'blw' | 'gezeichnet' | 'import';

export interface Feld extends Datensatz {
  name: string;
  geometrie?: GeoPolygon;
  flaecheAren: number;
  herkunft: FeldHerkunft;
  /** Kennung aus der BLW-Ebene (nutzungsidentifikator oder t_id) und Bezugsjahr. */
  blw?: { id: string; bezugsjahr?: number; lnfCode?: number; nutzung?: string };
  bodenart?: 'sand' | 'lehmiger_sand' | 'sandiger_lehm' | 'lehm' | 'toniger_lehm' | 'ton' | 'humus' | 'unbekannt';
  gruendigkeit?: 'flach' | 'mittel' | 'tief';
  hangneigungProzent?: number;
  /** Höhe über Meer (m). Fehlt sie, schätzt die Agronomie sie aus der Höhenzone. */
  hoeheM?: number;
  /** Grünland (Dauerwiese, Weide, Kunstwiese): Nutzungsintensität nach GRUD Modul 9. Fehlt sie, gilt 'intensiv'. */
  nutzungsintensitaet?: 'intensiv' | 'mittel_intensiv' | 'wenig_intensiv' | 'extensiv';
  /** Grünland: Anzahl Nutzungen (Schnitte bzw. Weidegänge) pro Jahr. */
  nutzungenProJahr?: number;
  /** Grünland: überwiegend Schnitt, Weide oder Mähweide. */
  nutzungsart?: 'schnitt' | 'weide' | 'maehweide';
  /** Ackerfläche, Dauergrünland oder Spezialkultur – steuert Fruchtfolge-Logik. */
  typ: 'acker' | 'dauergruen' | 'spezial' | 'bff' | 'andere';
  aktiv: boolean;
  notiz?: string;
}

export type AnbauArt = 'haupt' | 'zwischenfutter' | 'gruenduengung';

export interface Anbau extends Datensatz {
  feldId: string;
  /** Erntejahr (bei Winterkulturen das Jahr der Ernte). */
  jahr: number;
  /** Interner Kulturcode aus dem Kulturkatalog (src/module/agronomie/kulturen.ts). */
  kultur: string;
  art: AnbauArt;
  sorte?: string;
  saat?: Datum;
  ernte?: Datum;
  ertragDtHa?: number;
  zielertragDtHa?: number;
  /** z. B. 'ip-suisse-extenso', 'bio' – frei, vom Agronomie-Modul definiert. */
  programm?: string;
  /** Nur Mais: Anbauform (beeinflusst Anbaupausen und Höchstanteile nach KIP). */
  maisAnbauform?: 'maiswiese' | 'untersaat' | 'mulch_direktsaat' | 'uebrige';
  /** Getreide/Raps: Stroh eingearbeitet oder abgeführt (GRUD Modul 8, Tab. 13). */
  stroh?: 'eingearbeitet' | 'abgefuehrt';
  notiz?: string;
}

export type MassnahmeTyp =
  | 'bodenbearbeitung'
  | 'saat'
  | 'duengung'
  | 'pflanzenschutz'
  | 'pflege'
  | 'ernte'
  | 'schnitt'
  | 'beweidung'
  | 'bodenprobe'
  | 'notiz';

export interface DuengungDetails {
  typ: 'duengung';
  /** Code aus dem Düngerkatalog (Agronomie) oder 'eigen'. */
  produkt: string;
  produktName?: string;
  menge: number;
  einheit: 'm3_ha' | 't_ha' | 'kg_ha' | 'l_ha';
  /** Verdünnung flüssiger Hofdünger: Teile Wasser pro Teil Gülle (0 = unverdünnt, 1 = 1:1). Menge = verdünnte Menge. */
  verduennung?: number;
  /** Ausgebrachte Nährstoffe in kg/ha (verfügbar bzw. gesamt nach GRUD). */
  naehrstoffe?: Partial<Record<'n' | 'nVerfuegbar' | 'p2o5' | 'k2o' | 'mg', number>>;
  lagerId?: string;
}

export interface PflanzenschutzDetails {
  typ: 'pflanzenschutz';
  mittel: string;
  wNummer?: string;
  menge: number;
  einheit: 'l_ha' | 'kg_ha' | 'g_ha' | 'ml_ha';
  indikation?: string;
  wartefristTage?: number;
}

export interface SaatDetails {
  typ: 'saat';
  kultur: string;
  sorte?: string;
  saatmenge?: number;
  saatmengeEinheit?: 'kg_ha' | 'koerner_m2' | 'einheiten_ha';
}

/** Gilt für Massnahme.typ 'ernte' UND 'schnitt' (Schnitt = Futterbau-Ernte, mit `schnitt` und `konservierung`). */
export interface ErnteDetails {
  typ: 'ernte';
  mengeDt?: number;
  ertragDtHa?: number;
  feuchteProzent?: number;
  /** Bei Futterbau: Schnittnummer, Konservierung. */
  schnitt?: number;
  konservierung?: 'heu' | 'emd' | 'silage' | 'eingrasen' | 'andere';
}

export interface AllgemeineDetails {
  typ: 'bodenbearbeitung' | 'pflege' | 'schnitt' | 'beweidung' | 'bodenprobe' | 'notiz';
  /** z. B. 'pflug', 'grubber', 'striegel' – frei. */
  geraet?: string;
  tiefeCm?: number;
  tiere?: number;
  dauerTage?: number;
}

export type MassnahmeDetails = DuengungDetails | PflanzenschutzDetails | SaatDetails | ErnteDetails | AllgemeineDetails;

export interface Massnahme extends Datensatz {
  feldId: string;
  anbauId?: string;
  datum: Datum;
  typ: MassnahmeTyp;
  details: MassnahmeDetails;
  person?: string;
  notiz?: string;
  /** Gemeinsame Kennung, wenn dieselbe Arbeit auf mehreren Feldern erfasst wurde. */
  gruppeId?: string;
}

export type Versorgungsklasse = 'A' | 'B' | 'C' | 'D' | 'E'; // arm … angereichert (GRUD)

export interface Bodenprobe extends Datensatz {
  feldId: string;
  datum: Datum;
  labor?: string;
  methode?: 'H2O10' | 'AAE10' | 'CO2' | 'andere';
  ph?: number;
  humusProzent?: number;
  tonProzent?: number;
  p?: number;
  k?: number;
  mg?: number;
  klasseP?: Versorgungsklasse;
  klasseK?: Versorgungsklasse;
  klasseMg?: Versorgungsklasse;
}

// ------------------------------------------------------------------ Stall

export type Geschlecht = 'w' | 'm' | 'mk'; // weiblich, männlich, männlich kastriert
export type TierGruppe = 'laktierend' | 'galt' | 'rind' | 'kalb' | 'stier' | 'mast' | 'andere';

export interface Tier extends Datensatz {
  /** TVD-Nummer / Ohrmarke, z. B. 'CH 120.1234.5678.9'. Eindeutig pro Betrieb. */
  ohrmarke: string;
  name?: string;
  geschlecht: Geschlecht;
  rasse?: string; // z. B. 'BS', 'OB', 'HO', 'SI', 'RH'
  geburt?: Datum;
  mutterOhrmarke?: string;
  vater?: string; // Stiername oder Herdebuchnummer
  herdebuchNr?: string;
  /** Nummer im Stall bzw. Melkstand (viele Melkstände kennen die Kühe nur so). */
  stallnummer?: string;
  gruppe: TierGruppe;
  status: 'aktiv' | 'abgang';
  zugang?: { datum: Datum; grund: 'geburt' | 'kauf' | 'rueckkehr' | 'andere'; von?: string };
  abgang?: { datum: Datum; grund: 'verkauf' | 'schlachtung' | 'tod' | 'alp' | 'andere'; an?: string };
  laktation?: number; // aktuelle Laktationsnummer
  notiz?: string;
}

export type TierereignisTyp =
  | 'brunst'
  | 'besamung'
  | 'traechtigkeit'
  | 'abkalbung'
  | 'trockenstellen'
  | 'behandlung'
  | 'klauenpflege'
  | 'gewicht'
  | 'weidegang'
  | 'umstallen'
  | 'zugang'
  | 'abgang'
  | 'notiz';

export interface Behandlung {
  diagnose: string;
  medikament: string;
  menge?: string;
  anwendung?: 'oral' | 'injektion' | 'intramammaer' | 'aeusserlich' | 'andere';
  tierarzt?: string;
  /** Bezugsquelle des Tierarzneimittels (Behandlungsjournal). */
  herkunft?: string;
  /** Letzte Gabe bei mehrtägiger Behandlung (Beginn = Datum des Ereignisses). */
  behandlungEnde?: Datum;
  /** Wartefrist bis und mit diesem Datum. */
  wartefristMilchBis?: Datum;
  wartefristFleischBis?: Datum;
  wartefristOrganeBis?: Datum;
}

export interface Tierereignis extends Datensatz {
  tierId: string;
  datum: Datum;
  typ: TierereignisTyp;
  besamung?: { stier: string; besamer?: string; art?: 'ki' | 'natursprung' | 'et' };
  traechtigkeit?: { ergebnis: 'positiv' | 'negativ' | 'unklar'; methode?: string };
  abkalbung?: { kalbOhrmarke?: string; kalbGeschlecht?: Geschlecht; verlauf?: 'leicht' | 'mittel' | 'schwer' | 'kaiserschnitt'; totgeburt?: boolean };
  behandlung?: Behandlung;
  gewichtKg?: number;
  umstallen?: { von: TierGruppe; nach: TierGruppe };
  notiz?: string;
  gruppeId?: string;
}

export interface Milchmessung extends Datensatz {
  tierId: string;
  datum: Datum;
  mengeKg: number;
  fettProzent?: number;
  eiweissProzent?: number;
  zellzahl?: number; // in 1000/ml
  quelle: 'melkstand' | 'milchkontrolle' | 'hand' | 'import';
}

export interface Lager extends Datensatz {
  name: string;
  art: 'guelle' | 'mist' | 'futter' | 'duenger';
  volumen?: number; // m³ oder t
  bestand?: number;
  /** Gehalte pro m³ bzw. t (kg). */
  gehalte?: Partial<Record<'n' | 'nVerfuegbar' | 'p2o5' | 'k2o' | 'mg', number>>;
}

// ------------------------------------------------------------------ Einstellungen (pro Gerät)

export interface GeraetEinstellungen {
  sprache: Sprache;
  thema: 'auto' | 'hell' | 'dunkel';
  kontrast: 'normal' | 'hoch';
  aktiverBetriebId?: string;
  karte3d: boolean;
  /** Zuletzt verwendete Eingaben, damit Formulare vorausgefüllt sind. */
  zuletzt: Record<string, unknown>;
  /** Zeitpunkt der letzten exportierten Sicherung (ms). */
  letzteSicherung?: number;
}

// ------------------------------------------------------------------ Sammlungen

export interface SammlungTypen {
  betriebe: Betrieb;
  felder: Feld;
  anbau: Anbau;
  massnahmen: Massnahme;
  bodenproben: Bodenprobe;
  tiere: Tier;
  tierereignisse: Tierereignis;
  milch: Milchmessung;
  lager: Lager;
}
export type SammlungName = keyof SammlungTypen;
export const SAMMLUNGEN: SammlungName[] = [
  'betriebe', 'felder', 'anbau', 'massnahmen', 'bodenproben', 'tiere', 'tierereignisse', 'milch', 'lager',
];

/** Neuer Datensatz ohne die automatisch gesetzten Felder. */
export type Neu<T extends Datensatz> = Omit<T, 'id' | 'betriebId' | 'erstellt' | 'geaendert' | 'geloescht'> & { id?: string };

// ------------------------------------------------------------------ Modul-Schnittstellen

/** Eintrag auf der Startseite «Heute». Jedes Modul kann solche liefern. */
export interface HeuteEintrag {
  id: string;
  modul: string;
  titel: string;
  text?: string;
  /** Fälligkeitsdatum; überfällige Einträge werden zuerst gezeigt. */
  faellig?: Datum;
  prioritaet: 'hoch' | 'mittel' | 'tief';
  /** Hash-Route, z. B. '#/feld/<id>' oder '#/tier/<id>'. */
  link?: string;
  emoji?: string;
}

/** Ergebnis einer Empfehlung: immer mit Begründung und Quelle. */
export interface Begruendung {
  text: string;
  wirkung: 'ausschluss' | 'abzug' | 'plus' | 'info';
  quelle?: QuellenVerweis;
}

export interface QuellenVerweis {
  /** Kurzname, z. B. 'KIP 2026', 'GRUD 2017 Kap. 8'. */
  kurz: string;
  url?: string;
}
