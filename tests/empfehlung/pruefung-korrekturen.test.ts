// Regressionstests zum Prüfbericht: O6 (feste deutsche Texte), Z2 (N total / N verfügbar), Z12 (FR/IT), O2-Anzeige.
import { afterEach, describe, expect, it } from 'vitest';
import { duengeplan } from '../../src/module/agronomie';
import { spracheFuerTestsSetzen } from '../../src/i18n';
import { vorschlagFormulieren } from '../../src/module/empfehlung/logik/duengtext';
import { t, tx } from '../../src/module/empfehlung/texte';
import { anbau, BETRIEB_OELN_V1, feld } from '../fixtures/agronomie/hof';

afterEach(() => spracheFuerTestsSetzen(undefined));

const rapsPlan = () => duengeplan({ feld: feld('f1', 200), anbau: anbau('f1', 2027, 'winterraps'), betrieb: BETRIEB_OELN_V1, hofduenger: [{ code: 'rindvieh_vollguelle', verduennung: 1 }] });
const wiesePlan = () => duengeplan({ feld: feld('f2', 200, { typ: 'dauergruen', nutzungsintensitaet: 'intensiv', nutzungenProJahr: 5 }), anbau: anbau('f2', 2027, 'naturwiese'), betrieb: BETRIEB_OELN_V1, hofduenger: [{ code: 'rindvieh_vollguelle', verduennung: 1 }] });

describe('O6: Verbindungswort der Gaben kommt aus texte.ts', () => {
  it('Deutsch «dann», Französisch «puis», Italienisch «poi»', () => {
    expect(vorschlagFormulieren(rapsPlan()).zusammenfassung).toContain(', dann ');
    spracheFuerTestsSetzen('fr');
    const fr = vorschlagFormulieren(rapsPlan()).zusammenfassung;
    expect(fr).toContain(', puis ');
    expect(fr).not.toMatch(/\bdann\b/);
    spracheFuerTestsSetzen('it');
    const it2 = vorschlagFormulieren(wiesePlan()).zusammenfassung + vorschlagFormulieren(rapsPlan()).zusammenfassung;
    expect(it2).toContain(', poi ');
    expect(it2).not.toMatch(/\bdann\b/);
  });
  it('Gaben auf der Wiese: Stadien und Düngetext ohne deutsche Wörter in FR', () => {
    spracheFuerTestsSetzen('fr');
    const p = wiesePlan();
    expect(p.teilgaben[1].stadium).toBe('Après la coupe n° 1');
    const alles = JSON.stringify([p.korrekturen, p.hinweise, p.hofduenger, vorschlagFormulieren(p)]);
    expect(alles).not.toMatch(/Ackerbau|Futterbau|Herbst|Frühling|\bdann\b|nach dem/);
  });
});

describe('Z2: «N verfügbar» ist beschriftet', () => {
  it('Balken, offene Gaben und Mineraldünger nennen den verfügbaren N', () => {
    expect(tx('nahr_n')).toBe('Stickstoff (N, verfügbar)');
    expect(t('gabeOffen', { n: 40 })).toBe('noch 40 kg verfügbarer N offen');
    expect(t('nVerfuegbarHinweis')).toContain('nicht der Gesamt-N');
    expect(vorschlagFormulieren(rapsPlan()).schritte.map((s) => s.text).join(' ')).toMatch(/kg verfügbarer N als Ammonsalpeter/);
  });
  it('Französisch und Italienisch: «disponible» / «disponibile»', () => {
    spracheFuerTestsSetzen('fr');
    expect(tx('nahr_n')).toContain('disponible');
    spracheFuerTestsSetzen('it');
    expect(tx('nahr_n')).toContain('disponibile');
  });
});

describe('Z12: FR/IT einheitlich (empfehlung)', () => {
  it('Italienisch: Infinitiv statt Du-/Imperativformen, «Particelle»/«Superficie» statt «Campi»', () => {
    spracheFuerTestsSetzen('it');
    expect(t('planen', { jahr: 2027 })).toBe('Pianificare per 2027');
    expect(t('jetztPlanen')).toBe('Pianificare ora');
    expect(t('jahrWahl')).toBe('Scegliere l’anno');
    expect(t('offeneAcker')).not.toMatch(/Campi/);
    expect(t('ohneAckerText')).not.toMatch(/\bCrei\b|\binserisca\b/);
  });
  it('Französisch: «Parcelles» und «vous»; neue Hinweise vorhanden', () => {
    spracheFuerTestsSetzen('fr');
    expect(t('zurueckFelder')).toBe('Parcelles');
    expect(t('feldBearbeiten')).toBe('Modifier la parcelle');
    expect(t('intensitaetHinweis')).toContain('hypothèse : intensive');
  });
});

describe('O2: Hinweis «Nutzungsintensität nicht erfasst»', () => {
  it('Plan meldet die Annahme; Text und Knopfbeschriftung sind vorhanden', () => {
    const p = duengeplan({ feld: feld('f3', 200, { typ: 'dauergruen' }), anbau: anbau('f3', 2027, 'naturwiese'), betrieb: BETRIEB_OELN_V1 });
    expect(p.intensitaetAngenommen).toBe(true);
    expect(t('intensitaetHinweis')).toBe('Nutzungsintensität nicht erfasst – angenommen: intensiv');
    expect(t('feldBearbeiten')).toBe('Feld bearbeiten');
  });
});
