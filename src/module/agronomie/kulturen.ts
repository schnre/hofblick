// Kulturkatalog. Quelle der LNF-Codes: BLW «Modell Landwirtschaftliche Kulturflächen ID153»,
// Bezugsjahr 2026, Tabelle 2 «Katalog der Nutzungsflächen» (siehe docs/QUELLEN.md, Q1).
// Farben: überall in der App gleich (Karte, Listen, Legende). Gut unterscheidbar, auch im Sonnenlicht.
//
// Die Codes bestehender Kulturen sind stabil und werden von anderen Modulen verwendet – nicht umbenennen.
import type { Mehrsprachig, QuellenVerweis } from '../../kern/typen';

export type KulturKategorie =
  | 'getreide'
  | 'mais'
  | 'hackfrucht'
  | 'oelsaat'
  | 'leguminose'
  | 'kunstwiese'
  | 'dauergruen'
  | 'gemuese'
  | 'bff'
  | 'spezial'
  | 'zwischenkultur'
  | 'andere';

/**
 * Gruppe für die Fruchtfolgeregeln (KIP 2026, Variante 1 und 2). Jede Gruppe hat eigene Anbaupausen
 * bzw. Höchstanteile. «uebrige» = übrige Ackerkulturen (Pause 2 Jahre innerhalb derselben Familie).
 */
export type FruchtfolgeGruppe =
  | 'getreide'
  | 'hafer'
  | 'mais'
  | 'ruebe'
  | 'kartoffel'
  | 'soja'
  | 'ackerbohne'
  | 'proteinerbse'
  | 'raps'
  | 'sonnenblume'
  | 'kunstwiese'
  | 'uebrige'
  | 'gemuese'
  | 'brache'
  | 'keine';

/** Getreideart im Sinne der KIP-Anbaupausen (Weizen und Dinkel gelten als gleiche Art; Sommer- und Winterform ebenfalls). */
export type GetreideArt = 'weizen_dinkel' | 'gerste' | 'roggen' | 'triticale' | 'emmer_einkorn' | 'hafer' | 'andere';

export interface Kultur {
  /** Interner, stabiler Code (kleingeschrieben, ohne Umlaute), z. B. 'winterweizen'. */
  code: string;
  name: Mehrsprachig;
  kategorie: KulturKategorie;
  /** Botanische Familie (für Anbaupausen), z. B. 'poaceae', 'brassicaceae'. */
  familie?: string;
  /** Ackerkultur (zählt für die Fruchtfolge; Kunstwiesen und Brachen gehören zur Ackerfläche). */
  acker: boolean;
  /** Herbstsaat / Winterform. */
  winter?: boolean;
  /** BLW-Flächencodes (LNF), die zu dieser Kultur gehören (ID153, Bezugsjahr 2026). */
  lnfCodes: number[];
  /** Davon Codes, die laut ID153 nicht beitragsberechtigt sind (z. B. 595, 598). Nur zur Anzeige und für Hinweise. */
  lnfNichtBeitragsberechtigt?: number[];
  /** Hex-Farbe für Karte und Listen. */
  farbe: string;

  // ---- Erweiterung durch das Agronomie-Modul ----
  /** Passender Wert für `Feld.typ`. */
  feldTyp: 'acker' | 'dauergruen' | 'spezial' | 'bff' | 'andere';
  /** Gruppe für Anbaupausen / Höchstanteile (KIP 2026). */
  ffGruppe: FruchtfolgeGruppe;
  /** Nur bei Getreide: Art für «gleiche Art»-Regeln. */
  getreideArt?: GetreideArt;
  /** Wird als Futterbau-Kultur gedüngt (GRUD Modul 9). */
  futterbau?: boolean;
  /** Zählt bei Bio Suisse zu den bodenschützenden/-aufbauenden Kulturen (Richtlinien Teil V 4.2.1: ≥ 20 % der Fruchtfolge). */
  bioBodenschuetzend?: boolean;
  /** Zählt bei Bio Suisse zum Grünlandanteil der Fruchtfolge (Kunstwiese, Bunt-/Rotationsbrache). */
  bioGruenland?: boolean;
  /** Leguminose mit N-Fixierung (Vorfruchtwert N, GRUD Modul 8 Tab. 13). */
  stickstoffbindend?: boolean;
  /** Nur mehrjährige Kulturen: maximal anrechenbare Hauptnutzungsjahre als Ackerkultur (KIP 2026 S. 10: Kunstwiese 6). */
  maxJahreAlsAcker?: number;
  /** Kurzer Hinweis für die Anzeige (Deutsch; Übersetzung über texte.ts nicht nötig, da Katalogtext). */
  hinweis?: Mehrsprachig;
  /** Herkunft der LNF-Zuordnung. */
  quelle?: QuellenVerweis;
  /** `true`, wenn Zuordnung oder Eigenschaft nicht sicher belegt ist (Begründung in `kommentar`). */
  unsicher?: boolean;
  kommentar?: string;
}

const BLW: QuellenVerweis = {
  kurz: 'BLW ID153 Bezugsjahr 2026, Tab. 2',
  url: 'https://www.blw.admin.ch/dam/de/sd-web/iXtOlVQkhfsJ/Modell_Landwirtschaftliche_Kulturfl%C3%A4chen_ID153_Bezugsjahr_2026.pdf',
};

type KulturDef = Omit<Kultur, 'quelle' | 'feldTyp'> & { feldTyp?: Kultur['feldTyp'] };
function k(d: KulturDef): Kultur {
  return { quelle: BLW, feldTyp: d.acker ? 'acker' : 'dauergruen', ...d };
}

export const KULTUREN: Kultur[] = [
  // ------------------------------------------------------------ Getreide
  k({ code: 'winterweizen', name: { de: 'Winterweizen', fr: 'Blé d’automne', it: 'Frumento autunnale' }, kategorie: 'getreide', familie: 'poaceae', acker: true, winter: true, lnfCodes: [513], farbe: '#e3b23c', ffGruppe: 'getreide', getreideArt: 'weizen_dinkel', hinweis: { de: 'LNF 513 (ohne Futterweizen der swiss-granum-Sortenliste).', fr: 'LNF 513 (sans blé fourrager de la liste variétale swiss granum).', it: 'LNF 513 (senza frumento foraggero dell’elenco varietale swiss granum).' } }),
  k({ code: 'futterweizen', name: { de: 'Futterweizen', fr: 'Blé fourrager', it: 'Frumento foraggero' }, kategorie: 'getreide', familie: 'poaceae', acker: true, winter: true, lnfCodes: [507], farbe: '#d19a1a', ffGruppe: 'getreide', getreideArt: 'weizen_dinkel', hinweis: { de: 'Futterweizen gemäss Sortenliste swiss granum (LNF 507). Wintersorten angenommen.', fr: 'Blé fourrager selon la liste variétale swiss granum (LNF 507). Variétés d’automne admises.', it: 'Frumento foraggero secondo l’elenco varietale swiss granum (LNF 507). Si assumono varietà autunnali.' }, unsicher: true, kommentar: 'Winter-/Sommerform bei LNF 507 nicht unterschieden; Winterform angenommen.' }),
  k({ code: 'sommerweizen', name: { de: 'Sommerweizen', fr: 'Blé de printemps', it: 'Frumento primaverile' }, kategorie: 'getreide', familie: 'poaceae', acker: true, lnfCodes: [512], farbe: '#f0c85a', ffGruppe: 'getreide', getreideArt: 'weizen_dinkel' }),
  k({ code: 'hartweizen', name: { de: 'Hartweizen', fr: 'Blé dur', it: 'Frumento duro' }, kategorie: 'getreide', familie: 'poaceae', acker: true, lnfCodes: [510], farbe: '#c8a24a', ffGruppe: 'getreide', getreideArt: 'weizen_dinkel', unsicher: true, kommentar: 'Winter-/Sommerform nicht unterschieden; Sommerform angenommen. Zählt bei den Höchstanteilen zu «Weizen» (KIP 2026 S. 10–11).' }),
  k({ code: 'dinkel', name: { de: 'Dinkel', fr: 'Épeautre', it: 'Spelta' }, kategorie: 'getreide', familie: 'poaceae', acker: true, winter: true, lnfCodes: [516], farbe: '#c99a2e', ffGruppe: 'getreide', getreideArt: 'weizen_dinkel' }),
  k({ code: 'wintergerste', name: { de: 'Wintergerste', fr: 'Orge d’automne', it: 'Orzo autunnale' }, kategorie: 'getreide', familie: 'poaceae', acker: true, winter: true, lnfCodes: [502], farbe: '#d9a441', ffGruppe: 'getreide', getreideArt: 'gerste' }),
  k({ code: 'sommergerste', name: { de: 'Sommergerste', fr: 'Orge de printemps', it: 'Orzo primaverile' }, kategorie: 'getreide', familie: 'poaceae', acker: true, lnfCodes: [501], farbe: '#e8bd6a', ffGruppe: 'getreide', getreideArt: 'gerste' }),
  k({ code: 'triticale', name: { de: 'Triticale', fr: 'Triticale', it: 'Triticale' }, kategorie: 'getreide', familie: 'poaceae', acker: true, winter: true, lnfCodes: [505], farbe: '#b8862b', ffGruppe: 'getreide', getreideArt: 'triticale' }),
  k({ code: 'roggen', name: { de: 'Roggen', fr: 'Seigle', it: 'Segale' }, kategorie: 'getreide', familie: 'poaceae', acker: true, winter: true, lnfCodes: [514], farbe: '#a87a2a', ffGruppe: 'getreide', getreideArt: 'roggen' }),
  k({ code: 'hafer', name: { de: 'Hafer', fr: 'Avoine', it: 'Avena' }, kategorie: 'getreide', familie: 'poaceae', acker: true, lnfCodes: [504], farbe: '#ead79a', ffGruppe: 'hafer', getreideArt: 'hafer' }),
  k({ code: 'emmer_einkorn', name: { de: 'Emmer / Einkorn', fr: 'Amidonnier / Engrain', it: 'Farro / Piccolo farro' }, kategorie: 'getreide', familie: 'poaceae', acker: true, winter: true, lnfCodes: [511], farbe: '#b59a5b', ffGruppe: 'getreide', getreideArt: 'emmer_einkorn', unsicher: true, kommentar: 'Emmer und Einkorn sind getrennte Arten (KIP 2026 S. 8); im Katalog zusammengefasst, da ein LNF-Code.' }),
  k({ code: 'mischel_futtergetreide', name: { de: 'Mischel Futtergetreide', fr: 'Mélange de céréales fourragères', it: 'Miscuglio di cereali foraggeri' }, kategorie: 'getreide', familie: 'poaceae', acker: true, lnfCodes: [506], farbe: '#cfae6e', ffGruppe: 'getreide', getreideArt: 'andere', unsicher: true, kommentar: 'Einordnung der Mischel bei den Anbaupausen nicht in den Quellen geklärt; als Getreide (ohne eigene Art) behandelt.' }),
  k({ code: 'mischel_brotgetreide', name: { de: 'Mischel Brotgetreide', fr: 'Mélange de céréales panifiables', it: 'Miscuglio di cereali panificabili' }, kategorie: 'getreide', familie: 'poaceae', acker: true, lnfCodes: [515], farbe: '#d6b878', ffGruppe: 'getreide', getreideArt: 'andere', unsicher: true, kommentar: 'Siehe Mischel Futtergetreide.' }),
  k({ code: 'getreide_siliert', name: { de: 'Getreide siliert (GPS)', fr: 'Céréales ensilées', it: 'Cereali insilati' }, kategorie: 'getreide', familie: 'poaceae', acker: true, lnfCodes: [543], farbe: '#bfa05a', ffGruppe: 'getreide', getreideArt: 'andere', unsicher: true, kommentar: 'Als Getreide behandelt (gleiche Art nicht bestimmbar).' }),
  // ------------------------------------------------------------ Mais
  k({ code: 'koernermais', name: { de: 'Körnermais', fr: 'Maïs grain', it: 'Mais da granella' }, kategorie: 'mais', familie: 'poaceae', acker: true, lnfCodes: [508], farbe: '#f28c28', ffGruppe: 'mais' }),
  k({ code: 'silomais', name: { de: 'Silomais', fr: 'Maïs d’ensilage', it: 'Mais da insilamento' }, kategorie: 'mais', familie: 'poaceae', acker: true, lnfCodes: [521], farbe: '#e06c1f', ffGruppe: 'mais', hinweis: { de: 'LNF 521 umfasst Silo- und Grünmais.', fr: 'LNF 521 comprend le maïs d’ensilage et le maïs vert.', it: 'LNF 521 comprende il mais da insilamento e il mais verde.' } }),
  // ------------------------------------------------------------ Hackfrüchte
  k({ code: 'zuckerrueben', name: { de: 'Zuckerrüben', fr: 'Betteraves sucrières', it: 'Barbabietole da zucchero' }, kategorie: 'hackfrucht', familie: 'amaranthaceae', acker: true, lnfCodes: [522], farbe: '#b0417a', ffGruppe: 'ruebe' }),
  k({ code: 'futterrueben', name: { de: 'Futterrüben', fr: 'Betteraves fourragères', it: 'Barbabietole da foraggio' }, kategorie: 'hackfrucht', familie: 'amaranthaceae', acker: true, lnfCodes: [523], farbe: '#c45b93', ffGruppe: 'ruebe' }),
  k({ code: 'kartoffeln', name: { de: 'Kartoffeln', fr: 'Pommes de terre', it: 'Patate' }, kategorie: 'hackfrucht', familie: 'solanaceae', acker: true, lnfCodes: [524], farbe: '#8d5a3b', ffGruppe: 'kartoffel', hinweis: { de: 'LNF 524 unterscheidet Früh- und Spätkartoffeln nicht; Frühkartoffeln separat erfassen.', fr: 'LNF 524 ne distingue pas les pommes de terre précoces et tardives ; saisir les précoces séparément.', it: 'LNF 524 non distingue tra patate primaticce e tardive; registrare le primaticce separatamente.' } }),
  k({ code: 'fruehkartoffeln', name: { de: 'Frühkartoffeln', fr: 'Pommes de terre précoces', it: 'Patate primaticce' }, kategorie: 'hackfrucht', familie: 'solanaceae', acker: true, lnfCodes: [], farbe: '#a87450', ffGruppe: 'kartoffel', hinweis: { de: 'Kein eigener LNF-Code (LNF 524).', fr: 'Pas de code LNF propre (LNF 524).', it: 'Nessun codice LNF proprio (LNF 524).' } }),
  k({ code: 'pflanzkartoffeln', name: { de: 'Pflanzkartoffeln', fr: 'Plants de pommes de terre', it: 'Patate da semina' }, kategorie: 'hackfrucht', familie: 'solanaceae', acker: true, lnfCodes: [525], farbe: '#6f4529', ffGruppe: 'kartoffel', unsicher: true, kommentar: 'Für Saatgutkulturen gelten eigene Anbaupausen (KIP 2026 S. 44, nicht eingesehen); wie Kartoffeln behandelt.' }),
  // ------------------------------------------------------------ Ölsaaten
  k({ code: 'winterraps', name: { de: 'Winterraps', fr: 'Colza d’automne', it: 'Colza autunnale' }, kategorie: 'oelsaat', familie: 'brassicaceae', acker: true, winter: true, lnfCodes: [527, 591], farbe: '#f5e130', ffGruppe: 'raps' }),
  k({ code: 'sommerraps', name: { de: 'Sommerraps', fr: 'Colza de printemps', it: 'Colza primaverile' }, kategorie: 'oelsaat', familie: 'brassicaceae', acker: true, lnfCodes: [526], farbe: '#f9ee7a', ffGruppe: 'raps' }),
  k({ code: 'sonnenblumen', name: { de: 'Sonnenblumen', fr: 'Tournesol', it: 'Girasole' }, kategorie: 'oelsaat', familie: 'asteraceae', acker: true, lnfCodes: [531, 592], farbe: '#ffcc00', ffGruppe: 'sonnenblume' }),
  k({ code: 'lein', name: { de: 'Lein', fr: 'Lin', it: 'Lino' }, kategorie: 'oelsaat', familie: 'linaceae', acker: true, lnfCodes: [534], farbe: '#7aa6d6', ffGruppe: 'uebrige' }),
  k({ code: 'leindotter', name: { de: 'Leindotter', fr: 'Cameline', it: 'Camelina' }, kategorie: 'oelsaat', familie: 'brassicaceae', acker: true, lnfCodes: [544], farbe: '#e8d94a', ffGruppe: 'uebrige', hinweis: { de: 'Kreuzblütler: Anbaupause wie übrige Kulturen derselben Familie.', fr: 'Crucifères : pause entre les cultures comme pour les autres cultures de la même famille.', it: 'Crocifere: pausa di coltivazione come per le altre colture della stessa famiglia.' }, unsicher: true, kommentar: 'Zählt in der KIP nicht zu Raps; Kreuzblütler-Rückkopplung mit Raps nicht geregelt.' }),
  // ------------------------------------------------------------ Eiweisspflanzen
  k({ code: 'soja', name: { de: 'Soja', fr: 'Soja', it: 'Soia' }, kategorie: 'leguminose', familie: 'fabaceae', acker: true, lnfCodes: [528], farbe: '#7fa650', ffGruppe: 'soja', stickstoffbindend: true, bioBodenschuetzend: true }),
  k({ code: 'eiweisserbsen', name: { de: 'Eiweisserbsen', fr: 'Pois protéagineux', it: 'Piselli proteici' }, kategorie: 'leguminose', familie: 'fabaceae', acker: true, lnfCodes: [537], farbe: '#9cc46b', ffGruppe: 'proteinerbse', stickstoffbindend: true, bioBodenschuetzend: true }),
  k({ code: 'ackerbohnen', name: { de: 'Ackerbohnen', fr: 'Féveroles', it: 'Favette' }, kategorie: 'leguminose', familie: 'fabaceae', acker: true, lnfCodes: [536], farbe: '#6b8f3e', ffGruppe: 'ackerbohne', stickstoffbindend: true, bioBodenschuetzend: true }),
  k({ code: 'lupinen', name: { de: 'Lupinen', fr: 'Lupins', it: 'Lupini' }, kategorie: 'leguminose', familie: 'fabaceae', acker: true, lnfCodes: [538], farbe: '#5f9f7a', ffGruppe: 'uebrige', stickstoffbindend: true, bioBodenschuetzend: true }),
  k({ code: 'koernerleguminosen_mischung', name: { de: 'Körnerleguminosen-Getreide-Gemenge', fr: 'Mélange légumineuses-céréales', it: 'Miscuglio leguminose-cereali' }, kategorie: 'leguminose', familie: 'fabaceae', acker: true, lnfCodes: [569], farbe: '#88b878', ffGruppe: 'proteinerbse', stickstoffbindend: true, bioBodenschuetzend: true, hinweis: { de: 'LNF 569: Erbsen/Bohnen/Wicken/Lupinen mit Getreide oder Leindotter, mind. 30 % Leguminosen.', fr: 'LNF 569 : pois, féveroles, vesces ou lupins avec céréales ou cameline, 30 % de légumineuses au minimum.', it: 'LNF 569: piselli, fave, veccia o lupini con cereali o camelina, almeno 30 % di leguminose.' }, unsicher: true, kommentar: 'KIP: «Erbsen-Getreide-Mischungen» 6 Jahre / 15 %. Übertragung auf alle Körnerleguminosen-Gemenge (LNF 569) ist eine Annahme.' }),
  // ------------------------------------------------------------ Übrige Ackerkulturen
  k({ code: 'buchweizen', name: { de: 'Buchweizen', fr: 'Sarrasin', it: 'Grano saraceno' }, kategorie: 'andere', familie: 'polygonaceae', acker: true, lnfCodes: [548], farbe: '#a58b9f', ffGruppe: 'uebrige' }),
  k({ code: 'hanf', name: { de: 'Hanf', fr: 'Chanvre', it: 'Canapa' }, kategorie: 'andere', familie: 'cannabaceae', acker: true, lnfCodes: [575, 576, 577], farbe: '#8fae52', ffGruppe: 'uebrige' }),
  k({ code: 'hirse_sorghum', name: { de: 'Hirse / Sorghum', fr: 'Millet / Sorgho', it: 'Miglio / Sorgo' }, kategorie: 'andere', familie: 'poaceae', acker: true, lnfCodes: [578, 579, 580, 581], farbe: '#d08a5c', ffGruppe: 'uebrige', unsicher: true, kommentar: 'Poaceae, aber nicht Getreide im Sinne der KIP-Anbaupausen angenommen.' }),
  k({ code: 'uebrige_acker', name: { de: 'Übrige offene Ackerfläche', fr: 'Autres terres ouvertes', it: 'Altra superficie aperta' }, kategorie: 'andere', acker: true, lnfCodes: [597, 598], lnfNichtBeitragsberechtigt: [598], farbe: '#b0a090', ffGruppe: 'keine', unsicher: true, kommentar: 'Sammelcode «Übrige offene Ackerfläche» (597 beitragsberechtigt, 598 nicht beitragsberechtigt); Kultur unbekannt, keine Fruchtfolgeregel anwendbar.' }),
  k({ code: 'tabak', name: { de: 'Tabak', fr: 'Tabac', it: 'Tabacco' }, kategorie: 'andere', familie: 'solanaceae', acker: true, lnfCodes: [541], farbe: '#9b8b5a', ffGruppe: 'uebrige', unsicher: true, kommentar: 'LNF 541 «Tabak S» (ID153). Familie Nachtschattengewächse; die KIP nennt Tabak nicht ausdrücklich, deshalb gelten die Regeln für übrige Kulturen derselben Familie.' }),
  k({ code: 'bff_acker_regional', name: { de: 'Regionsspezifische BFF auf offener Ackerfläche', fr: 'SPB régionale sur terres ouvertes', it: 'SPB regionale su superficie aperta' }, kategorie: 'bff', acker: true, lnfCodes: [594, 595], lnfNichtBeitragsberechtigt: [595], farbe: '#a8a08e', feldTyp: 'acker', ffGruppe: 'keine', unsicher: true, hinweis: { de: 'LNF 594 (beitragsberechtigt, BFF QI) und 595 (nur anrechenbar, nicht beitragsberechtigt, BFFa).', fr: 'LNF 594 (donne droit aux contributions, SPB QI) et 595 (seulement imputable, ne donne pas droit aux contributions, SPBa).', it: 'LNF 594 (con diritto ai contributi, SPB QI) e 595 (solo computabile, senza diritto ai contributi, SPBa).' }, kommentar: 'Keine Fruchtfolgeregel; Zuordnung nach ID153 Tab. 2.' }),
  // ------------------------------------------------------------ Gemüse
  k({ code: 'gemuese', name: { de: 'Freilandgemüse', fr: 'Légumes de plein champ', it: 'Ortaggi in pieno campo' }, kategorie: 'gemuese', familie: 'gemuese', acker: true, lnfCodes: [545, 546], farbe: '#00897b', feldTyp: 'spezial', ffGruppe: 'gemuese', unsicher: true, kommentar: 'Gemüsefruchtfolgen: Richtlinien VSGP (nicht eingearbeitet). Keine GRUD-Normen aus Modul 10 hinterlegt.' }),
  // ------------------------------------------------------------ Futterbau
  k({ code: 'kunstwiese', name: { de: 'Kunstwiese', fr: 'Prairie temporaire', it: 'Prato artificiale' }, kategorie: 'kunstwiese', familie: 'kunstwiese', acker: true, lnfCodes: [601, 602], farbe: '#4caf50', ffGruppe: 'kunstwiese', futterbau: true, bioBodenschuetzend: true, bioGruenland: true, maxJahreAlsAcker: 6, hinweis: { de: 'Ab dem 7. Hauptnutzungsjahr gilt die Fläche als Dauergrünland (KIP 2026 S. 10).', fr: 'Dès la 7e année d’exploitation principale, la surface est considérée comme herbage permanent (KIP 2026, p. 10).', it: 'Dal 7° anno di utilizzazione principale la superficie vale come prato permanente (KIP 2026, pag. 10).' } }),
  k({ code: 'naturwiese', name: { de: 'Dauerwiese', fr: 'Prairie permanente', it: 'Prato permanente' }, kategorie: 'dauergruen', acker: false, lnfCodes: [613], farbe: '#2e7d32', ffGruppe: 'keine', futterbau: true, hinweis: { de: 'Übrige Dauerwiesen (LNF 613).', fr: 'Autres prairies permanentes (LNF 613).', it: 'Altri prati permanenti (LNF 613).' } }),
  k({ code: 'uebrige_gruenflaeche', name: { de: 'Übrige Grünfläche', fr: 'Autre surface herbagère', it: 'Altra superficie inerbita' }, kategorie: 'dauergruen', acker: false, lnfCodes: [697, 698], lnfNichtBeitragsberechtigt: [698], farbe: '#6a9a4a', ffGruppe: 'keine', unsicher: true, hinweis: { de: 'LNF 697 «Übrige Grünfläche (Dauergrünfläche), beitragsberechtigt» (698: nicht beitragsberechtigt). Keine Düngungsnorm hinterlegt.', fr: 'LNF 697 « Autre surface herbagère (surface herbagère permanente), donnant droit aux contributions » (698 : ne donnant pas droit aux contributions). Aucune norme de fumure enregistrée.', it: 'LNF 697 «Altra superficie inerbita (superficie inerbita permanente), con diritto ai contributi» (698: senza diritto ai contributi). Nessuna norma di concimazione registrata.' }, kommentar: 'Sammelcode; 698 nicht im Auszug der ID153 gelesen, nur als Gegenstück zu 697 genannt.' }),
  k({ code: 'weide', name: { de: 'Weide', fr: 'Pâturage', it: 'Pascolo' }, kategorie: 'dauergruen', acker: false, lnfCodes: [616], farbe: '#558b2f', ffGruppe: 'keine', futterbau: true }),
  k({ code: 'wiese_wenig_intensiv', name: { de: 'Wenig intensiv genutzte Wiese', fr: 'Prairie peu intensive', it: 'Prato poco intensivo' }, kategorie: 'bff', acker: false, lnfCodes: [612], farbe: '#7cb342', feldTyp: 'bff', ffGruppe: 'keine', futterbau: true }),
  k({ code: 'extensive_wiese', name: { de: 'Extensiv genutzte Wiese', fr: 'Prairie extensive', it: 'Prato sfruttato in modo estensivo' }, kategorie: 'bff', acker: false, lnfCodes: [611], farbe: '#9ccc65', feldTyp: 'bff', ffGruppe: 'keine', futterbau: true }),
  k({ code: 'extensive_weide', name: { de: 'Extensiv genutzte Weide', fr: 'Pâturage extensif', it: 'Pascolo estensivo' }, kategorie: 'bff', acker: false, lnfCodes: [617], farbe: '#aed581', feldTyp: 'bff', ffGruppe: 'keine', futterbau: true }),
  // ------------------------------------------------------------ BFF und Brachen
  k({ code: 'brache', name: { de: 'Brache', fr: 'Jachère', it: 'Maggese' }, kategorie: 'bff', acker: true, lnfCodes: [], farbe: '#bcaaa4', feldTyp: 'acker', ffGruppe: 'brache', bioBodenschuetzend: true, bioGruenland: true, hinweis: { de: 'Allgemeine Brache. Wenn möglich Bunt- oder Rotationsbrache wählen (eigener LNF-Code).', fr: 'Jachère ordinaire. Si possible, choisir une jachère florale ou tournante (code LNF propre).', it: 'Maggese generico. Se possibile scegliere un maggese fiorito o a rotazione (codice LNF proprio).' } }),
  k({ code: 'buntbrache', name: { de: 'Buntbrache', fr: 'Jachère florale', it: 'Maggese fiorito' }, kategorie: 'bff', acker: true, lnfCodes: [556], farbe: '#d4a5a5', feldTyp: 'acker', ffGruppe: 'brache', bioBodenschuetzend: true, bioGruenland: true }),
  k({ code: 'rotationsbrache', name: { de: 'Rotationsbrache', fr: 'Jachère tournante', it: 'Maggese a rotazione' }, kategorie: 'bff', acker: true, lnfCodes: [557], farbe: '#c9b0a8', feldTyp: 'acker', ffGruppe: 'brache', bioBodenschuetzend: true, bioGruenland: true }),
  k({ code: 'saum_acker', name: { de: 'Saum auf Ackerfläche', fr: 'Ourlet sur terres assolées', it: 'Margine su superficie coltiva' }, kategorie: 'bff', acker: true, lnfCodes: [559], farbe: '#b7a58f', feldTyp: 'acker', ffGruppe: 'brache', unsicher: true, kommentar: 'Bio-Grünlandanteil: Saum nicht ausdrücklich genannt (FiBL 1432 nennt Kunstwiese, Bunt- und Rotationsbrache).' }),
  k({ code: 'nuetzlingsstreifen', name: { de: 'Nützlingsstreifen', fr: 'Bande d’auxiliaires', it: 'Striscia per organismi utili' }, kategorie: 'bff', acker: true, lnfCodes: [572], farbe: '#cfa8c0', feldTyp: 'acker', ffGruppe: 'brache', unsicher: true, kommentar: 'Bio-Grünlandanteil: nicht ausdrücklich genannt.' }),
  k({ code: 'ackerschonstreifen', name: { de: 'Ackerschonstreifen', fr: 'Bande culturale extensive', it: 'Striscia colturale estensiva' }, kategorie: 'bff', acker: true, lnfCodes: [950], farbe: '#c2b280', feldTyp: 'acker', ffGruppe: 'keine', hinweis: { de: 'Überlagernde Fläche (LNF 950), liegt im Getreide/Raps.', fr: 'Surface superposée (LNF 950), située dans les céréales ou le colza.', it: 'Superficie sovrapposta (LNF 950), situata nei cereali o nel colza.' }, unsicher: true, kommentar: 'Als Überlagerung nicht als eigene Hauptkultur zählen.' }),
  k({ code: 'streue_hecke', name: { de: 'Streue / Hecken / Feldgehölze', fr: 'Surfaces à litière / haies', it: 'Lettiera / siepi' }, kategorie: 'bff', acker: false, lnfCodes: [851, 852, 857, 858], farbe: '#6d8f5a', feldTyp: 'bff', ffGruppe: 'keine' }),
  k({ code: 'hochstamm', name: { de: 'Hochstamm-Feldobstbäume', fr: 'Arbres fruitiers haute-tige', it: 'Alberi da frutto ad alto fusto' }, kategorie: 'bff', acker: false, lnfCodes: [921, 922, 923], farbe: '#8aa86a', feldTyp: 'bff', ffGruppe: 'keine', hinweis: { de: 'Überlagernde Fläche.', fr: 'Surface superposée.', it: 'Superficie sovrapposta.' } }),
  // ------------------------------------------------------------ Spezialkulturen
  k({ code: 'reben', name: { de: 'Reben', fr: 'Vignes', it: 'Vigneti' }, kategorie: 'spezial', acker: false, lnfCodes: [701, 717, 735], farbe: '#7b1fa2', feldTyp: 'spezial', ffGruppe: 'keine' }),
  k({ code: 'obstanlagen', name: { de: 'Obstanlagen', fr: 'Vergers', it: 'Frutteti' }, kategorie: 'spezial', acker: false, lnfCodes: [702, 703, 704, 730, 731], farbe: '#d84315', feldTyp: 'spezial', ffGruppe: 'keine' }),
  k({ code: 'dauerkulturen_uebrige', name: { de: 'Übrige Dauerkulturen', fr: 'Autres cultures pérennes', it: 'Altre colture perenni' }, kategorie: 'spezial', acker: false, lnfCodes: [705, 706, 707, 708, 709, 710, 711, 712, 713, 714, 718, 719, 720, 721, 722, 723, 724, 725, 750, 797, 798], farbe: '#ad1457', feldTyp: 'spezial', ffGruppe: 'keine' }),
  k({ code: 'beeren_einjaehrig', name: { de: 'Einjährige Beeren (Erdbeeren)', fr: 'Baies annuelles (fraises)', it: 'Piccoli frutti annuali (fragole)' }, kategorie: 'spezial', familie: 'rosaceae', acker: true, lnfCodes: [551], farbe: '#e53935', feldTyp: 'spezial', ffGruppe: 'gemuese', unsicher: true, kommentar: 'Erdbeeren: max. 3 Ernten, dann 3 Jahre Pause (KIP 2026 S. 12); hier nicht als Regel umgesetzt.' }),
  // ------------------------------------------------------------ Zwischenkulturen (keine Hauptkultur, kein LNF-Code)
  k({ code: 'gruenduengung', name: { de: 'Gründüngung', fr: 'Engrais vert', it: 'Sovescio' }, kategorie: 'zwischenkultur', acker: true, lnfCodes: [], farbe: '#81c784', feldTyp: 'acker', ffGruppe: 'keine', bioBodenschuetzend: true, hinweis: { de: 'Zwischenkultur (kein LNF-Code).', fr: 'Culture dérobée (pas de code LNF).', it: 'Coltura intercalare (nessun codice LNF).' } }),
  k({ code: 'zwischenfutter', name: { de: 'Zwischenfutter', fr: 'Culture dérobée', it: 'Coltura intercalare' }, kategorie: 'zwischenkultur', acker: true, lnfCodes: [], farbe: '#a5d6a7', feldTyp: 'acker', ffGruppe: 'keine', bioBodenschuetzend: true, hinweis: { de: 'Zwischenkultur (kein LNF-Code).', fr: 'Culture dérobée (pas de code LNF).', it: 'Coltura intercalare (nessun codice LNF).' } }),
  k({ code: 'unbekannt', name: { de: 'Unbekannt', fr: 'Inconnu', it: 'Sconosciuto' }, kategorie: 'andere', acker: false, lnfCodes: [], farbe: '#9e9e9e', feldTyp: 'andere', ffGruppe: 'keine' }),
];

const NACH_CODE = new Map(KULTUREN.map((x) => [x.code, x]));

export function kulturHolen(code: string | undefined): Kultur {
  return (code && NACH_CODE.get(code)) || NACH_CODE.get('unbekannt')!;
}

export function kulturFarbe(code: string | undefined): string {
  return kulturHolen(code).farbe;
}

/** Sucht die Kultur zu einem BLW-Flächencode. */
export function kulturZuLnfCode(lnf: number | undefined): Kultur | undefined {
  if (lnf === undefined) return undefined;
  return KULTUREN.find((x) => x.lnfCodes.includes(lnf));
}

/** Kulturen, die als Hauptkultur auf einem Ackerfeld infrage kommen (Vorschläge, Fruchtfolge). */
export function ackerKulturen(): Kultur[] {
  return KULTUREN.filter((x) => x.acker && x.kategorie !== 'zwischenkultur' && x.code !== 'uebrige_acker' && x.code !== 'bff_acker_regional');
}
