# Modul «karte»

Tab «Hof» (CesiumJS, Route `hof`), Route `einrichten` (neuer Betrieb), Befehl `karte-zeigen`.

Dateien: `index.ts` (Anmeldung), `hof.ts` (Tab), `einrichten.ts` (Einrichtung), `viewer.ts` (Cesium-Hülle, dynamischer Import),
`blw.ts` (geo.admin.ch-URLs, Antworten, Typ-/Kulturableitung, Netzzugriff mit Zeitlimit), `geometrie.ts`, `hofdaten.ts`, `texte.ts`, `karte.css`.

## API-Annahmen (im Browser prüfen, die Entwicklungsumgebung erreicht geo.admin.ch nicht)

- **SearchServer** `api/SearchServer?searchText&type=locations&sr=4326&limit=8`: `results[].attrs.{label,lat,lon,origin}`; Label enthält `<b>`-Tags. PLZ/Ort werden per Regex vom Ende des Labels gelesen. Kanton/Gemeinde stehen nicht im Label.
- **identify** `api/MapServer/identify` (laut docs.geo.admin.ch): `geometryType=esriGeometryEnvelope`, `tolerance=0`, `limit` höchstens 200, `offset` zum Blättern (hier bis 8 Seiten), `geometryFormat=geojson`, `sr=4326`. Antwort: `results[]` mit `featureId`, `geometry` (GeoJSON) und `properties` (bei Esri-JSON `attributes`/`rings`; beides wird gelesen). Die Form der Antwort ist aus der Dokumentation abgeleitet, Fixtures unter `tests/fixtures/karte/`.
- **bezugsjahr** liefert die Ebene laut Metadaten als Zahl wie `20250101`; wird zu 2025 normalisiert.
- **find** `ech/MapServer/find?layer=…&searchField=bur_nr&searchText=…&contains=false`: ob `bur_nr` durchsuchbar ist, steht nicht in der Dokumentation. Schlägt es fehl, wird nur unter den geladenen Flächen gefiltert. Fehlt `bur_nr` in der find-Antwort, werden alle Treffer gewählt.
- **Gemeinde/Kanton**: best effort über `ch.swisstopo.swissboundaries3d-gemeinde-flaeche.fill` (Attribute `gemname`, `kanton` angenommen). Sonst Gemeinde = Ort, Kanton leer.
- **WMTS BLW-Ebene** `ch.blw.landwirtschaftliche-nutzungsflaechen` ist in `EPSG/3857/1.0.0/WMTSCapabilities.xml` vorhanden: `image/png`, Zeit `current`, Kachel-URL `…/default/current/3857/{z}/{x}/{y}.png` (geprüft). Standardmässig aus; Anzeige im Browser prüfen (Zoomstufen).
- Gelände, SWISSIMAGE, Landeskarte, swissBUILDINGS3D nach Auftrag; Ladefehler von Gelände und Gebäuden werden still abgefangen.

## Verhalten

- Kultur auf der Karte: Hauptkultur des laufenden Jahres, sonst die zuletzt erfasste aus einem früheren Jahr (Info-Blatt zeigt das Jahr). Grund: Die BLW-Ebene hat Bezugsjahr 2025, Anbau wird für das Bezugsjahr angelegt.
- Kultur aus BLW: zuerst `kulturZuLnfCode()` (LNF-Codes im Katalog sind noch leer), dann Stichwörter im Text `nutzung_de`. Typ: Kategorie der Kultur, sonst Stichwörter (Spezial, BFF, Dauergrünland, Acker, sonst `andere`). Diese Zuordnung ist nicht gegen die offizielle Codeliste geprüft.
- Einrichtung: Karte zum Antippen oder Liste (nächste 150 Flächen); ohne WebGL oder bei Kartenfehler automatisch Liste. «Ohne Karte weiter» legt den Betrieb ohne Felder an.
- Benachbarte Teilflächen werden nicht zusammengeführt.
