# Quellen des Moduls «agronomie»

Abrufdatum aller Quellen: 2. Dezember 2026. Die Dokumente wurden über WebFetch gelesen (Textauszug mit maschineller Zusammenfassung,
das Original-PDF war aus der Entwicklungsumgebung nicht direkt ladbar). Zahlen wurden, wo möglich, über zwei Abrufe oder interne
Plausibilität (z. B. P ↔ P₂O₅ ↔ K₂O-Umrechnung) gegengeprüft. **Vor dem produktiven Einsatz bitte Stichproben gegen die Original-PDFs.**
Im Code stehen die Kurzverweise in `src/module/agronomie/quellen.ts`.

## Quellenverzeichnis

| Nr. | Titel | Herausgeber | Ausgabe | URL | Verwendung |
|---|---|---|---|---|---|
| Q1 | Modell Landwirtschaftliche Kulturflächen ID153 | BLW | Bezugsjahr 2026, Tab. 2 | https://www.blw.admin.ch/dam/de/sd-web/iXtOlVQkhfsJ/Modell_Landwirtschaftliche_Kulturfl%C3%A4chen_ID153_Bezugsjahr_2026.pdf | LNF-Codes der Kulturen (`kulturen.ts`); Dez. 2026 nachgeführt: 541 Tabak, 591/592 nachwachsende Rohstoffe (Winterraps/Sonnenblumen), 594/595 regionale BFF auf offener Ackerfläche (595 nicht beitragsberechtigt), 597/598 «Übrige offene Ackerfläche» (598 nicht beitragsberechtigt), 697 «Übrige Grünfläche» |
| Q2 | KIP-Richtlinien ÖLN | AGRIDEA | 13. Aufl., Januar 2026 | https://www.ag.ch/media/kanton-aargau/dfr/dokumente/landwirtschaft/direktzahlungen-beitraege/beitragsvoraussetzungen/kip-richtlinien-2026.pdf (zweite Kopie: https://agricon.ch/wp-content/uploads/2026/01/KIP-Richtlinien-2026.pdf) | Fruchtfolge V1 (S. 8–9) und V2 (S. 10–11), Schwelle > 3 ha offene Ackerfläche, Kunstwiese max. 6 Jahre (S. 10), Bodenbedeckung/Erosion (S. 13–14), Düngung (S. 15–18), BFF 7 % (S. 31) |
| Q3 | GRUD 2017: Grundlagen für die Düngung landwirtschaftlicher Kulturen in der Schweiz, Modul 8 «Düngung von Ackerkulturen» | Agroscope, Agrarforschung Schweiz 8 (6) Spezialpublikation | Juni 2017 | https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2301.pdf | Normen Tab. 9, Kartoffelsorten Tab. 10, Ertragskorrektur Tab. 11, Humus Tab. 12, Vorfrucht Tab. 13, Nachwirkung Tab. 14, Nmin Tab. 19/20, N-Gaben Tab. 26 |
| Q4 | GRUD 2017 Modul 2 «Bodeneigenschaften und Bodenanalysen» | Agroscope | Juni 2017 | https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2295.pdf | Versorgungsklassen A–E (Tab. 8, S. 2/10); Faktor-Grenzen für Wiesen (Tab. 10–12 Fussnoten, S. 2/12–2/14); Hofdünger-Faktor 0,8 (S. 2/21) |
| Q5 | GRUD 2017 Modul 4 «Eigenschaften und Anwendung von Düngern» | Agroscope | Juni 2017 | https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2297.pdf | Hofdüngergehalte Tab. 6 (S. 4/9), N-Verfügbarkeit Tab. 7 (S. 4/10), Mineraldünger Tab. 13, Höchstmengen pro Gabe Kap. 2.5.2 (S. 4/12), Kalium-Einzelgabe Tab. 11 (S. 4/16) |
| Q6 | GRUD 2017 Modul 9 «Düngung von Grasland» | Agroscope | Juni 2017 | https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2302.pdf | Richterträge Tab. 1a/1b, Normen je dt TS Tab. 3a, N je Aufwuchs Tab. 7, max. 50 kg N/Gabe (Kap. 6.1), Kali-Teilgaben (> 170 kg K/ha), Hofdünger als wichtigste Quelle (Kap. 8) |
| Q7 | Wegleitung Suisse-Bilanz, Version 1.20 | AGRIDEA/BLW | Dezember 2025 (gilt 2026/27) | https://www.blw.admin.ch/dam/de/sd-web/PCfDBOdwjaOm/WegleitungSuisse-Bilanz1_20_D_DEF.pdf | Aktualität der Hofdünger-Referenz (GRUD 2017), Ausnutzung Kompost/Gärgülle |
| Q8 | IP-SUISSE Richtlinien Pflanzenbau, Version 21.06 | IP-SUISSE | Stand Dezember 2023, gültig ab 1.1.2024 | https://www.beratungsring.ch/.cm4all/uproc.php/0/2024/Richtlinien_Pflanzenbau.pdf | Anbaupausen je Kultur (Kap. 2–20) |
| Q9 | Bio Suisse Richtlinien Teil V (Zusammenfassung 01/2026), Art. 4.2.1, 4.2.4 | Bio Suisse | 01/2026 | https://international.bio-suisse.ch/dam/jcr:fa2f7e43-c9cf-46ed-9433-42330ccc93f8/D_Zusammenfassung%20BS%20RL_01_2026%20(1).pdf | ≥ 20 % bodenschützende Kulturen, Anbaupause 12 Monate, N/P-Limiten |
| Q10 | Merkblatt «Bodenschutz und Fruchtfolge» Nr. 1432 | FiBL | 2023 | https://www.fibl.org/fileadmin/documents/shop/1432-bodenschutz.pdf | Grünlandanteil, 10-Jahres-Begrünung, Bodenbedeckung 50 % (15.11.–15.2.) |
| Q11 | Anforderungen im Biolandbau, Kurzfassung 2026 (Nr. 1132) | FiBL | 2026 | https://www.bioaktuell.ch/fileadmin/documents/ba/Bioregelwerk-2026/deutsch/4_Merkblaetter/1132-anforderungen-kurzfassung.pdf | Mineral-N verboten, Düngerzukauf max. 50 % |
| Q12 | Merkblatt Fusarien | AGRIDEA | Erstausgabe 2008, aktualisiert Mai 2018 (Datenblätter Ackerbau 2021) | https://shop.agridea.ch/shop/resources/downloads/1485/1485_DE_2021_free.pdf | «Enge Mais-/Getreidefruchtfolgen fördern Fusarium-Infektionen» (S. 31) |
| Q13 | Düngung und Umwelt (Kommentar zu ChemRRV Anh. 2.6) | BAFU | 2006 (Kommentar), ChemRRV SR 814.81 | https://www.bafu.admin.ch/dam/it/sd-web/AFUZb667ZatT/duengung_und_umwelt.pdf | Verbot flüssiger Dünger auf wassergesättigtem, überschwemmtem, gefrorenem, schneebedecktem, ausgetrocknetem Boden (Ziff. 3.2.1), Abstände (Ziff. 3.3.1) |
| Q14 | Merkblatt «Dünger im Winter» | AfU Solothurn | o. J. | https://so.ch/fileadmin/internet/bjd/bjd-afu/pdf/wasser/337_mb_01_duenger_winter.pdf | Vollzug: Mist/Kompost gleich behandelt, Vegetationsruhe, Definition gefroren/schneebedeckt |
| Q15 | Datenblätter Ackerbau (nur Inhaltsverzeichnis gelesen) | AGRIDEA | April 2021 | https://shop.agridea.ch/shop/resources/downloads/1566/1566_DE_2025_Inhalt.pdf | Verweis «Fruchtfolgewert der Ackerkulturen» (Datenblatt 1.5.1) für unsichere Vorfruchtregeln |
| Q16 | Direktzahlungsverordnung (DZV, SR 910.13): Düngung auf extensiv und wenig intensiv genutzten Wiesen | Bundesrat | Fassung auf lexfind.ch (Artikelzählung Art. 45/46; in der aktuellen Fassung Art. 55 und Anhang 4 Ziff. 12–13, Wortlaut dort nicht gelesen) | https://www.lexfind.ch/tolv/152168/de | Extensiv: keine Dünger; wenig intensiv: N nur als Mist oder Kompost, höchstens 30 kg verfügbarer N/ha und Jahr (`DZV_WENIG_INTENSIV_N_MAX`), Gülle nur in Ausnahmefällen; kein Aufdüngen mit P. Als `unsicher` geführt. |

## Liste der unsicheren Werte und Regeln (`unsicher: true` im Code)

Ehrliche Einordnung: Alles, was hier nicht steht, ist aus den genannten Quellen gelesen, aber über eine maschinelle Textzusammenfassung
und nicht gegen das Original-PDF geprüft.

### Kulturen
- Futterweizen (LNF 507), Hartweizen (510): Winter-/Sommerform im Katalog angenommen.
- Emmer/Einkorn zusammengefasst (KIP: getrennte Arten); Mischel/GPS als Getreide ohne eigene Art; Pflanzkartoffeln wie Kartoffeln (KIP S. 44 nicht gelesen); Körnerleguminosen-Gemenge (LNF 569) wie Erbsen-Getreide-Mischung; Hirse/Sorghum nicht als Getreide.
- `bioGruenland` für Saum/Nützlingsstreifen: in FiBL 1432 nicht genannt.

### Fruchtfolge
- **ÖLN-Regeln auch bei Bio/IP-SUISSE angewendet.** Die KIP sagt nichts zu Biobetrieben; angenommen, dass Direktzahlungen den ÖLN voraussetzen. Nicht geprüft.
- **Mais (KIP 2026 S. 8–11, Abruf 2. Dez. 2026)**: Anbauform wird aus `Anbau.maisAnbauform` gelesen (Fruchtfolge V1: Maiswiese max. 3 Jahre in Folge, dann 2 Jahre Pause; Untersaat, Mulch-/Streifenfrässaat und Direktsaat max. 2 Jahre, dann 2 Jahre Pause; übrige Formen max. 2 Jahre, dann 3 Jahre Pause und höchstens 2 von 5 Jahren. V2: Höchstanteil 60 / 50 / 40 %, bei gemischten Formen nach Fläche gewichtet). Fehlt die Angabe, gilt die strengste Variante («übrige») mit Hinweis «Anbauform nicht erfasst»; im Anteil V2 wird dann 40 % (Abzug) bis 60 % (Ausschluss) gerechnet. Offen: «Mais nach Gründüngung/Zwischenfutter/Grünland» (Bedingung der Untersaat-/Mulchsaat-Zeile) und Alpensüdseite (50 % alle Formen) werden nicht geprüft; bei gemischten Formen in einem Anbaulauf zählt die strengste. Italienisch/Französisch nach AGRIDEA: «semina su lettiera»/«semis sous litière» (Mulchsaat), «semina diretta»/«semis direct», «a strisce fresate» (Streifenfrässaat); die Übersetzung von «Maiswiese» ist nicht belegt (Umschreibung).
- **Bezugsgrösse der Flächenanteile (V2)**: Ackerfläche inkl. Kunstwiese; 3-ha-Schwelle auf offene Ackerfläche (ohne Kunstwiese). KIP nennt «Ackerfläche» und «offene Ackerfläche»; die Zuordnung der Kunstwiese zur Bezugsgrösse ist eine Interpretation.
- Anzahl Kulturen V2: aus der Zusammenfassung der KIP S. 10 (mind. 4; ≥ 10 % je Kultur; Restanteile addiert). Zwischenfutter zählt nicht (KIP unklar).
- **Fachliche Abzüge/Plus ohne Primärquelle**: Getreide nach Getreide (Fusskrankheiten, −15), Silomais→Weizen (−12, nur Körnermais ist in der AGRIDEA-Quelle allgemein «Mais»), andere Getreide nach Mais (−8), Sklerotinia-Wirte untereinander (−10), Kartoffeln nach Kunstwiese (Drahtwurm, −8), Weizen nach Raps (+8), Erosion bei Hang ≥ 10 % für Reihenkulturen (−8; Schwelle frei gewählt, KIP nennt keinen Wert). Die Punktwerte sind Gewichtungen der App, keine Fachwerte.
- Belegt: Weizen nach Mais (AGRIDEA Merkblatt Fusarien S. 31), Plus nach Kunstwiese/Körnerleguminosen (GRUD Tab. 13).
- Bio: Grünlandanteil 20 % bzw. 10–20 % (viehschwach) und 10-Jahres-Begrünung nach FiBL 1432; «ganzjährig begrünte Fläche ≥ 30 %»-Ausnahme nur als Text. Bodenbedeckung 15.11.–15.2. wird nicht berechnet.
- IP-SUISSE: Version 21.06 (Dez. 2023); eine neuere Ausgabe wurde nicht gefunden. Die Regeln sind als Ausschluss umgesetzt, gelten aber streng genommen nur für den Anbau im IP-SUISSE-Programm.

### Düngung
- **Normen (GRUD Modul 8 Tab. 9)** über Textauszug gelesen; interne Konsistenz (P/P₂O₅, K/K₂O) stimmt. **Mg-Normen** (Element) nicht gegengeprüft. Sommerhafer-Zeile gewählt (K₂O 175).
- **Versorgungsklassen**: GRUD definiert Klassen über Faktorbereiche (A > 1,4; B 1,2–1,4; C 0,9–1,1; D 0,4–0,8; E < 0,4). Verwendete Faktoren sind Bereichsmitten (1,5 / 1,3 / 1,0 / 0,6 / 0). Die exakten Faktoren je Methode/Tongehalt (Tab. 10–18) sind **nicht** eingearbeitet; Eingabe als Klasse aus der Bodenprobe.
- **Ertragskorrektur P/K/Mg** proportional zum Ertrag (Abschnitt 3.2 nicht gelesen). **N bei tieferem Ertrag** nicht gekürzt.
- **Vorfrucht Körnerleguminosen (Tab. 13)**: im Textauszug fehlt das Vorzeichen; negativ angenommen (N-Nachlieferung), Mitte des Bereichs (40–60 / 20–40 / 0–20).
- **Vorfrucht Kunstwiese (Tab. 13, 2. Dez. 2026 erneut gelesen)**: 1 Jahr −10/−20, 2 Jahre −20/−30, ≥ 3 Jahre −30/−40 (Vor-Vorkultur ≥ 3 Jahre zusätzlich −10). Die Zuordnung der zwei Werte zu «Umbruch Herbst/Frühling» ist im Textauszug nicht eindeutig (Herbst = kleinerer Abzug angenommen, `unsicher` in der Plausibilität; Original-PDF prüfen). Hinweistext nennt den Bereich je Dauer.
- **Stroh (Tab. 13)**: Getreide oder Mais mit eingearbeitetem Stroh: +20 kg N für im Herbst, +10 kg N für im Februar–März gesäte Kulturen; abgeführtes Stroh 0 (Fussnote 3). Gelesen aus `Anbau.stroh` der Vorfrucht (Getreide, Hafer, Körnermais; Silomais hat kein Stroh). Fehlt die Angabe: kein Zuschlag, aber Hinweis. «Frühjahr» = Saat im Februar/März (nach `Anbau.saat`, sonst nach dem Kulturkalender).
- **Nachwirkung Hofdünger (Tab. 14)**: Prozentsätze stimmen mit dem Code überein (nicht im Code: Rottemist 15 %, Mistkompost 20 %, Ricokalk 10 %). Angerechnet werden nur Gaben, die nicht zur Kultur des Anbaus zählen (Fenster: Winterkulturen ab 1. Sept. des Vorjahrs, sonst ab 1. Jan.) und höchstens ein Jahr davor liegen; Gaben mit `anbauId` des Vorjahrs-Anbaus zählen immer. Gaben im Anbaufenster zählen nur als «ausgebracht» (Prüfbericht O1).
- Humus/Ton (Tab. 12): nur manuell über `mineralisierung`, Mitte des Bereichs; Wetterkorrekturen (Tab. 15–17) nicht umgesetzt.
- **N-Teilgaben**: Gabenfolge Getreide nach Nmin-Tabelle 19 (erste Gabe = Rest nach 30/40 kg); übrige Kulturen proportional zu Tab. 26. Die Bedeutung von Tab. 26 (Höchstmengen vs. Empfehlung) war im Auszug nicht eindeutig; Werte werden nur als Gewichte benutzt. Termine = Kalenderrichtwerte (unsicher).
- **Praxisregel «Hofdünger ersetzt frühe Gaben, letzte Gabe mineralisch»** und Verdünnung 1:1 als Standard: nicht aus GRUD.
- **Grasland**: Normen je dt TS (Tab. 3a) und Gleichung «intensive Wiese» (Tab. 1a) gegen das Original nochmals geprüft (2. Dez. 2026; Wiese intensiv N 1,1–1,3, P₂O₅ 0,82, K₂O 2,7, Mg 0,25; mittel 0,8–1,1 / 0,71 / 2,3 / 0,20; wenig 0,4–0,6 / 0,57 / 1,7 / 0,15). Die Ertragsgleichungen der übrigen Nutzungen stehen in Tab. 1a (z. B. mittel 121 − 0,046 × Höhe), im Code aber noch als lineare Ableitung aus Tab. 1b → weiterhin `unsicher`. Gleichungen ausser «intensive Wiese» linear aus Tab. 1b (500/1300 m) abgeleitet. Höhe aus Höhenzone geschätzt (Tal 500 m, Hügel 650, Berg I 800 …). Weide: nur N und Mg, P/K nicht berechnet. N-Mitte der Bandbreite (z. B. 1,2 kg N/dt). Gabenzahl = Bedarf / N je Aufwuchs (Tab. 7), Termine grob.
- **Hofdünger Tab. 6/7**: Pferdemist (zwei Zeilen im Auszug), Kälbermist (keine N-Verfügbarkeit in Tab. 7). Kompost und Gärgülle: keine Richtwerte (Tab. 8 nicht eindeutig lesbar).
- **Handelsdünger**: Ammonsalpeter 27 %, Harnstoff 46 %, Triple-Superphosphat 46 %, Kalisalz 60 %, NPK 15-15-15 sind Nominalwerte der Produktformel (keine Schweizer Quelle eingesehen). Aus GRUD Modul 4 Tab. 13: Ammonsulfat 21 % N, Ammonsulfatsalpeter 26 % N, Superphosphat 18 % P₂O₅, Kaliumsulfat 50 % K₂O, Patentkali 30 % K₂O + 6 % Mg, Kieserit 15 % Mg.
- **Bio-Zulassung** von Kaliumsulfat, Patentkali, Kieserit: nicht in der FiBL-Betriebsmittelliste nachgeprüft. Bio-Limiten (N 180/225, P₂O₅ 60/80 kg/ha) aus der Bio-Suisse-Zusammenfassung (Teil V 4.2.4).
- **Rechtliches**: ChemRRV Anh. 2.6 Ziff. 3.2.1 (Absatznummer) und Ziff. 3.3.1 stammen aus dem BAFU-Kommentar von 2006; der aktuelle Verordnungstext wurde nicht gelesen. Kantonale Sperrfristen (Thurgau) nicht recherchiert.

### Grasland: Nutzungsintensität, Nutzungen, Termine (Dez. 2026)
- Belegt (GRUD Modul 9, Abruf 2. Dez. 2026, Textauszug): Tab. 1b Nutzungen je Intensität (intensiv 5–6 bis 500 m, 3 bei 1300 m; mittel intensiv 4–5 bzw. 2; wenig intensiv 3 bzw. 1–2; `nutzungenErwartet`, Zwischenwerte linear = unsicher); Tab. 7 N je Aufwuchs 30/25/15/0 kg (Weide 20/15/0/0; «Gabe je Weideaufwuchs 10 kg unter Schnittnutzung»); Kap. 6.1: höchstens 50 kg N je Gabe, gleichmässige Gaben zu jedem Aufwuchs, intensive Weiden fünf Gaben Mai–September; wenig intensiv: verrotteter Mist, stark verdünnte Gülle höchstens nach dem 1. Aufwuchs, von regelmässigen Gülle-/Mineral-N-Gaben wird abgeraten; extensiv: nicht düngen.
- Umsetzung: `Feld.nutzungsintensitaet` → Norm, `nutzungenProJahr` → Zahl der Gaben (eine je Aufwuchs; N-Bedarf höchstens Nutzungen × N je Aufwuchs), `nutzungsart` → Weide (Text «nach der Beweidung»), Mähweide (Normen wie Wiese, Text «nach der Nutzung»). Fehlt die Intensität: «intensiv» mit sichtbarem Hinweis.
- **Nicht belegt (unsicher)**: Termine. GRUD nennt keine Daten. Erste Gabe zum Vegetationsbeginn (1. März im Tal, +3,5 Tage je 100 m über 500 m), danach im Abstand von höchstens 42 Tagen, die letzte Gabe spätestens Ende August (`LETZTE_N_GABE_GRASLAND`; Begründung nur: starke Herbstdüngung erhöht das Auswaschungsrisiko, GRUD Kap. 6.1). Moorboden (Humus ≥ 10 %) wird weiterhin nur über den Hinweis behandelt.
- Wiederholte Prüfung offen: Wortlaut DZV Anhang 4 Ziff. 12–13 (siehe Q16).

### Vorfrucht Kunstwiese: Schädlinge (Dez. 2026)
- Hinweis «Schnecken, Mäuse und Drahtwürmer» nach Kunstwiese für Raps und Mais (`info.schaedlinge_nach_kunstwiese`): Fachliche Einschätzung ohne Primärquelle (eine Websuche nach einer Schweizer Quelle blieb ohne belastbaren Treffer), deshalb `unsicher: true`. Kartoffeln nach Kunstwiese (Drahtwurm-Abzug) war schon vorhanden.

### Plausibilitätsgrenzen und Hofdünger-/Futterbau-Korrekturen (Dez. 2026, `grenzen.ts`)
Belegt (Abruf 2. Dezember 2026, über WebFetch-Auszug, nicht gegen Original-PDF-Seiten gezählt):
- **Gülle-Einzelgabe**: GRUD Modul 4, Kap. 2.5.2 (S. 4/12): «in der Regel sinnvoll» 20–30 m³/ha im Futterbau, 30–40 m³/ha im Ackerbau (keine feste Höchstgrenze). Verwendet: Acker 30, Futterbau 25 m³/ha verdünnt (`MAX_GUELLE_GABE_M3`). Mist: höchstens 20 t/ha pro Gabe (`MAX_MIST_GABE_T`).
- **Kali-Einzelgabe Acker**: Kaliumchlorid höchstens 300 kg K₂O/ha (Modul 4 Tab. 11, S. 4/16) → `MAX_K2O_GABE_KG.acker`.
- **N pro Gabe im Futterbau**: höchstens 50 kg N/ha (Modul 9 Kap. 6.1, Tab. 7 Fn. 1) → `MAX_N_GABE_KG.futterbau`.
- **Hofdünger-N-Ausnutzung** (Modul 4 Tab. 7, S. 4/10, % von Ntot im Anwendungsjahr): Vollgülle Acker 45 / Futterbau 55; kotarme Gülle 60 / 70; Stapelmist 15 / 20; Laufstallmist 20 / 25; Schaf-/Ziegenmist 30 / 40. Die Werte im Katalog stimmen damit überein; die tiefe Menge N pro m³ kommt von der Verdünnung 1:1 (Gehalt / (1 + Verdünnung), Tab. 6 Fn. 1), nicht von der Ausnutzung. Ohne Verdünnung liefert 1 m³ Vollgülle im Ackerbau 1,75 kg verfügbaren N, 1:1 verdünnt 0,88 kg.
- **Gehalte Rindvieh** (Tab. 6, S. 4/9, kg/m³ bzw. kg/t): Vollgülle Ntot 3,9, P₂O₅ 1,7, K₂O 7,5, Mg 0,61; kotarme Gülle 4,5 / 1,1 / 11 / 0,58; Stapelmist 4,5 / 3,0 / 6,1 / 0,93; Laufstallmist 4,9 / 2,2 / 10 / 0,82. Übereinstimmung mit dem Katalog geprüft.
- **Versorgungsklassen im Futterbau** (Modul 2): Die Düngung ist Norm × Korrekturfaktor (S. 2/20). Wiesen haben dieselben Faktortabellen wie der Ackerbau (Spalte «Acker- und Futterbau»), aber Obergrenzen: wenig intensive Wiesen höchstens 1,0 (P Tab. 10 Fn. 2, K Tab. 11, Mg Tab. 12); K bei intensiven und mittelintensiven Wiesen: Faktoren über 1,2 «ohne Analyse der K-Gehalte im Futter dringend abgeraten» (Tab. 11); Futter-K über 25 g/kg TS: höchstens 1,0. Bei ausschliesslicher Fütterung mit Betriebsfutter soll die Hofdüngerdüngung 80 % des Pflanzenbedarfs (Faktor 0,8) nicht überschreiten (S. 2/21). Umsetzung: `MAX_FAKTOR_FUTTERBAU` (intensiv/mittel 1,2, wenig/extensiv 1,0). Der Faktor 0,8 für Betriebsfutter ist **nicht** umgesetzt (Futterzukauf unbekannt).
- **Hofdünger im Grasland** (Modul 9): wichtigste Nährstoffquelle auf Graslandbetrieben, deckt Mg meist; K-Gehalt des Hofdüngers bei K-Gehalt im Futter 2,0–2,5 kg K/dt TS um 15 % senken, unter 2,0 um 30 %; K-Überschuss nicht ins Folgejahr übertragen. Umgesetzt als Hinweis (`hHofDecktPKMg`, `hHofKUeber`).

Nicht belegt, konservative Praxisgrenzen (`unsicher`):
- `MAX_HOF_GABEN`: Acker 3, Futterbau 5 Hofdünger-Gaben je Kultur und Jahr (Praxis: mehr als 3 Güllegaben je Ackerkultur unüblich; Futterbau eine Gabe je Aufwuchs).
- `MAX_N_GABE_KG.acker` 80 kg N je Handelsdünger-Gabe (GRUD Tab. 19 nennt Gaben bis 70).
- `MAX_K2O_GABE_KG.futterbau` 120 kg K₂O je Gabe (abgeleitet: Modul 9 verlangt Teilgaben ab 170 kg K/ha = 205 kg K₂O), `MAX_P2O5_GABE_KG` 100 kg, `MAX_MG_GABE_KG` 40 kg Mg, `MAX_HANDEL_GABEN_PK` 3, `MAX_PRODUKT_GABE_KG` 600 kg/ha. Wird der Bedarf damit nicht gedeckt, bleibt der Rest offen und ein Hinweis nennt ihn (nicht in einem Jahr aufholen).
- Faktor-Obergrenze 1,2 für P und Mg bei intensiver/mittlerer Nutzung (GRUD nennt sie nur für K).
- Weide: P₂O₅/K₂O je dt TS bei Stallhaltung aus Tab. 3a (`WEIDE_PK_HOFDUENGER`) nur als Obergrenze für Hofdünger, nicht als Bedarf.
- `GAENGIGE_KULTUREN` (Reihenfolge bei Gleichstand der Punkte): Einschätzung nach Anbaufläche, keine Quelle.
- Nicht gefunden/gelesen: die Faktoren je Analysewert in Modul 2 Tab. 10–12 (nur Spannen 0–1,5 / 0–1,6 und Fussnoten); Modul 9 Kap. 6.1 Wortlaut nur über den Auszug.


### Kalender
- **Alle Saat-/Erntefenster** sind Fachrichtwerte für das Mittelland ohne Einzelquelle. Düngestadien: GRUD Modul 8 Tab. 26. Höhenverschiebung (7/12/18/24/30 Tage) ist eine Faustregel (ca. 3–4 Tage je 100 m).

## Wünsche zur Nachführung
1. GRUD Modul 2 Tab. 10–18 (Faktoren je Methode) und Modul 8 Abschnitt 3.2 (P/K/Mg) für Original-Faktoren lesen.
2. AGRIDEA «Fruchtfolgewert der Ackerkulturen» (Datenblatt 1.5.1) und Kantonale Anbauempfehlungen (Arenenberg TG) für Fachregeln und Saatfenster belegen.
3. Aktuelle IP-SUISSE-Richtlinien (2026) und Bio-Suisse-Richtlinien Teil V (Volltext) prüfen.
4. Jährlich: KIP, BLW-ID153, Suisse-Bilanz.
