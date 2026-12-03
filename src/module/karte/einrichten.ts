// Route «einrichten»: Einrichtung eines neuen Betriebs in fünf einfachen Schritten.
// 1 Willkommen und Sprache · 2 Adresse suchen · 3 Felder übernehmen · 4 Namen vergeben · 5 Label wählen und speichern.
import { abschnitteEinfuegen, navigieren, type Ansicht } from '../../app/registry';
import { aktiverBetriebId, einstellungen, einstellungenAendern } from '../../kern/betrieb';
import { flaecheText, zahl } from '../../kern/einheiten';
import { neueId } from '../../kern/id';
import { sammlung } from '../../kern/speicher';
import type { Hoehenzone, Label, Sprache } from '../../kern/typen';
import { SPRACHEN, sprache } from '../../i18n';
import { h, leeren } from '../../ui/dom';
import { icon } from '../../ui/icons';
import { segmente, suchfeld } from '../../ui/seite';
import { toast } from '../../ui/toast';
import {
  NetzFehler, adressenSuchen, auswahlSumme, betriebEntwurf, betriebsnameVorschlag, burAusAuswahl, burAuswahl, feldEntwurf, flaechenLaden,
  flaechenNachBur, flaechenVereinen, gemeindeLaden, nachAbstand, nutzungText, ortAusLabel, standardNamen, type Adresstreffer, type BlwFlaeche,
} from './blw';
import { punktInFlaeche, rahmen, rahmenUmPunkt, rahmenVereinen, type Position } from './geometrie';
import { t } from './texte';
import { Basiskarte, FlaechenEbene, karteErstellen, standortMarke, webglVerfuegbar, type FlaecheDarstellung } from './viewer';
import './karte.css';

type Schritt = 'willkommen' | 'adresse' | 'felder' | 'namen' | 'label';
const SCHRITTE: Schritt[] = ['willkommen', 'adresse', 'felder', 'namen', 'label'];
/** Umkreis um den Hof, in dem die Nutzungsflächen geladen werden. */
const RADIUS_M = 1500;
const LISTE_MAX = 150;

const GRAU = '#9e9e9e';
const GRUEN = '#34c759';
const ZONEN: { wert: Hoehenzone; text: 'zoneTal' | 'zoneHuegel' | 'zoneBerg1' | 'zoneBerg2' | 'zoneBerg3' | 'zoneBerg4' }[] = [
  { wert: 'tal', text: 'zoneTal' }, { wert: 'huegel', text: 'zoneHuegel' }, { wert: 'berg1', text: 'zoneBerg1' },
  { wert: 'berg2', text: 'zoneBerg2' }, { wert: 'berg3', text: 'zoneBerg3' }, { wert: 'berg4', text: 'zoneBerg4' },
];

interface Zustand {
  schritt: Schritt;
  verlauf: Schritt[];
  adresse?: Adresstreffer;
  flaechen: BlwFlaeche[];
  laden: 'bereit' | 'laeuft' | 'fertig' | 'fehler';
  ladeFehler?: NetzFehler | Error;
  auswahl: Set<string>;
  burNr: string;
  namen: Map<string, string>;
  ohneKarte: boolean;
  ansicht: 'karte' | 'liste';
  betriebName: string;
  label: Label;
  variante: 1 | 2;
  zone: Hoehenzone;
  speichert: boolean;
}

function neuerZustand(): Zustand {
  return {
    schritt: 'willkommen', verlauf: [], flaechen: [], laden: 'bereit', auswahl: new Set(), burNr: '', namen: new Map(),
    ohneKarte: false, ansicht: webglVerfuegbar() ? 'karte' : 'liste', betriebName: '', label: 'oeln', variante: 1, zone: 'tal', speichert: false,
  };
}

export function einrichtenAnsichtBauen(): Ansicht {
  return new Einrichtung().schnittstelle();
}

class Einrichtung {
  private z = neuerZustand();
  private el = h('section', { class: 'einrichten' });
  private kopfEl = h('header', { class: 'einr-kopf' });
  private balkenEl = h('div', { class: 'einr-balken', role: 'progressbar', 'aria-valuemin': '1', 'aria-valuemax': String(SCHRITTE.length) });
  private inhaltEl = h('div', { class: 'einr-inhalt' });
  private fussEl = h('footer', { class: 'einr-fuss' });
  private aufraeumen: (() => void)[] = [];
  private nummer = 0;

  constructor() {
    this.el.append(this.kopfEl, this.balkenEl, this.inhaltEl, this.fussEl);
  }

  schnittstelle(): Ansicht {
    return {
      el: this.el,
      titel: () => t('titel'),
      anzeigen: () => { this.render(); },
      verlassen: () => { this.schrittVerlassen(); this.z = neuerZustand(); },
    };
  }

  // ------------------------------------------------------------ Gerüst

  private schrittVerlassen(): void {
    this.nummer++;
    for (const f of this.aufraeumen.splice(0)) f();
  }

  private gehe(zu: Schritt, merken = true): void {
    this.schrittVerlassen();
    if (merken) this.z.verlauf.push(this.z.schritt);
    this.z.schritt = zu;
    this.render();
    window.scrollTo(0, 0);
  }

  private zurueck(): void {
    const vorher = this.z.verlauf.pop();
    if (!vorher) return;
    this.gehe(vorher, false);
  }

  private render(): void {
    const s = this.z.schritt;
    const nr = SCHRITTE.indexOf(s) + 1;
    leeren(this.kopfEl);
    leeren(this.inhaltEl);
    leeren(this.fussEl);
    this.kopfEl.append(
      this.z.verlauf.length > 0
        ? h('button', { class: 'einr-zurueck', onClick: () => this.zurueck() }, icon('zurueck'), h('span', {}, t('zurueck')))
        : aktiverBetriebId()
          ? h('button', { class: 'einr-zurueck', onClick: () => navigieren('heute') }, h('span', {}, t('abbrechen')))
          : h('span'),
      h('span', { class: 'einr-schritt' }, t('schrittVon', { n: nr, von: SCHRITTE.length })),
    );
    leeren(this.balkenEl);
    this.balkenEl.setAttribute('aria-valuenow', String(nr));
    this.balkenEl.setAttribute('aria-label', t('schrittVon', { n: nr, von: SCHRITTE.length }));
    for (let i = 1; i <= SCHRITTE.length; i++) this.balkenEl.append(h('span', { class: `einr-balken-teil${i <= nr ? ' erreicht' : ''}` }));
    switch (s) {
      case 'willkommen': return this.schrittWillkommen();
      case 'adresse': return this.schrittAdresse();
      case 'felder': return this.schrittFelder();
      case 'namen': return this.schrittNamen();
      case 'label': return this.schrittLabel();
    }
  }

  private fuss(primaer: { text: string; fn: () => void; aus?: boolean }, sekundaer?: { text: string; fn: () => void }): HTMLButtonElement {
    const knopf = h('button', { class: 'knopf-primaer gross', disabled: primaer.aus, onClick: primaer.fn }, primaer.text) as HTMLButtonElement;
    this.fussEl.append(knopf);
    if (sekundaer) this.fussEl.append(h('button', { class: 'text-knopf gross', onClick: sekundaer.fn }, sekundaer.text));
    return knopf;
  }

  private titel(emoji: string, titel: string, text?: string): HTMLElement {
    return h('div', { class: 'einr-titel' }, h('div', { class: 'einr-emoji', 'aria-hidden': 'true' }, emoji), h('h1', {}, titel), text ? h('p', {}, text) : null);
  }

  // ------------------------------------------------------------ 1 Willkommen

  private schrittWillkommen(): void {
    const aktuell = sprache();
    const sprachen = h('div', { class: 'einr-sprachen', role: 'radiogroup', 'aria-label': t('spracheWaehlen') },
      SPRACHEN.map((s) => h('button', {
        class: `einr-sprache${s.code === aktuell ? ' aktiv' : ''}`, role: 'radio', 'aria-checked': String(s.code === aktuell),
        onClick: () => this.spracheWaehlen(s.code),
      }, s.name)));
    this.inhaltEl.append(
      this.titel('🚜', t('willkommenTitel'), t('willkommenText')),
      h('h2', { class: 'einr-unterueberschrift' }, t('spracheWaehlen')),
      sprachen,
      h('ul', { class: 'einr-liste' }, ['willkommen1', 'willkommen2', 'willkommen3'].map((k) => h('li', {}, t(k as 'willkommen1')))),
    );
    // Erweiterungspunkt, z. B. «Mit Beispielhof ausprobieren» (Modul demo).
    const extra = h('div', { class: 'einr-extra' });
    this.inhaltEl.append(extra);
    void abschnitteEinfuegen('einrichten-start', extra, {});
    this.fuss({ text: t('losGehts'), fn: () => this.gehe('adresse') });
  }

  private spracheWaehlen(s: Sprache): void {
    if (s === einstellungen().sprache) return;
    einstellungenAendern({ sprache: s });
    location.reload();
  }

  // ------------------------------------------------------------ 2 Adresse

  private schrittAdresse(): void {
    const status = h('p', { class: 'einr-status', role: 'status', 'aria-live': 'polite' });
    const treffer = h('div', { class: 'gruppe versteckt' });
    const gewaehlt = h('div', { class: 'einr-gewaehlt versteckt' });
    const felderEl = suchfeld(t('adresseSuchen'), this.z.adresse?.text ?? '', (text) => suche(text));
    felderEl.input.setAttribute('autocomplete', 'street-address');
    felderEl.input.setAttribute('autocapitalize', 'words');
    felderEl.input.setAttribute('enterkeyhint', 'search');
    felderEl.input.setAttribute('autofocus', '');
    const weiter = this.fuss({ text: t('weiter'), fn: () => this.gehe('felder'), aus: !this.z.adresse }, { text: t('ohneAdresse'), fn: () => this.ohneKarteWeiter() });

    const anzeigenGewaehlt = () => {
      leeren(gewaehlt);
      const a = this.z.adresse;
      gewaehlt.classList.toggle('versteckt', !a);
      weiter.disabled = !a;
      if (!a) return;
      gewaehlt.append(icon('standort'), h('div', { class: 'einr-gewaehlt-text' }, h('strong', {}, t('hofStandort')), h('span', {}, a.text)));
    };
    anzeigenGewaehlt();

    let timer: number | undefined;
    let ctrl: AbortController | undefined;
    const suche = (text: string) => {
      clearTimeout(timer);
      ctrl?.abort();
      treffer.classList.add('versteckt');
      if (text.trim().length < 3) {
        status.textContent = text.trim() ? t('sucheKurz') : '';
        return;
      }
      status.textContent = t('sucheLaeuft');
      timer = window.setTimeout(async () => {
        ctrl = new AbortController();
        try {
          const liste = await adressenSuchen(text, { signal: ctrl.signal });
          leeren(treffer);
          if (liste.length === 0) {
            status.textContent = t('keineTreffer');
            return;
          }
          status.textContent = '';
          treffer.append(...liste.map((a) => h('button', { class: 'zeile zeile-knopf einr-treffer', onClick: () => {
            this.z.adresse = a;
            this.z.betriebName = '';
            this.z.laden = 'bereit';
            this.z.flaechen = [];
            this.z.auswahl.clear();
            treffer.classList.add('versteckt');
            felderEl.input.value = a.text;
            status.textContent = '';
            anzeigenGewaehlt();
          } }, icon('standort', 'zeile-icon'), h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, a.text), a.herkunft && a.herkunft !== 'address' ? h('span', { class: 'zeile-unter' }, t('herkunftOrt')) : null))));
          treffer.classList.remove('versteckt');
        } catch (e) {
          if (e instanceof NetzFehler && e.art === 'abgebrochen') return;
          status.textContent = fehlerText(e);
        }
      }, 350);
    };
    this.aufraeumen.push(() => { clearTimeout(timer); ctrl?.abort(); });

    this.inhaltEl.append(
      this.titel('📍', t('adresseTitel'), t('adresseText')),
      h('div', { class: 'einr-suche' }, felderEl.el),
      status, treffer, gewaehlt,
    );
  }

  private ohneKarteWeiter(): void {
    this.z.ohneKarte = true;
    this.z.auswahl.clear();
    this.gehe('label');
  }

  // ------------------------------------------------------------ 3 Felder

  private sortiert(): BlwFlaeche[] {
    const a = this.z.adresse;
    return nachAbstand(this.z.flaechen, a ? [a.lon, a.lat] : undefined);
  }

  private schrittFelder(): void {
    this.z.ohneKarte = false;
    const z = this.z;
    const nummer = this.nummer;
    const hof: Position | undefined = z.adresse ? [z.adresse.lon, z.adresse.lat] : undefined;

    const status = h('p', { class: 'einr-status', role: 'status', 'aria-live': 'polite' });
    const zaehler = h('div', { class: 'einr-zaehler', role: 'status', 'aria-live': 'polite' });
    const flaeche = h('div', { class: 'einr-flaeche' });
    const burFeld = h('input', { class: 'einr-bur-eingabe', type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: t('burPlatzhalter'), 'aria-label': t('burNummer') }) as HTMLInputElement;
    burFeld.value = z.burNr;
    const burKnopf = h('button', { class: 'knopf-sekundaer einr-bur-knopf', onClick: () => void burUebernehmen() }, t('burUebernehmen')) as HTMLButtonElement;
    burFeld.addEventListener('keydown', (e) => { if (e.key === 'Enter') void burUebernehmen(); });
    burFeld.addEventListener('input', () => { z.burNr = burFeld.value; });
    const leerKnopf = h('button', { class: 'text-knopf versteckt', onClick: () => { z.auswahl.clear(); aenderung(); } }, t('auswahlLeeren'));

    let basis: Basiskarte | undefined;
    let ebene: FlaechenEbene | undefined;

    const darstellung = (f: BlwFlaeche): FlaecheDarstellung => {
      const an = z.auswahl.has(f.schluessel);
      return {
        id: f.schluessel, geometrie: f.geometrie,
        fuellung: an ? GRUEN : GRAU, deckkraft: an ? 0.72 : 0.4,
        linie: an ? '#0b5d10' : '#ffffff', linieBreite: an ? 4 : 1.5,
      };
    };

    const zaehlerAktualisieren = () => {
      const s = auswahlSumme(z.flaechen, z.auswahl);
      zaehler.textContent = s.anzahl === 0 ? t('zaehlerLeer') : t(s.anzahl === 1 ? 'zaehlerEins' : 'zaehlerMehr', { n: s.anzahl, ha: zahl(s.ha, 1) });
      zaehler.classList.toggle('ohne', s.anzahl === 0);
      leerKnopf.classList.toggle('versteckt', s.anzahl === 0);
      weiter.disabled = s.anzahl === 0;
    };
    const aenderung = (geaendert?: string[]) => {
      zaehlerAktualisieren();
      if (geaendert && ebene) for (const k of geaendert) { const f = z.flaechen.find((x) => x.schluessel === k); if (f) ebene.stilSetzen(darstellung(f)); }
      else if (ebene) ebene.setzen(z.flaechen.map(darstellung));
      if (z.ansicht === 'liste') listeAufbauen();
    };

    const umschalten = (k: string) => {
      if (z.auswahl.has(k)) z.auswahl.delete(k); else z.auswahl.add(k);
      aenderung([k]);
    };

    // ----- Liste (Rückfall und Alternative zur Karte)
    const listeAufbauen = () => {
      if (z.ansicht !== 'liste') return;
      const alle = this.sortiert();
      const gezeigt = alle.slice(0, LISTE_MAX);
      leeren(flaeche);
      flaeche.append(
        gezeigt.length === 0
          ? h('p', { class: 'einr-leer' }, z.laden === 'laeuft' ? t('flaechenLaden') : t('keineFlaechen'))
          : h('div', { class: 'gruppe einr-liste-flaechen' }, gezeigt.map((f) => {
            const an = z.auswahl.has(f.schluessel);
            return h('button', { class: `zeile zeile-knopf einr-flaeche-zeile${an ? ' gewaehlt' : ''}`, role: 'checkbox', 'aria-checked': String(an), onClick: () => umschalten(f.schluessel) },
              h('span', { class: `einr-haken${an ? ' an' : ''}`, 'aria-hidden': 'true' }, an ? icon('haken') : null),
              h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, nutzungText(f, sprache()) || t('ohneNutzung')),
                h('span', { class: 'zeile-unter' }, [flaecheText(f.flaecheM2 / 100), f.burNr ? `${t('burKurz')} ${f.burNr}` : ''].filter(Boolean).join(' · '))));
          })),
        h('p', { class: `gruppe-fuss${alle.length > LISTE_MAX ? '' : ' versteckt'}` }, t('listeBegrenzt', { n: LISTE_MAX })),
      );
    };

    // ----- Karte
    const kartenFlaeche = h('div', { class: 'einr-karte' });
    const kartenKarte = h('div', { class: 'einr-karte-cesium' });
    const kartenLaden = h('div', { class: 'einr-karte-laden' }, h('div', { class: 'hof-spinner' }), h('span', {}, t('laden')));
    kartenFlaeche.append(kartenKarte, kartenLaden, h('div', { class: 'einr-quelle' }, t('quelle')));

    const kartenStarten = async () => {
      if (basis || z.ansicht !== 'karte') return;
      try {
        const b = await karteErstellen(kartenKarte, { modus3d: true, gelaende: false, hintergrund: 'luftbild' });
        if (nummer !== this.nummer) { b.zerstoeren(); return; }
        basis = b;
        ebene = new FlaechenEbene(b);
        b.beiKlick((p) => {
          const treffer = z.flaechen
            .filter((f) => punktInFlaeche(p, f.geometrie))
            .sort((x, y) => x.flaecheM2 - y.flaecheM2)[0];
          if (treffer) umschalten(treffer.schluessel);
        });
        if (hof) standortMarke(b, hof, t('hof'));
        ebene.setzen(z.flaechen.map(darstellung));
        if (hof) await b.zeigen(rahmenUmPunkt(hof[0], hof[1], 450), { schraegGrad: 90 });
        kartenLaden.classList.add('versteckt');
      } catch (e) {
        console.error('Einrichtungskarte:', e);
        z.ansicht = 'liste';
        toast(t('karteFehlt'));
        ansichtZeigen();
      }
    };
    this.aufraeumen.push(() => { basis?.zerstoeren(); basis = undefined; ebene = undefined; });

    const ansichtZeigen = () => {
      kartenFlaeche.classList.toggle('versteckt', z.ansicht !== 'karte');
      flaeche.classList.toggle('versteckt', z.ansicht !== 'liste');
      leeren(umschalter);
      if (webglVerfuegbar()) umschalter.append(segmente<'karte' | 'liste'>([{ wert: 'karte', name: t('ansichtKarte') }, { wert: 'liste', name: t('ansichtListe') }], z.ansicht, (w) => { z.ansicht = w; ansichtZeigen(); }, t('ansicht')));
      if (z.ansicht === 'liste') {
        listeAufbauen();
      } else {
        void kartenStarten().then(() => { basis?.pausieren(false); basis?.viewer.resize(); basis?.render(); });
      }
    };
    const umschalter = h('div', { class: 'einr-umschalter' });

    // ----- Laden
    const laden = async () => {
      if (!z.adresse) return;
      z.laden = 'laeuft';
      z.ladeFehler = undefined;
      status.textContent = t('flaechenLaden');
      status.classList.remove('fehler');
      leeren(statusAktion);
      try {
        const liste = await flaechenLaden(rahmenUmPunkt(z.adresse.lon, z.adresse.lat, RADIUS_M), {
          sprache: sprache(),
          beiSeite: (bisher) => { if (nummer === this.nummer) { z.flaechen = flaechenVereinen(z.flaechen, bisher); } },
        });
        if (nummer !== this.nummer) return;
        z.flaechen = flaechenVereinen(z.flaechen, liste);
        z.laden = 'fertig';
        status.textContent = z.flaechen.length === 0 ? t('keineFlaechen') : t('flaechenGefunden', { n: z.flaechen.length });
        if (z.flaechen.length === 0) statusAktion.append(h('button', { class: 'text-knopf', onClick: () => this.ohneKarteWeiter() }, t('ohneKarte')));
      } catch (e) {
        if (nummer !== this.nummer || (e instanceof NetzFehler && e.art === 'abgebrochen')) return;
        z.laden = 'fehler';
        z.ladeFehler = e as Error;
        status.textContent = fehlerText(e);
        status.classList.add('fehler');
        statusAktion.append(h('button', { class: 'text-knopf', onClick: () => void laden() }, t('nochmals')));
      }
      aenderung();
      if (z.ansicht === 'karte' && basis && z.adresse) void basis.zeigen(rahmenUmPunkt(z.adresse.lon, z.adresse.lat, 450), { schraegGrad: 90 });
    };
    const statusAktion = h('div', { class: 'einr-status-aktion' });

    // ----- BUR-Nummer
    const burUebernehmen = async () => {
      const bur = burFeld.value.trim();
      z.burNr = bur;
      if (bur.replace(/\D/g, '').length < 4) { toast(t('burKurz2')); return; }
      burKnopf.disabled = true;
      burKnopf.textContent = t('burSuche');
      const vorher = new Set(z.auswahl);
      let gefunden = burAuswahl(z.flaechen, bur);
      try {
        const extra = await flaechenNachBur(bur);
        if (nummer !== this.nummer) return;
        if (extra.length) {
          z.flaechen = flaechenVereinen(z.flaechen, extra);
          gefunden = burAuswahl(z.flaechen, bur);
          if (gefunden.length === 0) gefunden = extra.map((f) => f.schluessel); // Attribut bur_nr fehlt in der Antwort
        }
      } catch {
        /* nur lokale Treffer verwenden */
      }
      burKnopf.disabled = false;
      burKnopf.textContent = t('burUebernehmen');
      if (nummer !== this.nummer) return;
      if (gefunden.length === 0) { toast(t('burNichtGefunden')); return; }
      for (const k of gefunden) z.auswahl.add(k);
      aenderung();
      const gewaehlt = z.flaechen.filter((f) => gefunden.includes(f.schluessel));
      const r = rahmenVereinen(gewaehlt.map((f) => rahmen(f.geometrie)));
      if (r && basis && z.ansicht === 'karte') void basis.zeigen(r, { schraegGrad: 90, dauer: 1 });
      toast(t('burGewaehlt', { n: gefunden.length, bur }), { text: t('rueckgaengig'), fn: () => { z.auswahl = vorher; aenderung(); } });
    };

    const weiter = this.fuss(
      { text: t('weiter'), fn: () => { this.namenVorbereiten(); this.gehe('namen'); }, aus: true },
      { text: t('ohneKarte'), fn: () => this.ohneKarteWeiter() },
    );

    this.inhaltEl.append(
      h('div', { class: 'einr-titel kompakt' }, h('h1', {}, t('felderTitel')), h('p', {}, t('felderText'))),
      umschalter, kartenFlaeche, flaeche, status, statusAktion, zaehler, leerKnopf,
      h('div', { class: 'einr-bur' },
        h('label', { class: 'einr-bur-label' }, t('burNummer'), h('span', { class: 'einr-bur-hilfe' }, t('burHilfe'))),
        h('div', { class: 'einr-bur-zeile' }, burFeld, burKnopf)),
    );
    zaehlerAktualisieren();
    ansichtZeigen();
    if (z.laden === 'bereit' || z.laden === 'fehler') void laden();
    else if (z.laden === 'fertig') status.textContent = z.flaechen.length === 0 ? t('keineFlaechen') : t('flaechenGefunden', { n: z.flaechen.length });
    else if (z.laden === 'laeuft') status.textContent = t('flaechenLaden');
  }

  // ------------------------------------------------------------ 4 Namen

  private gewaehlteFlaechen(): BlwFlaeche[] {
    return this.sortiert().filter((f) => this.z.auswahl.has(f.schluessel));
  }

  private namenVorbereiten(): void {
    const gewaehlt = this.gewaehlteFlaechen();
    const standard = standardNamen(gewaehlt, t('feldVorlage'));
    for (const f of gewaehlt) if (!this.z.namen.get(f.schluessel)?.trim()) this.z.namen.set(f.schluessel, standard.get(f.schluessel)!);
  }

  private schrittNamen(): void {
    const gewaehlt = this.gewaehlteFlaechen();
    this.namenVorbereiten();
    const liste = h('div', { class: 'gruppe einr-namen' }, gewaehlt.map((f) => {
      const eingabe = h('input', { class: 'einr-name-eingabe', type: 'text', value: this.z.namen.get(f.schluessel) ?? '', 'aria-label': t('feldName'), autocomplete: 'off', enterkeyhint: 'next' }) as HTMLInputElement;
      eingabe.addEventListener('input', () => this.z.namen.set(f.schluessel, eingabe.value));
      eingabe.addEventListener('focus', () => eingabe.select());
      return h('div', { class: 'einr-name-zeile' }, eingabe,
        h('span', { class: 'einr-name-unter' }, [nutzungText(f, sprache()), flaecheText(f.flaecheM2 / 100)].filter(Boolean).join(' · ')));
    }));
    this.inhaltEl.append(this.titel('✏️', t('namenTitel'), t('namenText')), liste);
    this.fuss({ text: t('weiter'), fn: () => this.gehe('label') });
  }

  // ------------------------------------------------------------ 5 Label und Speichern

  private schrittLabel(): void {
    const z = this.z;
    if (!z.betriebName) z.betriebName = betriebsnameVorschlag(z.adresse ? ortAusLabel(z.adresse.text).strasse : '');
    const name = h('input', { class: 'einr-name-eingabe voll', type: 'text', value: z.betriebName, placeholder: t('betriebPlatzhalter'), 'aria-label': t('betriebName'), autocomplete: 'off' }) as HTMLInputElement;
    name.addEventListener('input', () => { z.betriebName = name.value; });

    const wahl = <T extends string | number>(titel: string, werte: { wert: T; name: string; text: string }[], aktuell: T, fn: (w: T) => void) => {
      const gruppe = h('div', { class: 'einr-wahl', role: 'radiogroup', 'aria-label': titel });
      const knoepfe = werte.map((w) => {
        const b = h('button', { class: `einr-wahl-karte${w.wert === aktuell ? ' aktiv' : ''}`, role: 'radio', 'aria-checked': String(w.wert === aktuell),
          onClick: () => {
            fn(w.wert);
            for (const k of knoepfe) { k.classList.remove('aktiv'); k.setAttribute('aria-checked', 'false'); }
            b.classList.add('aktiv');
            b.setAttribute('aria-checked', 'true');
          } },
        h('span', { class: 'einr-wahl-punkt', 'aria-hidden': 'true' }),
        h('span', { class: 'einr-wahl-text' }, h('strong', {}, w.name), h('span', {}, w.text)));
        return b;
      });
      gruppe.append(...knoepfe);
      return gruppe;
    };

    const zonen = h('div', { class: 'chip-wolke gross', role: 'radiogroup', 'aria-label': t('zone') },
      ZONEN.map((o) => h('button', { class: `chip${o.wert === z.zone ? ' aktiv' : ''}`, role: 'radio', 'aria-checked': String(o.wert === z.zone),
        onClick: (e: Event) => {
          z.zone = o.wert;
          for (const k of zonen.children) { k.classList.remove('aktiv'); k.setAttribute('aria-checked', 'false'); }
          (e.currentTarget as HTMLElement).classList.add('aktiv');
          (e.currentTarget as HTMLElement).setAttribute('aria-checked', 'true');
        } }, t(o.text))));

    this.inhaltEl.append(
      this.titel('🏷️', t('labelTitel'), t('labelText')),
      h('h2', { class: 'einr-unterueberschrift' }, t('betriebName')), name,
      h('h2', { class: 'einr-unterueberschrift' }, t('labelUeberschrift')),
      wahl<Label>(t('labelUeberschrift'), [
        { wert: 'oeln', name: t('labelOeln'), text: t('labelOelnText') },
        { wert: 'ip-suisse', name: t('labelIp'), text: t('labelIpText') },
        { wert: 'bio-suisse', name: t('labelBio'), text: t('labelBioText') },
      ], z.label, (w) => { z.label = w; }),
      h('h2', { class: 'einr-unterueberschrift' }, t('varianteUeberschrift')),
      wahl<1 | 2>(t('varianteUeberschrift'), [
        { wert: 1, name: t('variante1'), text: t('variante1Text') },
        { wert: 2, name: t('variante2'), text: t('variante2Text') },
      ], z.variante, (w) => { z.variante = w; }),
      h('h2', { class: 'einr-unterueberschrift' }, t('zone')), zonen,
      h('p', { class: 'gruppe-fuss' }, t('zoneHinweis')),
    );
    const knopf = this.fuss({ text: t('hofAnlegen'), fn: () => void this.speichern(knopf) });
  }

  private async speichern(knopf: HTMLButtonElement): Promise<void> {
    const z = this.z;
    if (z.speichert) return;
    z.speichert = true;
    knopf.disabled = true;
    knopf.textContent = t('speichert');
    try {
      const a = z.adresse;
      const o = a ? ortAusLabel(a.text) : { strasse: '' };
      const ort = a?.ort ?? o.ort ?? '';
      const gemeinde = a ? await gemeindeLaden(a.lon, a.lat, { timeoutMs: 4000 }) : {};
      const gewaehlt = z.ohneKarte ? [] : this.gewaehlteFlaechen();
      const betrieb = await sammlung('betriebe').speichern(betriebEntwurf({
        name: z.betriebName, adresse: o.strasse || a?.text || '', plz: a?.plz ?? o.plz ?? '', ort,
        gemeinde: gemeinde.gemeinde, kanton: gemeinde.kanton ?? a?.kanton,
        standort: a ? [a.lon, a.lat] : undefined, burNr: burAusAuswahl(z.flaechen, z.auswahl) ?? (z.burNr.replace(/\D/g, '').length >= 4 ? z.burNr.trim() : undefined),
        label: z.label, oelnVariante: z.variante, hoehenzone: z.zone,
      }));
      // Erst jetzt gibt es einen aktiven Betrieb – Felder und Anbau hängen daran.
      einstellungenAendern({ aktiverBetriebId: betrieb.id });
      const jahr = new Date().getFullYear();
      const entwuerfe = gewaehlt.map((f) => feldEntwurf(f, z.namen.get(f.schluessel) ?? '', neueId(), jahr));
      if (entwuerfe.length) {
        await sammlung('felder', betrieb.id).speichernViele(entwuerfe.map((e) => e.feld));
        const anbau = entwuerfe.flatMap((e) => (e.anbau ? [e.anbau] : []));
        if (anbau.length) await sammlung('anbau', betrieb.id).speichernViele(anbau);
      }
      toast(entwuerfe.length ? t('angelegtMitFeldern', { n: entwuerfe.length }) : t('angelegtOhneFelder'));
      this.z.verlauf = [];
      navigieren('hof');
    } catch (e) {
      console.error('Einrichtung speichern:', e);
      z.speichert = false;
      knopf.disabled = false;
      knopf.textContent = t('hofAnlegen');
      toast(t('speichernFehler'));
    }
  }
}

function fehlerText(e: unknown): string {
  if (e instanceof NetzFehler) {
    if (e.art === 'zeit') return t('fehlerZeit');
    if (e.art === 'offline') return navigator.onLine === false ? t('fehlerOffline') : t('fehlerNetz');
    if (e.art === 'status') return t('fehlerServer');
  }
  return t('fehlerNetz');
}
