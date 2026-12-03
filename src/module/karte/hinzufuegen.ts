// Tab «Hof», Modus «Felder hinzufügen»: amtliche Nutzungsflächen (BLW) dort laden, wo die Karte gerade steht,
// antippen und als neue Felder übernehmen. So lassen sich auch Felder an einem anderen Ort nachtragen.
import { neueId } from '../../kern/id';
import { flaecheText, zahl } from '../../kern/einheiten';
import { sammlung } from '../../kern/speicher';
import type { Betrieb, Feld } from '../../kern/typen';
import { sprache } from '../../i18n';
import { h, leeren } from '../../ui/dom';
import { icon } from '../../ui/icons';
import { suchfeld } from '../../ui/seite';
import { toast } from '../../ui/toast';
import {
  NetzFehler, adressenSuchen, auswahlSumme, feldEntwurf, flaechenLaden, flaechenNachBur, flaechenVereinen, nutzungText, type BlwFlaeche,
} from './blw';
import { punktInFlaeche, rahmen, rahmenUmPunkt, rahmenVereinen, type Rahmen } from './geometrie';
import { t } from './texte';
import { FlaechenEbene, type Basiskarte, type FlaecheDarstellung } from './viewer';

const GRAU = '#9e9e9e';
const GRUEN = '#34c759';
/** Grösster Umkreis, der auf einmal geladen wird (BLW liefert höchstens 8 × 200 Flächen). */
const MAX_RADIUS_M = 1200;
/** Darüber ist die Kamera zu weit weg, um einzelne Flächen sinnvoll anzutippen. */
const MAX_HOEHE_M = 5000;

export interface HinzufuegenKontext {
  felder: () => Feld[];
  betrieb: () => Betrieb | undefined;
  /** Modus verlassen; `neu` = IDs der angelegten Felder. */
  beenden: (neu: string[]) => void;
}

/** Nächster freier Standardname «Feld n» (zählt bei den vorhandenen weiter). */
export function naechsteFeldNummer(namen: string[], vorlage: string): number {
  const muster = new RegExp(`^${vorlage.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+(\\d+)$`);
  return namen.reduce((max, n) => Math.max(max, Number(muster.exec(n.trim())?.[1] ?? 0)), 0) + 1;
}

/** Fläche schon als Feld vorhanden? (gleiche BLW-Kennung oder ihre Mitte liegt in einem Feld) */
export function schonVorhanden(f: BlwFlaeche, felder: Feld[]): boolean {
  return felder.some((x) => x.blw?.id === f.id || (!!x.geometrie && punktInFlaeche(f.mitte, x.geometrie)));
}

export class FelderHinzufuegen {
  readonly el = h('div', { class: 'hinzu' });
  private statusEl = h('p', { class: 'hof-blatt-zeile hinzu-status', role: 'status', 'aria-live': 'polite' });
  private trefferEl = h('div', { class: 'gruppe hinzu-treffer versteckt' });
  private knopfEl: HTMLButtonElement;
  private burKnopfEl: HTMLButtonElement;
  private ebene: FlaechenEbene;
  private flaechen: BlwFlaeche[] = [];
  private auswahl = new Set<string>();
  private geladen: Rahmen[] = [];
  private laeuft?: AbortController;
  private sucheCtrl?: AbortController;
  private sucheTimer?: number;
  private abmelden: (() => void)[] = [];
  private meldung: string = t('hinzuHinweis');
  private beendet = false;

  constructor(private basis: Basiskarte, private k: HinzufuegenKontext) {
    this.ebene = new FlaechenEbene(basis, 0);
    const suche = suchfeld(t('hinzuOrtSuchen'), '', (text) => this.suchen(text));
    suche.input.setAttribute('autocomplete', 'off');
    this.knopfEl = h('button', { class: 'knopf-primaer', disabled: true, onClick: () => void this.speichern() }, t('hinzuUebernehmenLeer')) as HTMLButtonElement;
    this.burKnopfEl = h('button', { class: 'text-knopf hof-blatt-mehr', onClick: () => void this.burLaden() }, t('hinzuBur', { bur: k.betrieb()?.burNr ?? '' })) as HTMLButtonElement;
    this.el.append(
      h('div', { class: 'hinzu-kopf' },
        h('h2', {}, t('hinzuTitel')),
        h('button', { class: 'hof-blatt-zu', 'aria-label': t('abbrechen'), onClick: () => this.beenden([]) }, icon('kreuz'))),
      h('div', { class: 'hinzu-suche' }, suche.el),
      this.trefferEl,
      this.statusEl,
      h('div', { class: 'hof-blatt-knoepfe' },
        this.knopfEl,
        h('button', { class: 'knopf-sekundaer schmal', onClick: () => this.beenden([]) }, t('abbrechen'))),
      ...(k.betrieb()?.burNr ? [this.burKnopfEl] : []),
    );
    this.abmelden.push(basis.beiBewegungEnde(() => void this.sichtLaden()));
    this.aktualisieren();
    void this.sichtLaden();
  }

  // ------------------------------------------------------------ Laden

  /** Flächen um die aktuelle Bildmitte laden (nur was noch fehlt). */
  private async sichtLaden(): Promise<void> {
    if (this.beendet) return;
    const sicht = this.basis.sichtBereich();
    if (!sicht) return;
    if (sicht.hoeheM > MAX_HOEHE_M) {
      this.meldung = t('hinzuNaeher');
      this.aktualisieren();
      return;
    }
    const r = rahmenUmPunkt(sicht.mitte[0], sicht.mitte[1], Math.min(MAX_RADIUS_M, Math.max(300, sicht.radiusM)));
    if (this.geladen.some((g) => g[0] <= r[0] && g[1] <= r[1] && g[2] >= r[2] && g[3] >= r[3])) {
      this.meldung = t('hinzuHinweis');
      this.aktualisieren();
      return;
    }
    this.laeuft?.abort();
    const ctrl = new AbortController();
    this.laeuft = ctrl;
    this.meldung = t('flaechenLaden');
    this.aktualisieren();
    try {
      const neu = await flaechenLaden(r, { sprache: sprache(), signal: ctrl.signal, beiSeite: (bisher) => { if (!ctrl.signal.aborted) this.dazu(bisher); } });
      if (ctrl.signal.aborted || this.beendet) return;
      this.dazu(neu);
      this.geladen.push(r);
      this.meldung = t('hinzuHinweis');
    } catch (e) {
      if (ctrl.signal.aborted || this.beendet || (e instanceof NetzFehler && e.art === 'abgebrochen')) return;
      this.meldung = navigator.onLine === false ? t('fehlerOffline') : t('fehlerNetz');
    }
    if (this.laeuft === ctrl) this.laeuft = undefined;
    this.aktualisieren();
  }

  /** Neue Flächen aufnehmen; schon vorhandene Felder werden nicht angeboten. */
  private dazu(liste: BlwFlaeche[]): void {
    const felder = this.k.felder();
    const vorher = this.flaechen.length;
    this.flaechen = flaechenVereinen(this.flaechen, liste.filter((f) => !schonVorhanden(f, felder)));
    if (this.flaechen.length !== vorher) this.ebene.setzen(this.flaechen.map((f) => this.darstellung(f)));
  }

  private async burLaden(): Promise<void> {
    const bur = this.k.betrieb()?.burNr;
    if (!bur) return;
    this.burKnopfEl.disabled = true;
    this.meldung = t('burSuche');
    this.aktualisieren();
    try {
      const liste = (await flaechenNachBur(bur)).filter((f) => !schonVorhanden(f, this.k.felder()));
      if (this.beendet) return;
      this.dazu(liste);
      const neu = liste.filter((f) => !this.auswahl.has(f.schluessel));
      for (const f of liste) this.auswahl.add(f.schluessel);
      for (const f of neu) this.ebene.stilSetzen(this.darstellung(f));
      this.meldung = liste.length ? t('hinzuBurGefunden', { n: liste.length }) : t('hinzuBurNichts');
      const r = rahmenVereinen(liste.map((f) => rahmen(f.geometrie)));
      if (r) void this.basis.zeigen(r, { dauer: 1.2, schraegGrad: 60 });
    } catch {
      this.meldung = t('fehlerNetz');
    }
    this.burKnopfEl.disabled = false;
    this.aktualisieren();
  }

  // ------------------------------------------------------------ Ort suchen

  private suchen(text: string): void {
    clearTimeout(this.sucheTimer);
    this.sucheCtrl?.abort();
    this.trefferEl.classList.add('versteckt');
    if (text.trim().length < 3) return;
    this.sucheTimer = window.setTimeout(async () => {
      const ctrl = new AbortController();
      this.sucheCtrl = ctrl;
      try {
        const liste = (await adressenSuchen(text, { signal: ctrl.signal })).slice(0, 5);
        if (ctrl.signal.aborted || this.beendet) return;
        leeren(this.trefferEl);
        if (!liste.length) { this.meldung = t('keineTreffer'); this.aktualisieren(); return; }
        this.trefferEl.append(...liste.map((a) => h('button', {
          class: 'zeile zeile-knopf', onClick: () => {
            this.trefferEl.classList.add('versteckt');
            (document.activeElement as HTMLElement | null)?.blur();
            // Nach dem Flug lädt beiBewegungEnde die Flächen dort.
            void this.basis.zeigen(rahmenUmPunkt(a.lon, a.lat, 450), { dauer: 1.5, schraegGrad: 60 });
          },
        }, icon('standort', 'zeile-icon'), h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, a.text)))));
        this.trefferEl.classList.remove('versteckt');
      } catch (e) {
        if (ctrl.signal.aborted || (e instanceof NetzFehler && e.art === 'abgebrochen')) return;
        this.meldung = t('fehlerNetz');
        this.aktualisieren();
      }
    }, 350);
  }

  // ------------------------------------------------------------ Auswahl

  private darstellung(f: BlwFlaeche): FlaecheDarstellung {
    const an = this.auswahl.has(f.schluessel);
    return {
      id: `neu:${f.schluessel}`, geometrie: f.geometrie,
      fuellung: an ? GRUEN : GRAU, deckkraft: an ? 0.72 : 0.35,
      linie: an ? '#0b5d10' : '#ffffff', linieBreite: an ? 4 : 1.5,
    };
  }

  /** Tippen auf die Karte. Gibt true zurück, wenn eine Fläche getroffen wurde. */
  geklickt(p: [number, number]): boolean {
    const treffer = this.flaechen.filter((f) => punktInFlaeche(p, f.geometrie)).sort((a, b) => a.flaecheM2 - b.flaecheM2)[0];
    if (!treffer) {
      if (this.k.felder().some((f) => f.geometrie && punktInFlaeche(p, f.geometrie))) toast(t('hinzuSchonFeld'));
      return false;
    }
    if (this.auswahl.has(treffer.schluessel)) this.auswahl.delete(treffer.schluessel);
    else this.auswahl.add(treffer.schluessel);
    this.ebene.stilSetzen(this.darstellung(treffer));
    this.aktualisieren();
    return true;
  }

  private aktualisieren(): void {
    const s = auswahlSumme(this.flaechen, this.auswahl);
    const gewaehlt = this.flaechen.filter((f) => this.auswahl.has(f.schluessel));
    const einzeln = gewaehlt.length === 1 ? ` · ${nutzungText(gewaehlt[0], sprache()) || t('ohneNutzung')}` : '';
    this.statusEl.textContent = s.anzahl === 0 ? this.meldung : `${t(s.anzahl === 1 ? 'zaehlerEins' : 'zaehlerMehr', { n: s.anzahl, ha: zahl(s.ha, 1) })}${einzeln}`;
    this.knopfEl.disabled = s.anzahl === 0;
    this.knopfEl.textContent = s.anzahl === 0 ? t('hinzuUebernehmenLeer') : t(s.anzahl === 1 ? 'hinzuUebernehmenEins' : 'hinzuUebernehmenMehr', { n: s.anzahl });
  }

  // ------------------------------------------------------------ Speichern

  private async speichern(): Promise<void> {
    const gewaehlt = this.flaechen.filter((f) => this.auswahl.has(f.schluessel));
    if (!gewaehlt.length) return;
    this.knopfEl.disabled = true;
    try {
      const vorlage = t('feldVorlage');
      let nr = naechsteFeldNummer(this.k.felder().map((f) => f.name), vorlage);
      const jahr = new Date().getFullYear();
      const entwuerfe = gewaehlt.map((f) => feldEntwurf(f, `${vorlage} ${nr++}`, neueId(), jahr));
      const felder = await sammlung('felder').speichernViele(entwuerfe.map((e) => e.feld));
      const anbau = entwuerfe.flatMap((e) => (e.anbau ? [e.anbau] : []));
      const anbauNeu = anbau.length ? await sammlung('anbau').speichernViele(anbau) : [];
      const n = felder.length;
      toast(t(n === 1 ? 'hinzuFertigEins' : 'hinzuFertigMehr', { n, flaeche: flaecheText(felder.reduce((s, f) => s + f.flaecheAren, 0)) }), {
        text: t('rueckgaengig'),
        fn: async () => {
          for (const a of anbauNeu) await sammlung('anbau').loeschen(a.id);
          for (const f of felder) await sammlung('felder').loeschen(f.id);
        },
      });
      this.beenden(felder.map((f) => f.id));
    } catch (e) {
      console.error('Felder hinzufügen:', e);
      toast(t('speichernFehler'));
      this.knopfEl.disabled = false;
    }
  }

  beenden(neu: string[]): void {
    if (this.beendet) return;
    this.aufraeumen();
    this.k.beenden(neu);
  }

  /** Ebene und Beobachter entfernen (auch wenn die Ansicht verlassen wird). */
  aufraeumen(): void {
    if (this.beendet) return;
    this.beendet = true;
    this.laeuft?.abort();
    this.sucheCtrl?.abort();
    clearTimeout(this.sucheTimer);
    for (const f of this.abmelden.splice(0)) f();
    this.ebene.leeren();
  }
}
