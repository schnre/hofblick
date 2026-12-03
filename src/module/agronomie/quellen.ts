// Quellenverweise (Kurzform) – Langform mit URL, Abrufdatum und Verwendung in docs/QUELLEN.md.
import type { QuellenVerweis } from '../../kern/typen';

const KIP_URL = 'https://www.ag.ch/media/kanton-aargau/dfr/dokumente/landwirtschaft/direktzahlungen-beitraege/beitragsvoraussetzungen/kip-richtlinien-2026.pdf';
const GRUD_URL = 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2292.pdf';

export const QUELLE = {
  KIP_V1: { kurz: 'KIP-Richtlinien ÖLN 2026 (13. Aufl.), S. 8–9 Variante 1', url: KIP_URL },
  KIP_V2: { kurz: 'KIP-Richtlinien ÖLN 2026 (13. Aufl.), S. 10–11 Variante 2', url: KIP_URL },
  KIP_BODEN: { kurz: 'KIP-Richtlinien ÖLN 2026, S. 13–14 Bodenschutz', url: KIP_URL },
  KIP_DUENG: { kurz: 'KIP-Richtlinien ÖLN 2026, S. 15–18 Düngung', url: KIP_URL },
  GRUD8_T9: { kurz: 'GRUD 2017 Modul 8, Tab. 9 (Normen)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2301.pdf' },
  GRUD8_T10: { kurz: 'GRUD 2017 Modul 8, Tab. 10 (Kartoffelsorten)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2301.pdf' },
  GRUD8_T11: { kurz: 'GRUD 2017 Modul 8, Tab. 11 (Ertragskorrektur N)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2301.pdf' },
  GRUD8_T12: { kurz: 'GRUD 2017 Modul 8, Tab. 12 (Humus/Ton)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2301.pdf' },
  GRUD8_T13: { kurz: 'GRUD 2017 Modul 8, Tab. 13 (Vorfrucht N)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2301.pdf' },
  GRUD8_T14: { kurz: 'GRUD 2017 Modul 8, Tab. 14 (Nachwirkung Hofdünger)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2301.pdf' },
  GRUD8_T19: { kurz: 'GRUD 2017 Modul 8, Tab. 19/20 (Nmin-Richtwerte)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2301.pdf' },
  GRUD8_T26: { kurz: 'GRUD 2017 Modul 8, Tab. 26 (N-Gaben)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2301.pdf' },
  GRUD2_T8: { kurz: 'GRUD 2017 Modul 2, Tab. 8 (Versorgungsklassen)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2295.pdf' },
  GRUD4_T6: { kurz: 'GRUD 2017 Modul 4, Tab. 6 (Hofdüngergehalte)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2297.pdf' },
  GRUD4_T7: { kurz: 'GRUD 2017 Modul 4, Tab. 7 (N-Verfügbarkeit)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2297.pdf' },
  GRUD4_T13: { kurz: 'GRUD 2017 Modul 4, Tab. 13 (S-haltige Mineraldünger)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2297.pdf' },
  GRUD4_T11: { kurz: 'GRUD 2017 Modul 4, Tab. 11 (Kalium-Einzelgabe)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2297.pdf' },
  GRUD2_FUTTERBAU: { kurz: 'GRUD 2017 Modul 2, Tab. 10–12 (Fussnoten Wiesen) und S. 2/21 (Hofdünger)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2295.pdf' },
  GRUD4_GABE: { kurz: 'GRUD 2017 Modul 4, S. 4/12 (Höchstmengen pro Gabe)', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2297.pdf' },
  GRUD9: { kurz: 'GRUD 2017 Modul 9 (Grasland), Tab. 3a/3b/7', url: 'https://www.agrarforschungschweiz.ch/wp-content/uploads/2019/12/2017_06_2302.pdf' },
  GRUD_GESAMT: { kurz: 'GRUD 2017 (Agrarforschung Schweiz 8 (6))', url: GRUD_URL },
  SUISSEBILANZ: { kurz: 'Wegleitung Suisse-Bilanz 1.20 (Dez. 2025)', url: 'https://www.blw.admin.ch/dam/de/sd-web/PCfDBOdwjaOm/WegleitungSuisse-Bilanz1_20_D_DEF.pdf' },
  CHEMRRV: { kurz: 'ChemRRV (SR 814.81) Anh. 2.6 Ziff. 3.2.1; BAFU «Düngung und Umwelt»', url: 'https://www.bafu.admin.ch/dam/it/sd-web/AFUZb667ZatT/duengung_und_umwelt.pdf' },
  CHEMRRV_MERKBLATT: { kurz: 'AfU SO Merkblatt «Dünger im Winter» (Vollzug ChemRRV Anh. 2.6)', url: 'https://so.ch/fileadmin/internet/bjd/bjd-afu/pdf/wasser/337_mb_01_duenger_winter.pdf' },
  IPS: { kurz: 'IP-SUISSE Richtlinien Pflanzenbau V 21.06 (Dez. 2023), Kap. 2–20', url: 'https://www.beratungsring.ch/.cm4all/uproc.php/0/2024/Richtlinien_Pflanzenbau.pdf' },
  BIO_FIBL: { kurz: 'FiBL Merkblatt 1432 «Bodenschutz und Fruchtfolge» (2023), S. 5–8', url: 'https://www.fibl.org/fileadmin/documents/shop/1432-bodenschutz.pdf' },
  BIO_RL: { kurz: 'Bio Suisse Richtlinien Teil V Art. 4.2.1 / 4.2.4 (2026, Zusammenfassung)', url: 'https://international.bio-suisse.ch/dam/jcr:fa2f7e43-c9cf-46ed-9433-42330ccc93f8/D_Zusammenfassung%20BS%20RL_01_2026%20(1).pdf' },
  BIO_KURZ: { kurz: 'FiBL 1132 «Anforderungen im Biolandbau, Kurzfassung 2026», S. 3–4', url: 'https://www.bioaktuell.ch/fileadmin/documents/ba/Bioregelwerk-2026/deutsch/4_Merkblaetter/1132-anforderungen-kurzfassung.pdf' },
  DZV: { kurz: 'DZV (SR 910.13), Bestimmungen zu extensiv und wenig intensiv genutzten Wiesen (Art. 45/46 der Fassung auf lexfind.ch; Anhang 4 Ziff. 12–13 der aktuellen Fassung nicht gelesen)', url: 'https://www.lexfind.ch/tolv/152168/de' },
  FUSARIEN: { kurz: 'AGRIDEA Merkblatt Fusarien (2018), S. 31', url: 'https://shop.agridea.ch/shop/resources/downloads/1485/1485_DE_2021_free.pdf' },
  AGRIDEA_FFW: { kurz: 'AGRIDEA Datenblätter Ackerbau 1.5.1 «Fruchtfolgewert» (Titel bekannt, Inhalt nicht eingesehen)', url: 'https://shop.agridea.ch/shop/resources/downloads/1566/1566_DE_2025_Inhalt.pdf' },
  BLW_ID153: { kurz: 'BLW ID153 Bezugsjahr 2026', url: 'https://www.blw.admin.ch/dam/de/sd-web/iXtOlVQkhfsJ/Modell_Landwirtschaftliche_Kulturfl%C3%A4chen_ID153_Bezugsjahr_2026.pdf' },
  FACHWISSEN: { kurz: 'Fachliche Faustregel (ohne Primärquelle, siehe docs/QUELLEN.md «Unsichere Werte»)' },
  BETRIEB: { kurz: 'Betriebsangabe (Raufutterbedarf)' },
} satisfies Record<string, QuellenVerweis>;
