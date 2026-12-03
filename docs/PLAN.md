# Hofblick – Plan

Digitaler Bauernhof in 3D: Felder, Fruchtfolge, Düngung, Stall und Kühe in einer App.
Erster Betrieb: Reutershaus 2, 8506 Lanzenneunforn (Gemeinde Herdern TG), IP-Suisse.

Stand: 2. Dezember 2026 · Version 1.0

---

## 1. Ziel in einem Satz

Ein Bauer öffnet die App auf dem Handy, sieht seinen Hof in 3D, tippt ein Feld an, erfasst in
wenigen Sekunden, was er gemacht hat, und bekommt nachvollziehbare Vorschläge, was als Nächstes
kommt: Kultur, Dünger, Arbeiten. Im Stall genauso für jede Kuh.

## 2. Grundsätze

1. **Einfach vor vollständig.** Jede häufige Erfassung in höchstens 3–4 Tippern. Grosse Knöpfe,
   die man auch mit Handschuhen trifft. Funktioniert auch ohne Netz auf dem Feld.
2. **Empfehlungen sind begründet.** Jede Empfehlung zeigt «Warum?» und die Quelle (z. B. GRUD
   Kap. 8, KIP-Richtlinien 2026). Die App ersetzt weder den offiziellen ÖLN-Nachweis noch die
   Suisse-Bilanz noch die Beratung.
3. **Regeln sind Daten, nicht Code.** Fruchtfolge- und Düngungsregeln liegen als Tabellen vor
   und lassen sich jährlich nachführen. Das Label (ÖLN, IP-Suisse, Bio Suisse) lässt sich pro
   Betrieb umschalten.
4. **Lokal zuerst.** Alles läuft im Browser und wird auf dem Gerät gespeichert. Die gemeinsame
   Datenbank (Supabase, wie bei Chuchi) wird später dazugeschaltet, ohne Umbau.
5. **Mehrsprachig von Anfang an.** Deutsch zuerst, Französisch und Italienisch umschaltbar.
   Kein Text steht fest im Code.
6. **Mandantenfähig.** Alles hängt an einem «Betrieb». So kann die App später auch andere Höfe
   bedienen.

## 3. Datenquellen

| Was | Quelle | Zugang | Bemerkung |
|---|---|---|---|
| Adresse → Koordinate | geo.admin.ch SearchServer (`api3.geo.admin.ch/rest/services/api/SearchServer`) | offen, CORS | Reutershaus 2 → E 2 710 370 / N 1 276 425 (LV95) |
| Feldflächen (Nutzungsflächen) | BLW-Ebene `ch.blw.landwirtschaftliche-nutzungsflaechen` über `api3.geo.admin.ch` (identify/find) und WMTS | offen, Quellenangabe Pflicht | Felder: `nutzung_de/fr/it`, `lnf_code`, `flaeche_m2`, `bur_nr`, `bezugsjahr`, `nutzungsidentifikator`. Jährliche Nachführung |
| Feldflächen (Kanton, Rückfall) | geodienste.ch `lwb_nutzungsflaechen_v2_0_0` / WFS Kanton TG | teils mit Login | nur falls die BLW-Ebene etwas nicht liefert |
| Gelände 3D | swisstopo Terrain (`3d.geo.admin.ch/ch.swisstopo.terrain.3d/v1/`) | offen | Quantized Mesh, direkt für CesiumJS |
| Luftbild | SWISSIMAGE WMTS (`wmts.geo.admin.ch`) | offen | |
| Gebäude 3D (Stall, Haus) | swissBUILDINGS3D 3D Tiles (`3d.geo.admin.ch/ch.swisstopo.swissbuildings3d.3d/v1/tileset.json`) | offen | Stall wird antippbar |
| Tiere | Agate / TVD: Export der Tierliste (CSV) | nur eigene Daten | Import mit Spaltenzuordnung, keine direkte Schnittstelle in Phase 1 |
| Milch | Melkstand-Export (CSV) und Milchkontrolle des Zuchtverbands | nur eigene Daten | Hersteller noch offen, deshalb frei zuordenbarer CSV-Import |
| Fruchtfolge | KIP-Richtlinien ÖLN 2026 (Variante 1 «Anbaupausen», Variante 2 «Anzahl Kulturen und Flächenanteile»), IP-Suisse-Richtlinien, Bio-Suisse-Richtlinien Teil V | öffentlich | |
| Düngung | Agroscope GRUD (Grundlagen für die Düngung landwirtschaftlicher Kulturen in der Schweiz) | öffentlich | Normen N/P/K/Mg pro Kultur, Korrektur über Bodenprobe |
| Pflanzenschutz | BLW-Pflanzenschutzmittelverzeichnis (W-Nummer) | öffentlich | Phase 3: Auswahlliste, Wartefristen |

Wichtig: Der Server der Entwicklungsumgebung erreicht diese Dienste nicht. Die App ruft sie im
Browser des Benutzers ab. Für Tests gibt es Beispieldateien (`tests/fixtures/`).

## 4. Technik

Gleiche Bauart wie Chuchi, damit du alles gleich betreiben kannst:

- **Vite + TypeScript, ohne UI-Framework.** Schlanke Ansichten mit eigenen Bausteinen.
- **CesiumJS** für die 3D-Karte (dieselbe Technik wie die 3D-Ansicht von map.geo.admin.ch).
  Umschalter 3D/2D für ältere Handys.
- **IndexedDB** als lokaler Speicher. localStorage reicht für Hofdaten über viele Jahre nicht.
- **PWA**: installierbar, offline nutzbar, Kartenkacheln werden zwischengespeichert.
- **GitHub Pages** mit den Abläufen *Validate* und *Deploy* wie bei Chuchi.
- **Supabase (Phase 4)**: Postgres mit Row Level Security, Login per E-Mail-Code, Betrieb mit
  Mitgliedern und Rollen (Betriebsleiter, Mitarbeiter, Berater nur lesend).
- **Vitest** für die Logik, besonders für die Empfehlungsregeln.

### Ordnerstruktur

```
src/
  kern/          Typen, Speicher (IndexedDB), IDs, Datum, Einheiten, Ereignisbus
  i18n/          de/ fr/ it/ – Texte pro Modul, Sprachumschalter
  ui/            Grundbausteine: Seite, Liste, Blatt (Bottom Sheet), Formular, Toast, Icons
  module/
    karte/       3D-Karte, Ebenen, Feldimport, Feldauswahl
    felder/      Feldliste, Feldakte, Anbau pro Jahr, Massnahmen erfassen
    agronomie/   Regeldaten (Kulturen, Fruchtfolge, GRUD) und reine Rechenfunktionen
    empfehlung/  Empfehlungen anzeigen (nächste Kultur, Düngeplan, Arbeiten)
    stall/       Tiere, Ereignisse, Milch, Behandlungsjournal, Importe
    heute/       Startseite «Heute»: fällige Arbeiten aus allen Modulen
    einstellungen/ Betrieb, Label, Sprache, Export/Import, später Sync
  main.ts        startet App, Router, Modul-Registry
tests/           Vitest, Fixtures
docs/            Plan, Datenmodell, Quellen
```

Jedes Modul meldet seine Ansichten und Tabs über `src/module/<name>/index.ts` an. Nur dort
berührt ein Modul die gemeinsame App. So können mehrere Agenten gleichzeitig arbeiten, ohne
sich in die Quere zu kommen.

## 5. Datenmodell

Alle Datensätze haben: `id` (UUID), `betriebId`, `erstellt`, `geaendert` (ms), `geloescht`
(Grabstein statt Löschen, wie bei Chuchi, damit die spätere Synchronisierung sauber geht).

### Betrieb und Felder

- **Betrieb**: Name, Adresse, Koordinate, Kanton, Gemeinde, BUR-Nr, TVD-Betriebsnummer,
  Label (`oeln` | `ip-suisse` | `bio-suisse`), ÖLN-Fruchtfolgevariante (1 oder 2), Sprache,
  Höhenzone (Tal, Hügel, Berg I–IV).
- **Feld (Parzelle)**: Name, Geometrie (GeoJSON, WGS84), Fläche in Aren, Herkunft (`blw` |
  `gezeichnet` | `import`), BLW-Kennung und Bezugsjahr, Bodenart, Gründigkeit, Hangneigung,
  Bemerkungen, aktiv/inaktiv, Farbe aus der aktuellen Kultur.
- **Anbau**: Feld, Erntejahr, Kultur (Code aus dem Kulturkatalog, verknüpft mit dem BLW-LNF-Code),
  Art (`haupt` | `zwischenfutter` | `gruenduengung`), Sorte, Saatdatum, Erntedatum, Ertrag
  (dt/ha), Zielertrag, Label-Programm (z. B. IP-Suisse Extenso).
- **Massnahme**: Feld(er), Anbau, Datum, Typ, Details je Typ, Person, Notiz, Foto.
  Typen: Bodenbearbeitung, Saat, Düngung, Pflanzenschutz, Pflege (z. B. Striegeln),
  Schnitt/Ernte, Beweidung, Bodenprobe, Notiz.
  - Düngung: Produkt (Hofdünger oder Handelsdünger aus Katalog), Menge und Einheit
    (m³/ha, t/ha, kg/ha), daraus automatisch kg N/P₂O₅/K₂O/Mg pro ha.
  - Pflanzenschutz: Mittel, W-Nummer, Aufwandmenge, Indikation, Wartefrist.
  - Ernte: Menge, Feuchte, Ertrag pro ha.
- **Bodenprobe**: Datum, Labor, pH, Humus, Ton, P, K, Mg, Versorgungsklassen A–E.

### Stall

- **Tier**: Ohrmarke/TVD-Nummer (CH …), Name, Geschlecht, Rasse, Geburtsdatum, Mutter, Vater
  (Stier), Herdebuch-Nr, Gruppe (Laktierend, Galt, Rind, Kalb, Stier), Status (aktiv/Abgang),
  Zugang/Abgang mit Datum und Grund, Foto.
- **Tierereignis**: Tier, Datum, Typ, Details. Typen: Brunst, Besamung (Stier, Besamer),
  Trächtigkeitsuntersuchung, Abkalbung (Kalb, Verlauf), Trockenstellen, Behandlung,
  Klauenpflege, Gewicht, Weidegang, Zugang, Abgang, Notiz.
- **Behandlung** (gesetzliches Behandlungsjournal): Diagnose, Tierarzneimittel, Menge,
  Anwendung, Tierarzt, Wartefrist Milch und Fleisch bis Datum.
- **Milch**: Tier, Datum, Menge kg, optional Fett, Eiweiss, Zellzahl, Quelle (Melkstand,
  Milchkontrolle, Hand).
- **Hofdünger-Lager**: Güllegrube, Mistplatz: Volumen, Füllstand, Nährstoffgehalte. Phase 3:
  Anfall aus dem Tierbestand berechnet, Ausbringung bucht das Lager ab.

Das ausführliche Datenmodell steht in `src/kern/typen.ts` und gilt für alle Agenten.

## 6. Empfehlungen

Alle Empfehlungsfunktionen sind reine Funktionen (Eingabe: Felddaten und Regeltabellen,
Ausgabe: Vorschläge mit Begründung und Quelle). Sie sind vollständig getestet.

### 6.1 Nächste Kultur (Fruchtfolge)

Für jedes Ackerfeld wird jede mögliche Kultur bewertet:

1. **Harte Regeln** (Ausschluss, rot): Anbaupausen nach ÖLN-Variante 1 bzw. Höchstanteile nach
   Variante 2, strengere Regeln des gewählten Labels (IP-Suisse, Bio Suisse).
2. **Fachliche Regeln** (Abzug, orange): Krankheitsrisiken, z. B. Weizen nach Mais (Fusarium,
   Mykotoxine), Getreide nach Getreide (Fusskrankheiten), Raps und Kreuzblütler (Kohlhernie),
   Kartoffeln (Nematoden).
3. **Vorfruchtwert** (Plus, grün): z. B. Weizen nach Kunstwiese, Körnerleguminosen oder Raps.
4. **Betrieb**: Futterbedarf des Viehs (Mais, Kunstwiese), Winterbegrünung, Erosionsrisiko
   bei Hanglage.

Ausgabe: Rangliste «Gut geeignet / Möglich / Nicht erlaubt», jeweils mit Begründung.
Zusätzlich der **ÖLN-Check über den ganzen Betrieb** (Vorbild: Barto) mit Ampel pro Feld.

### 6.2 Düngeplan

1. Norm aus GRUD für Kultur und erwarteten Ertrag (Korrektur bei höherem oder tieferem Ertrag).
2. Korrektur P, K, Mg nach Versorgungsklasse der Bodenprobe.
3. N-Korrektur: Vorfrucht (z. B. nach Kunstwiese oder Leguminosen), Humus, Hofdüngereinsatz.
4. Bereits ausgebracht (aus den Massnahmen) abziehen → **Restbedarf**.
5. Vorschlag zuerst mit eigenem Hofdünger (m³ Gülle oder t Mist), dann mit Handelsdünger.
   Bei Bio nur zugelassene Dünger.
6. Hinweise: Sperrfristen und Verbote (z. B. keine Gülle auf gefrorenen, schneebedeckten oder
   wassergesättigten Boden), Teilgaben bei Stickstoff.

### 6.3 Arbeiten und Termine («Heute»)

- Feld: Kulturkalender (Saatfenster, Düngetermine, Erntezeit) pro Kultur und Höhenzone.
- Stall: Besamung fällig (Brunst + 21 Tage), Trächtigkeitsuntersuchung, Trockenstellen
  (ca. 60 Tage vor Abkalbung), erwartete Abkalbung (Besamung + 290 Tage, je nach Rasse),
  Klauenpflege, laufende Wartefristen («Milch von Kuh Bella bis 4.12. nicht abliefern»).

## 7. Bedienung (GUI)

Vorbilder: Barto (Feldkalender, ÖLN-Check), Farmdok (Erfassung in wenigen Tippern, mehrere
Felder auf einmal), 365FarmNet (Karte als Startpunkt), Herdenmanager der Zuchtverbände
(Kuhkarte, Brunstkalender), Apple Human Interface Guidelines (wie Chuchi).

### Navigation

Unten fünf Tabs (auf Tablet und PC als Seitenleiste):

1. **Heute**: Was ist fällig? Wetterhinweis, offene Wartefristen, Vorschläge.
2. **Hof**: 3D-Karte mit Feldern in Kulturfarben, Stall antippbar.
3. **Felder**: Liste mit Suche, Gruppen (Acker, Wiese, Weide), Feldakte.
4. **Stall**: Herdenliste, Gruppen, Kuhkarte.
5. **Mehr**: Betrieb, Label, Sprache, Import/Export, Hilfe.

### Bedienregeln

- Ein runder **«+»-Knopf** auf jeder Seite: «Was hast du gemacht?» → Feld(er) oder Tier(e)
  wählen → Tätigkeit → Menge. Die zuletzt verwendeten Werte sind schon ausgefüllt.
- **Mehrere Felder auf einmal** auswählen (Karte oder Liste), z. B. Gülle auf drei Wiesen.
- **Rückgängig** statt «Bist du sicher?»-Dialogen.
- Tippflächen mindestens 48 × 48 px, Schrift mindestens 17 px, starker Kontrast,
  Modus «Sonnenlicht» mit extra hohem Kontrast, Hell- und Dunkelmodus.
- Zahlenfelder mit Einheit und Umrechnung (pro ha ↔ pro Feld).
- Jede Kultur hat überall dieselbe Farbe. Legende auf der Karte.
- Leere Zustände erklären, was zu tun ist («Noch keine Felder. Felder von der Karte übernehmen»).
- Offline: Erfassung geht immer, ein kleiner Punkt zeigt «nicht synchronisiert».

### Einstieg für einen neuen Betrieb (Onboarding)

1. Sprache wählen.
2. Adresse eingeben → Karte fliegt zum Hof.
3. Felder antippen, die dir gehören (oder BUR-Nr eingeben → alle Felder auf einmal).
   Namen vergeben (z. B. «Hinter dem Stall»).
4. Label wählen (ÖLN, IP-Suisse, Bio Suisse).
5. Optional: Kulturen der letzten Jahre nachtragen, Tierliste aus Agate importieren.

## 8. Phasen

| Phase | Inhalt | Ergebnis |
|---|---|---|
| **0 Gerüst** | Repo, Typen, Speicher, i18n, Navigation, Design, CI | App startet, leere Tabs |
| **1 Felder** | 3D-Karte, Feldimport, Feldakte, Anbau und Massnahmen erfassen, Regelwerk Fruchtfolge und Düngung | Felder erfassen und Vorschläge sehen |
| **2 Stall + Empfehlungen** | Tiere, Ereignisse, Milch, Behandlungsjournal, Agate- und Melkstand-Import, Empfehlungen in der Oberfläche, «Heute» | ganzer Hof in der App |
| **3 Feinschliff** | FR/IT, Demo-Hof, unabhängige Prüfung, Hofdünger-Lager, Pflanzenschutzmittel-Liste | erste Version für dich |
| **4 Gemeinsam** | Supabase-Sync, mehrere Betriebe und Rollen, Export für Berater, grobe Suisse-Bilanz | auch für andere Höfe |

## 9. Aufteilung auf Agenten

| Agent | Modell | Aufgabe | Runde |
|---|---|---|---|
| Architekt (ich) | Opus | Plan, Gerüst, Typen, Speicher, Registry, Integration, Abnahme | 0 und laufend |
| Karte | Sonnet | CesiumJS, swisstopo-Ebenen, Einrichtung (Adresse → Felder übernehmen), Kulturfarben | 1 |
| Felder | Sonnet | Feldliste, Feldakte, Anbau pro Jahr, Massnahmen erfassen (Mehrfachauswahl) | 1 |
| Agronomie | Sonnet | Recherche KIP 2026, IP-Suisse, Bio Suisse, GRUD → Regeltabellen und Rechenfunktionen mit Tests und Quellen | 1 |
| Mehr und Heute | Haiku | Einstellungen (Betrieb, Sprache, Darstellung, Sicherung), Grundgerüst der Startseite «Heute» | 1 |
| Stall | Sonnet | Herde, Kuhkarte, Ereignisse, Behandlungsjournal, Milch, CSV-Importe | 2 |
| Empfehlungen und Heute | Sonnet | Fruchtfolge- und Düngevorschläge in der Oberfläche, ÖLN-Check, Startseite «Heute» | 2 |
| Übersetzung | Haiku | Texte FR und IT, Fachbegriffe nach offizieller BLW-Terminologie | 3 |
| Demo-Hof | Haiku | Beispieldaten (Felder, 6 Jahre Fruchtfolge, 25 Kühe) für Tests und Vorführung | 3 |
| Prüfer | Sonnet (frisch, ohne Vorwissen) | prüft Regeln gegen Quellen, testet die App, meldet Fehler | 3 |

Regeln für alle Agenten: nur im eigenen Modulordner arbeiten, gemeinsame Typen nicht ändern
(Änderungswünsche an den Architekten melden), Texte nur über i18n, Tests für Logik, `npm run
build` muss grün sein.

## 10. Offene Punkte

1. **Melkstand-Hersteller** (DeLaval, GEA, Lely, …)? Bis dahin: CSV-Import mit freier Zuordnung.
2. **Zuchtverband** (Braunvieh Schweiz, swissherdbook, Holstein Switzerland)? Für den Import der
   Milchkontrolle und der Abstammung.
3. **GitHub-Repo**: Name z. B. `schnre/hofblick`. Bitte anlegen, dann pushe ich.
4. **BUR-Nummer** deines Betriebs: Damit können wir alle Felder auf einmal übernehmen.
5. Supabase einrichten, sobald Phase 4 ansteht (Anleitung kommt wie bei Chuchi).
