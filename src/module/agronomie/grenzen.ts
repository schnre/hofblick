// Plausibilitätsgrenzen für Düngevorschläge: nie absurde Mengen. Alle Werte benannt, mit Quelle bzw. Begründung.
// Wo kein Wert in GRUD belegt ist, steht `unsicher` im Kommentar: konservative Praxisgrenze (Beratungsempfehlung prüfen).
import type { Nutzung } from './duenger';

/**
 * Höchstmenge pro Gülle-Gabe in m³/ha (verdünnte Gülle, 1:1).
 * GRUD 2017 Modul 4, Kap. 2.5.2 (S. 4/12): «in der Regel sinnvoll» 20–30 m³/ha im Futterbau und 30–40 m³/ha im Ackerbau.
 * Verwendet: Ackerbau 30 (unterer Wert der Spanne, Praxis 20–30 m³ verdünnt), Futterbau 25 (Mitte der Spanne).
 */
export const MAX_GUELLE_GABE_M3: Record<Nutzung, number> = { acker: 30, futterbau: 25 };

/** Höchstmenge Mist pro Gabe in t/ha (GRUD Modul 4, Kap. 2.5.2: höchstens 20 t/ha verrotteter Mist pro Gabe, BDU 2004). */
export const MAX_MIST_GABE_T = 20;

/**
 * Höchstzahl Hofdünger-Gaben pro Kultur und Jahr, die ein Vorschlag einplant.
 * Ackerbau: 3 (Praxis: mehr als 3 Güllegaben je Kultur sind unüblich; UNSICHER, keine GRUD-Zahl).
 * Futterbau: 6 (eine Gabe je Aufwuchs; intensive Wiese mit 5–6 Nutzungen bis 500 m, GRUD Modul 9 Tab. 1b; UNSICHER, Praxis).
 */
export const MAX_HOF_GABEN: Record<Nutzung, number> = { acker: 3, futterbau: 6 };

/** Höchstmenge N pro Handelsdünger-Gabe in kg verfügbarem N/ha. Futterbau: 50 (GRUD Modul 9 Kap. 6.1 / Tab. 7 Fn. 1). Ackerbau: 80 (UNSICHER, Praxisgrenze; Tab. 19 nennt Gaben bis 70). */
export const MAX_N_GABE_KG: Record<Nutzung, number> = { acker: 80, futterbau: 50 };

/**
 * Höchstmenge K₂O pro Handelsdünger-Gabe in kg/ha.
 * Ackerbau: 300 (GRUD Modul 4 Tab. 11: Kaliumchlorid-Einzelgabe höchstens 300 kg K₂O/ha).
 * Futterbau: 120 (abgeleitet aus GRUD Modul 9: mineralisches K über 170 kg K/ha = 205 kg K₂O auf 2–3 Teilgaben verteilen; UNSICHER).
 */
export const MAX_K2O_GABE_KG: Record<Nutzung, number> = { acker: 300, futterbau: 120 };

/** Höchstmenge P₂O₅ pro Handelsdünger-Gabe in kg/ha. GRUD nennt keine Grenze (Modul 4: P wirkt im Anwendungsjahr voll); 100 kg (rund 555 kg Superphosphat 18 %) = Praxisgrenze, UNSICHER. */
export const MAX_P2O5_GABE_KG = 100;

/** Höchstmenge Mg pro Handelsdünger-Gabe in kg/ha (Element). GRUD nennt keine Grenze; 40 kg Mg (rund 270 kg Kieserit) = Praxisgrenze, UNSICHER. */
export const MAX_MG_GABE_KG = 40;

/** Höchstzahl Handelsdünger-Gaben je Nährstoff und Jahr für P, K, Mg (GRUD Modul 9: K in 2–3 Teilgaben). Mehr wird nicht vorgeschlagen. */
export const MAX_HANDEL_GABEN_PK = 3;

/** Absolute Obergrenze eines Produkts pro Gabe in kg/ha (Sicherheitsnetz gegen unsinnige Anzeigen, UNSICHER). */
export const MAX_PRODUKT_GABE_KG = 600;

/**
 * Obergrenze des Korrekturfaktors für P, K, Mg im Futterbau (Düngung = Norm × Faktor).
 * GRUD Modul 2 Tab. 11 (K): bei intensiven und mittelintensiven Wiesen wird von Faktoren über 1,2 ohne Futteranalyse dringend abgeraten.
 * Tab. 10/11/12: wenig intensive Wiesen höchstens 1,0. Für P und Mg bei intensiver/mittlerer Nutzung gleich 1,2 gesetzt (UNSICHER).
 */
export const MAX_FAKTOR_FUTTERBAU = { intensiv: 1.2, mittel: 1.2, wenig: 1.0, extensiv: 1.0 } as const;
