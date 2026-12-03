# Regeln für alle Agenten

Lies zuerst `docs/PLAN.md` (Ziel, Datenmodell, Bedienung) und diese Datei.

## Arbeitsweise

- **Nur im eigenen Modulordner arbeiten** (`src/module/<dein-modul>/`) und eigene Tests unter
  `tests/<dein-modul>/` bzw. `tests/fixtures/<dein-modul>/`. Ausnahmen stehen in deinem Auftrag.
- **Nicht ändern**: `src/kern/*`, `src/app/*`, `src/ui/*`, `src/i18n/index.ts`, `src/i18n/kern.ts`,
  `src/main.ts`, `src/module/index.ts`, `package.json`. Brauchst du dort etwas, schreib es in
  deinen Abschlussbericht unter «Wünsche an den Architekten» und behilf dich lokal (z. B. eigene
  Hilfsfunktion im Modul, eigene CSS-Datei im Modul).
- **Keine neuen npm-Pakete** ohne Rückfrage (Ausnahme im Auftrag genannt).
- Arbeite auf deinem Git-Branch und **committe am Schluss** mit einer klaren Nachricht.
- Am Ende muss `npm run build` und `npm test` grün sein.

## Bausteine, die es schon gibt

- **Daten**: `sammlung('felder' | 'anbau' | 'massnahmen' | 'bodenproben' | 'tiere' | 'tierereignisse' |
  'milch' | 'lager' | 'betriebe')` aus `src/kern/speicher.ts`. `beobachten(name, fn)` für
  Live-Aktualisierung. Typen in `src/kern/typen.ts`. Gelöscht wird mit Grabstein, «Rückgängig»
  über `wiederherstellen(id)`.
- **Aktiver Betrieb**: `aktiverBetriebId()`, Geräteeinstellungen, `zuletztLesen/zuletztMerken`
  (vorausgefüllte Formulare) in `src/kern/betrieb.ts`.
- **Datum/Einheiten**: `src/kern/datum.ts` (`heute()`, `plusTage`, `datumAnzeigen`),
  `src/kern/einheiten.ts` (`flaecheText`, `zahl`, `proFeld`, `proHa`).
- **Texte**: eigene Datei `src/module/<modul>/texte.ts` mit `texte('<modul>', { de, fr: {}, it: {} })`.
  Nur Deutsch schreiben, FR/IT leer lassen (macht der Übersetzungs-Agent). **Kein sichtbarer Text
  fest im Code.** Kulturnamen etc. sind mehrsprachig im Katalog → `mehrsprachig(k.name)`.
- **UI** (`src/ui/`): `h()` statt Framework (`dom.ts`), `seite()`, `gruppe()`, `segmente()`,
  `schalter()`, `stepper()`, `suchfeld()`, `leer()` (`seite.ts`), `blattOeffnen()`, `aktionen()`
  (`blatt.ts`), `toast(text, {text, fn})` für Rückgängig (`toast.ts`), `icon(name)` (`icons.ts`).
  CSS-Klassen in `src/ui/styles.css`: `.gruppe`, `.zeile`, `.zeile-knopf`, `.zeile-text`,
  `.zeile-titel`, `.zeile-unter`, `.feld-zeile` (Formularzeile), `.knopf-primaer`,
  `.knopf-sekundaer`, `.chip`, `.pille.gruen|gelb|rot|grau`, `.kultur-punkt` (mit `style="--kultur:#hex"`),
  `.vollbild`. Eigene Styles in `src/module/<modul>/<modul>.css` (im Modul importieren).
- **Registry** (`src/app/registry.ts`): in `src/module/<modul>/index.ts` mit `modulRegistrieren({ tabs,
  routen, plusAktionen, heute })` anmelden. Zusammenarbeit über `befehlAnbieten/befehl` und
  `abschnittRegistrieren/abschnitteEinfuegen` (Liste der bekannten Namen steht in der Datei).
  Navigation: `navigieren('feld', id)` → `#/feld/<id>`.
- **Agronomie** (Regeln, Kulturen, Dünger): nur über `src/module/agronomie/index.ts` importieren.

## Bedienung (verbindlich)

- Häufige Erfassungen in höchstens 3–4 Tippern. Zuletzt verwendete Werte vorausfüllen.
- Tippflächen ≥ 48 px, Schrift ≥ 15 px (Fliesstext 17 px). Kein Hover-only.
- «Rückgängig» per Toast statt Bestätigungsdialog. Ausnahme: Löschen eines ganzen Felds/Tiers
  mit allen Einträgen → `aktionen()` mit `gefahr: true`.
- Leere Zustände mit `leer(emoji, titel, text, knopf)` – sagen, was zu tun ist.
- Hell/Dunkel und Kontrast «hoch» müssen funktionieren (nur CSS-Variablen verwenden, keine festen Farben
  ausser Kulturfarben).
- Mehrere Datensätze auf einmal bearbeiten, wo es Sinn ergibt (mehrere Felder, mehrere Tiere).
- Zahlen mit Einheit, Schweizer Format (`zahl()`), Datum mit `datumAnzeigen()`.

## Sichtkontrolle

Entwicklungsserver starten (`npx vite --port 5173 &`), dann
`python3 scripts/bildschirmfoto.py '#/felder' /tmp/x.png` (Handy) bzw. mit `--breit`.
Mit `--js "..."` kannst du vorher Daten setzen. Schau dir deine Ansichten an, bevor du fertig bist.

**Netz**: Die Entwicklungsumgebung erreicht geo.admin.ch, swisstopo usw. nicht (nur npm und GitHub).
Code gegen dokumentierte Schnittstellen schreiben, mit Beispieldaten in `tests/fixtures/` testen.
Recherche im Web ist mit WebSearch/WebFetch möglich.

## Abschlussbericht (deine letzte Antwort)

1. Was gebaut wurde (Dateien, Routen, öffentliche Funktionen).
2. Was getestet wurde und wie.
3. Was offen oder unsicher ist (ehrlich, besonders bei Fachwerten).
4. Wünsche an den Architekten.
5. Branch-Name und letzter Commit.
