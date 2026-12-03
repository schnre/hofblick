# Unabhängige Prüfung Hofblick (Stand 2. Dezember 2026, Branch `agent/pruefung`)

Geprüft wurde von aussen: Quellen-Stichproben (WebFetch/WebSearch), Beispielhof auf 390 px (DE, FR, IT), Klickabläufe mit Playwright (Chrome), Code-Durchsicht, Build/Tests, `vite preview`.
Nichts wurde repariert. Legende: 🔴 kritisch (falsche Fachwerte, Datenverlust, Absturz) · 🟠 wichtig (irreführend, blockiert Ablauf) · 🟡 klein.

**Kurzfazit:** Die Fachtabellen (KIP V1/V2, GRUD Tab. 9, Hofdünger Tab. 6/7, Grasland Tab. 1a/3a/7, LNF-Codes) stimmen in allen Stichproben mit den Quellen überein. Es wurde **kein falscher Fachwert in den Tabellen** gefunden. Die Probleme liegen in der Anwendung der Werte (Doppelzählung, feste Annahmen, Termine), in der Datensicherheit und in den Übersetzungen. 1 🔴 (Risiko, nicht reproduziert), 8 🟠, 14 🟡.

---

## 🔴 Kritisch

### R1. Daten nur im Browser, ohne Persistenzanforderung und ohne Sicherungs-Erinnerung
- **Wo:** `src/kern/speicher.ts` (IndexedDB `hofblick`), `src/main.ts`; Route `#/mehr` → «Daten».
- **Befund:** Nirgends wird `navigator.storage.persist()` aufgerufen (`grep -rn "storage.persist" src` ist leer). Alle Daten (Felder, Journal, Tiere) liegen nur auf dem Gerät, Text dazu steht klein unter «Mehr». Safari/iOS kann Website-Daten nicht installierter Web-Apps nach Inaktivität löschen, Chrome bei knappem Speicher ohne Persist-Flag ebenfalls. Es gibt keine Erinnerung an eine Sicherung.
- **Reproduktion:** Nicht reproduzierbar (Plattformverhalten, hier nicht testbar). Code- und Konfigurationsbefund.
- **Warum 🔴:** Das Behandlungsjournal ist gesetzlich 3 Jahre aufzubewahren (TAMV); Totalverlust wäre für den Betrieb ein Rechtsproblem.
- **Vorschlag:** `navigator.storage.persist()` beim Start anfragen, Zustand in «Mehr» anzeigen, nach X Tagen ohne Export in «Heute» an die Sicherung erinnern, beim ersten Start zum Installieren («Zum Home-Bildschirm») raten.

---

## 🟠 Wichtig

### O1. Düngung: Hofdünger wird doppelt angerechnet (Nachwirkung und «ausgebracht»)
- **Wo:** `src/module/agronomie/duengung.ts` Z. 391 (`massnahmenFuerAnbau`: Winterkulturen zählen ab 1. Sept. des Vorjahres) und Z. 489 ff. (Nachwirkung für *alle* Hofdünger des Vorjahres).
- **Reproduktion:** Beispielhof → «+» → Feldarbeit → Grossacker → Düngung → Rindvieh-Vollgülle 25 m³/ha, Heute (2. Dez. 2026) → Speichern. Feldakte Grossacker, Düngung Winterraps 2027: Bedarf N sinkt von **150 auf 140 kg/ha** (Nachwirkung 10 % von 97,5 kg Gesamt-N) *und* «45 von 140» zählt dieselbe Gülle als ausgebracht (43,9 kg verfügbar).
- **Beleg:** Bildschirm/Seitentext Grossacker nach Speichern; Datensatz in IndexedDB: `naehrstoffe: {n: 97.5, nVerfuegbar: 43.9}`.
- **Vorschlag:** Hofdünger, die schon dem Anbau zugerechnet sind (Datum ≥ 1. Sept. bzw. `anbauId`), nicht zusätzlich als Nachwirkung abziehen.

### O2. Grünland: Nutzungsintensität fest «intensiv», nicht einstellbar; Gabentermine unrealistisch
- **Wo:** `duengung.ts` `futterbauStandard()` (Z. ~100: Kunstwiese/Dauerwiese immer `intensiv`), `teilgabenFutter()` Z. 813 (`monat = 3 + floor(i*1.1)`). Es gibt in `src/module/empfehlung` und `src/module/felder` keinen Weg, die Intensität zu setzen (`grep intensitaet` leer).
- **Reproduktion:** Feldakte «Im Moos» (Dauerwiese 2,4 ha, Moorboden, im Beispiel nur 2 Schnitte 2026): Vorschlag 5 Gaben à 25 m³ 1:1 = 125 m³/ha, K₂O-Bedarf 390 kg/ha, Gaben «nach dem 4. Schnitt im Juli». Bachwiese (Weide): 6 Gaben, «nach dem 5. Schnitt im August», 4 × 20 kg N Ammonsalpeter (80 kg Dünger/ha).
- **Beleg:** GRUD Modul 9 Tab. 3a/7 stimmen für «intensiv» (5–6 Nutzungen bis 500 m), aber der Betrieb nutzt die Wiese 2×. Die Termine laufen monatlich (März, April, Mai, Juni, Juli), real folgt Schnitt 2–5 im Abstand von ca. 6 Wochen (1. Schnitt Ende April/Mai, 5. im Okt.). «Schnitt» bei einer Weide ist falsch (Beweidung). Moorboden (Humus 8,4 %) wird nicht abgeschwächt (Hinweis nur ab 10 %).
- **Folge:** Ein Berater würde 125 m³ und 390 kg K₂O auf einer 2-Schnitt-Moorwiese nicht akzeptieren (Kali-Überversorgung, Tetaniegefahr, Nitratauswaschung).
- **Vorschlag:** Nutzungsintensität je Feld wählbar (intensiv/mittel/wenig/extensiv) und aus der Zahl erfasster Schnitte vorschlagen; Termine aus Schnittfolge statt «Monat = Gabe»; für Weide «nach der Beweidung».

### O3. Mais: Anbauform nicht erfassbar → Regeln immer in der strengsten Variante
- **Wo:** `src/kern/typen.ts` `Anbau.maisAnbauform` ist definiert, wird aber nirgends gelesen oder gesetzt (`grep maisAnbauform src` nur in typen.ts). `fruchtfolge.ts` Mais-Block rechnet fest «übrige Anbauformen» (max. 2 Jahre, dann 3 Jahre Pause) und `HOECHSTANTEILE` v2.mais mit Abzug ab 40 %.
- **Beleg:** KIP 2026 S. 8–11 (via WebFetch): Maiswiese max. 3 Jahre in Folge dann 2 Jahre Pause (60 %); Untersaat/Mulch-/Streifenfrässaat/Direktsaat: max. 2 Jahre, dann 2 Jahre Pause (50 %).
- **Folge:** Ein Betrieb mit Untersaat-Mais bekommt fälschlich «nicht erlaubt»/rot. Die App erklärt die Annahme im Text, bietet aber keinen Ausweg.
- **Vorschlag:** Feld «Anbauform» beim Anbau Mais anbieten und in `folgePruefen` auswerten. Gleiches für `Anbau.stroh` (GRUD Tab. 13, +20/+10 kg N), auch ungenutzt.

### O4. Fehlermeldung im Behandlungsformular ausserhalb des Bildschirms
- **Wo:** `src/module/stall/ereignisform.ts` Z. 211 (`.st-fehler`), Pflichtfelder Z. ~196 (Diagnose, Medikament).
- **Reproduktion:** Stall → Zora → «Behandlung» → Medikament leeren → «Speichern». Nichts passiert sichtbar. Gemessen: `.st-fehler` Position top = 1029 px bei 844 px Fensterhöhe (unter dem Knopf), es wird nicht gescrollt.
- **Folge:** Bauer tippt wiederholt auf «Speichern», sieht keinen Grund. Betrifft alle Ereignisformulare (gleiche Komponente).
- **Vorschlag:** Fehler beim Fokus scrollen (`scrollIntoView`) oder Feld rot markieren, Text direkt über dem Speichern-Knopf.

### O5. «Tier löschen» entfernt die Tierkennzeichnung aus dem Behandlungsjournal-Export
- **Wo:** `src/module/stall/daten.ts` Z. 15 (`tiere` ohne Gelöschte, `ereignisse` mit), `tierereignis.ts` Z. 190–205 (`nachId.get(e.tierId)` → leer), `kuhkarte.ts` Z. 179.
- **Beleg:** TAMV/BLV-Journal verlangt eindeutige Tierkennzeichnung und 3 Jahre Aufbewahrung (Kantonsanleitung GR «Anleitung Behandlungsjournal und Inventarliste»).
- **Reproduktion (aus Code abgeleitet, nicht per Klick ausgeführt):** Tier mit Behandlung löschen → «Journal exportieren»: Zeilen der Behandlung erscheinen mit leerer Ohrmarke und leerem Namen.
- **Vorschlag:** Tiere mit Behandlungen nicht löschbar (nur «Abgang»), oder Journal aus Tombstones auflösen.

### O6. FR/IT: fest codierter deutscher Text in Empfehlungen
- **Wo:** `src/module/empfehlung/logik/duengtext.ts` Z. 111 und 114 (`', dann '`); `duengung.ts` Z. 354 (`'Herbst'`/`'Frühling'`) und Z. 635 (`'Ackerbau'`/`'Futterbau'`).
- **Reproduktion:** Sprache FR, Feldakte Grossacker/Bachwiese: «de février à mars, **dann** env. 24 m³/ha …». Ähnlich in IT. «Herbst/Frühling» und «Ackerbau/Futterbau» erscheinen in den Begründungstexten (Vorfrucht-Korrektur, Ausnutzung).
- **Vorschlag:** Über `texte.ts` lösen. Siehe auch Z1 (Produktname wird in der Sprache des Erfassens gespeichert).

### O7. Gülle im Winter wird ohne Warnung erfasst
- **Wo:** Erfassen Düngung (`src/module/felder`), Rechtshinweis nur eingeklappt unter «Weitere Hinweise und Rechtsgrundlagen».
- **Reproduktion:** Heute = 2. Dezember: Düngung Rindvieh-Vollgülle 25 m³/ha auf Grossacker und Im Moos, Datum «Heute» → gespeichert, kein Hinweis auf gefrorenen/schneebedeckten Boden oder die kantonale Sperrfrist.
- **Beleg:** ChemRRV Anh. 2.6 Ziff. 3.2.1 (laut BAFU-Kommentar, siehe «Nicht prüfbar») verbietet flüssige Dünger auf gefrorenem/schneebedecktem Boden. Die App kennt die Regel selbst (`rBodenzustand`).
- **Vorschlag:** Beim Speichern von Hof-/Flüssigdünger zwischen Mitte Nov. und Mitte Feb. eine sichtbare Rückfrage/Warnzeile («Boden gefroren oder schneebedeckt? Kantonale Sperrfrist TG prüfen»).

### O8. Italienisch: «semina su sodo» für Mulchsaat ist der falsche Begriff
- **Wo:** `src/module/agronomie/texte.ts` Z. 280 (`maisFolge`), Z. 312 (`anteilMaisHoch`).
- **Beleg:** AGRIDEA-Dokument 1214 IT 2026 (via WebFetch): Direktsaat = «semina diretta», Streifenfrässaat = «a bande fresate / strip-till», **Mulchsaat = «semina a lettiera» / «semina su lettiera»**; «semina su sodo» kommt dort nicht vor. «su sodo» entspricht dem Sinn nach Direktsaat, nicht Mulchsaat; im Regeltext (Anbaupause Mais) ändert das die Bedeutung.
- **Vorschlag:** «con sottosemina, semina su lettiera, a strisce fresate o semina diretta» (Wortlaut der Tabelle 3.1/3.2).

---

## 🟡 Klein

1. **Z1 Produktname in Sprache des Erfassens gespeichert:** `produktName` ist in IndexedDB fest («Rindvieh-Vollgülle»); in FR bleibt die Zeile «Rindvieh-Vollgülle 25 m³/ha · 98 kg N» deutsch, während Demodaten übersetzt werden. Name aus `produkt`-Code ableiten.
2. **«98 kg N» vs. Bilanz 45:** Arbeitsliste zeigt Gesamt-N (97,5), die Bilanz rechnet mit verfügbarem N (43,9). Beschriftung «kg N» unklar («Ntot»/«verfügbar» angeben). Demo-Massnahmen (Gülle 25 m³ «45 kg N», als `n` gespeichert) widersprechen dem (25 m³ unverdünnt = 97,5 kg Gesamt-N).
3. **Beispielhof-Daten widersprüchlich:** Grossacker «Wintergerste + Zwischenfutter» 2026, zugleich Raps-Saat 28. Aug. 2026 auf demselben Feld; Höhenzone «Hügel» (650 m) für Lanzenneunforn (ca. 480 m, Tal); in Dez. zeigt die Feldliste «Wintergerste», obwohl Raps im Boden steht (Anzeige nach Erntejahr 2026).
4. **Tippflächen unter 48 px** (Vorgabe in AGENTEN.md): Segmente in «Mehr» und ÖLN-Jahreswahl 30 px, Formularfelder Stall 40 px, Filter-Chips Stall 34 px, Suchfeld 38 px.
5. **«+»-Knopf überdeckt Datumspille** am Rand der Liste in «Heute» (Bildschirmfoto: «5. Dez.»-Pille bei «Wartefrist Milch: Rosa» halb verdeckt).
6. **Abkalbung «Verlauf»:** Segmente «leichte / mittlere / schwere / KS» sind Adjektive ohne Nomen; besser «leicht / mittel / schwer / Kaiserschnitt».
7. **Kuhkarte Greta:** «Trockenstellen 26. Nov. · vor 6 Tagen» liest sich, als sei das Tier trockengestellt, tatsächlich ist es überfällig (Gruppe «Laktierend», 22,9 kg Milch am 2. Dez.).
8. **Keine Warnung bei langer Güstzeit:** Frieda «500 Tage nach Abkalbung · bereit zur Besamung» ohne Hinweis (Güstzeit > 130 Tage, Quelle im Kommentar von `fristen.ts`).
9. **Vorfrucht Kunstwiese:** Text «10–40 kg N/ha» auch bei 4 Jahren Kunstwiese, GRUD Tab. 13 nennt dort −30/−40; und Raps/Mais nach Kunstwiese als «Gut geeignet» ohne Hinweis auf Schnecken/Mäuse/Drahtwurm (nur Kartoffeln haben die Drahtwurm-Regel). Fachliche Einschätzung, keine Quelle.
10. **Bodenanalyse-Hinweis nennt Magnesium als Pflicht:** Quelle Liebegg (DZV): Pflicht = P, K, pH, Bodenart, Humus; Mg «empfohlen». Text in `felder/texte.ts` und Feldakte («pH, Phosphor, Kalium, Magnesium …») anpassen. Auch die Einschränkung «Parzellen über 1 ha» konnte ich nicht belegen.
11. **LNF-Katalog Lücken:** nicht enthalten 591/592 (Winterraps/Sonnenblumen als nachwachsende Rohstoffe), 541 Tabak; 595/598 («nicht beitragsberechtigt») sind bei «Übrige offene Ackerfläche» zusammen mit beitragsberechtigten 594/597 gelistet; 697 («Übrige Grünfläche») als «Dauerwiese».
12. **FR/IT Feinheiten:** «Lait de Alma» (→ d’Alma), «1 juillet» (→ 1er), IT «probabilmente il 8 dicembre» (→ l’8), Vous/Tu gemischt («Touchez une année», «Votre exploitation» vs «saisis», «Importe»; IT «Tocchi un anno» vs «Pianifica»), «Champs» (Rücklink, Heute) vs «Parcelles» (Titel), IT «Campi»/«Particelle», «Limo» für Lehm (→ «franco/terreno franco»), «Labor» in Bodenprobe unübersetzt, Dezimaltrenner «11.05 ha» (Felder) vs «11,05» (Heute).
13. **Agate-Pfad «agate.ch → TVD → Tierliste»** (Stall-Importtexte, `stall/texte.ts` Z. 297, 693, 1089) konnte ich nicht bestätigen; die Suche lieferte keine Anleitung. Vor Auslieferung bei einem Bauern/AGATE-Support prüfen (Menüpunkt, Exportformat).
14. **Service Worker:** `public/sw.js` precacht nur `./`, Manifest und Icon; JS/CSS werden erst bei der zweiten Ladung gecacht (Seite lädt vor dem SW). Offline-Start direkt nach der ersten Sitzung kann scheitern. Ausserdem `sicherungEinspielen` (kern/speicher.ts Z. 189) validiert die Datensätze nicht und schreibt je Sammlung einzeln; ein beschädigtes File kann halb einspielen und meldet dann nur «Fehler».

---

## Fachliche Stichproben (Ergebnis)

Quellen wurden per WebFetch gelesen (Zusammenfassung der Seite durch ein Modell, kein Seiten-Zählen im Original-PDF; Direktdownload per curl scheitert am Proxy).

| Prüfpunkt | Quelle | Ergebnis |
|---|---|---|
| Fruchtfolge V1 (Getreide 1 J./nach 2 bzw. 3 J. Getreide 1 bzw. 2 J. Pause, Weizen=Dinkel eine Art, Hafer 3, Rüben 3, Kartoffeln 3 / Früh 2, Raps 3, Sonnenblumen 3, Raps↔Sonnenblumen 2, Soja 3, Ackerbohne 3, Eiweisserbse 6, übrige 2 J. Familie) | KIP 2026 S. 8–9 | stimmt mit `fruchtfolge.ts` |
| Mais V1 (übrige Formen: max. 2 Jahre, dann 3 Pause, 2 von 5 Jahren) | KIP S. 8–9 | stimmt für «übrige Anbauformen» (andere Formen nicht umgesetzt, O3) |
| V2 Höchstanteile (66/50/25/Mais 40–60/25/25/25/25/15/25/25/33 %), mind. 4 Kulturen, Kunstwiese max. 6 Jahre, ≥ 10 % je Kultur, > 20 %/30 % zählt 2/3 | KIP S. 10–11 | stimmt |
| GRUD Modul 8 Tab. 9 (Winterweizen 140/63/81/15, Wintergerste 110/64/103/15, Körnermais und Silomais 110/103/235/25, Winterraps 150/69/202/15, Zuckerrüben 100/92/383/70, Kartoffeln 80/120/160, 82/448/20) | GRUD 2017 Modul 8 | stimmt |
| Tab. 13 Kunstwiese −10/−20, −20/−30, −30/−40 (Herbst/Frühling) | GRUD Modul 8 | stimmt; Vorzeichen Körnerleguminosen siehe «Nicht prüfbar» |
| Hofdünger Tab. 6 (Vollgülle 3,9/1,7/7,5/0,61 je m³ unverdünnt; Stapelmist 4,5/3,0/6,1/0,93; Laufstallmist 4,9/2,2/10/0,82) und Tab. 7 (45/55 %, 15/20 %, 20/25 %) | GRUD Modul 4 | stimmt; Verdünnungsformel stimmt |
| Grasland Tab. 1a (159−0,058h; 121−0,046h; 80−0,032h), Tab. 3a (1,1–1,3/0,82/2,7/0,25 usw.), Tab. 7 (30/25/15 kg N je Aufwuchs) | GRUD Modul 9 | stimmt |
| LNF-Codes (40 Codes gegengelesen: 501, 502, 504–508, 510–516, 521–528, 531, 534, 536–538, 543, 544, 548, 556, 557, 559, 569, 572, 575–581, 594–598, 601, 602, 611–613, 616, 617, 697, 701, 717, 735, 851/852/857/858, 921–923, 950, 545, 546, 551) | BLW ID153 2026 Tab. 2 | stimmt; Lücken siehe 🟡 11 |
| Behandlungsjournal-Pflichtangaben (Datum erste/letzte Behandlung, Tier, Grund, Handelsname, Menge, Absetzfrist Milch/Fleisch, Freigabedatum, Herkunft) | Kanton GR «Anleitung Behandlungsjournal» (nennt TAMV) | alle 8 Punkte vorhanden und im CSV-Export |
| Wartefrist «bis und mit» = letzte Behandlung + n Tage, Freigabe am Folgetag | Konvention (Beispiel GR-Vorlage 10.6. → 16.6.) | im Test korrekt: Behandlung 2. Dez., 3 Tage Milch → «bis und mit 5. Dez.» |
| Tragzeiten BS/OB 290, HO 279, RH 280, SI 287, JE 282 Tage; Trockenstellen 56 Tage; Trächtigkeitsuntersuchung 35 Tage | Plausibilität (Rasse-Durchschnitte, Swissgenetics-Angaben im Code-Kommentar) | plausibel, nicht gegen Primärquelle geprüft |

Plausibilität Beispielhof: Düngervorschläge Grossacker (Raps: 2 Gaben, 30 m³ + 50 kg N) sind für einen Berater nachvollziehbar (Gabengrenzen eingehalten). Auffällig: O1, O2, 🟡 9.

## Bedienung (Handy 390 px)

Durchgespielt: Einrichtung → Beispielhof → Heute → Felder → Feldakte (7 Felder) → «+» Feldarbeit (Düngung auf 2 Feldern, Pflanzenschutz-Formular geöffnet) → Rückgängig → ÖLN → Stall → Kuhkarte → Behandlung (mit Wartefrist), Abkalbung mit Kalb, Rückgängig der Abkalbung (Kalb und Laktationsnummer werden korrekt zurückgenommen) → Milch erfassen → Mehr. Konsole: keine Fehler (ausser blockierte geo.admin-Anfragen).
Rückgängig bei Düngung auf 2 Feldern: Massnahmen 15 → 17 → 15 (stimmt). Ungültige Routen (`#/feld/xyz`, `#/tier/xyz`, `#/gibtsnicht`) enden sauber; ohne Betrieb leitet alles auf die Einrichtung.

## Technik

- `npm run build`, `npm test` (347 Tests), `npx tsc --noEmit`: grün. Cesium-Chunk 5 MB (gzip 1,4 MB).
- `vite preview`: Start, Service Worker aktiv, Seitenwechsel und Offline-Neuladen (nach zweiter Ladung) funktionieren; relative Pfade und `./cesium` ok.
- Last: 105 Felder und 175 Tiere (420 Milch-/52 Ereigniszeilen vervielfacht): Heute, Felder, ÖLN, Stall je ca. 0,6 s, keine Fehler.
- Fest codierter sichtbarer Text ausserhalb `texte.ts`: O6; sonst nur Konsolenmeldungen, Fehlertexte in `validieren.ts` (Entwicklerwerkzeug) und Quellenverweise (`quellen.ts`, nur Deutsch).
- Datenverlust: R1, O5, 🟡 14 (Import). Löschen von Feld/Tier läuft mit Tombstone und «Rückgängig» (Tier getestet).

## Was gut ist

- Konsequente Quellenangaben mit `unsicher`-Kennzeichnung und ehrliche `docs/QUELLEN.md`; Regeln stimmen in allen Stichproben.
- «Rückgängig» per Toast funktioniert über mehrere Felder und bei Abkalbung mit Kalb.
- Heute-Seite ist für den Alltag brauchbar (Wartefristen, Brunst, Trockenstellen, Trächtigkeitskontrolle) und rechnet korrekt «bis und mit».
- Behandlungsformular merkt sich Medikament, Menge, Wartefristen vom letzten Mal; Journal-CSV enthält alle Pflichtangaben.
- Robustes Verhalten ohne Betrieb und bei fehlenden Datensätzen; gute Ladezeiten bei 100+ Feldern.
- FR/IT sind insgesamt gut und mehrheitlich schweizerisch («délai d’attente», «termine d’attesa», «zone de production»).

## Nicht prüfbar (ehrlich)

- Original-PDFs Seite für Seite: nur Modell-Zusammenfassungen per WebFetch; Zahlen wurden an vielen Stellen übereinstimmend gelesen, aber nicht visuell gezählt.
- **GRUD Tab. 13 Körnerleguminosen:** Mein Textauszug zeigte «+40 bis +60», der Code rechnet −50/−30/−10 (Gutschrift N). Agronomisch ist ein Abzug plausibel; Vorzeichen im Original prüfen (S. 8/24).
- ChemRRV Anh. 2.6 im Wortlaut (Fedlex), kantonale Sperrfristen Thurgau, Schleppschlauch-/Einarbeitungsregel («bis 18 % Hangneigung», 4 Stunden): nicht gegen Rechtstext geprüft.
- Bodenanalyse-Pflicht (Parzellen über 1 ha, Ausnahmen): nur teilweise belegt (🟡 10).
- Tragzeit-Tabelle und Fristen Stall: nur Plausibilität, keine Primärquelle gelesen. Biestmilch-Regel (Milch erst ab dem 5. Tag nach Abkalbung abliefern) und Absetzfristen in Stunden (z. B. «Milch 84 h») sind nicht abgebildet; ob das für den Betrieb relevant ist, mit Tierarzt/Milchkäufer klären.
- IP-SUISSE-Richtlinien 2026 (App nutzt Version 21.06 von 2023), Bio-Suisse-Teile.
- 3D-Karte und Feldgrenzen (geo.admin.ch blockiert), echte Handy-Geräte (Safari/iOS, Handschuh-Bedienung, Sonnenlicht-Modus nur als Einstellung gesehen, nicht im Freien), Melkstand-/Agate-Importdateien echter Betriebe.
- Dunkelmodus und Sonnenlicht-Modus wurden nur als Optionen in «Mehr» gesehen, nicht Seite für Seite durchgeklickt.
