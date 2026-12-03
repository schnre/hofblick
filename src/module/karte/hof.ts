// Tab «Hof»: 3D-Karte mit den eigenen Feldern in Kulturfarben, Info-Blatt, Mehrfachauswahl, Ebenen und Legende.
import { befehl, navigieren, routeLesen, type Ansicht } from '../../app/registry';
import { aktiverBetriebId, einstellungen, einstellungenAendern, einstellungenBeobachten, zuletztLesen, zuletztMerken } from '../../kern/betrieb';
import { flaecheText } from '../../kern/einheiten';
import { mehrsprachig } from '../../i18n';
import { beobachten, sammlung } from '../../kern/speicher';
import type { Betrieb, Feld } from '../../kern/typen';
import { h, leeren } from '../../ui/dom';
import { icon, type IconName } from '../../ui/icons';
import { leer, segmente } from '../../ui/seite';
import { toast } from '../../ui/toast';
import { kulturFarbe, kulturHolen } from '../agronomie';
import { punktInFlaeche, rahmen, rahmenUmPunkt, rahmenVereinen, type Position, type Rahmen } from './geometrie';
import { kulturenProFeld, legende, type KulturInfo } from './hofdaten';
import { FelderHinzufuegen } from './hinzufuegen';
import { t } from './texte';
import { felderZusammenfuehren } from './zusammenfuehren';
import { Basiskarte, FlaechenEbene, karteErstellen, standortMarke, webglVerfuegbar, type FlaecheDarstellung, type Hintergrund } from './viewer';
import './karte.css';

interface EbenenWahl { hintergrund: Hintergrund; blw: boolean; gebaeude: boolean }
const STANDARD_EBENEN: EbenenWahl = { hintergrund: 'luftbild', blw: false, gebaeude: true };
const SCHWEIZ: Rahmen = [5.95, 45.8, 10.5, 47.8];

let aktuelleAnsicht: HofAnsicht | undefined;

/** Befehl «karte-zeigen»: zum Feld fliegen (wechselt bei Bedarf zum Tab «Hof»). */
export function karteZeigen(feldId: string | undefined): void {
  if (aktuelleAnsicht && routeLesen().name === 'hof') void aktuelleAnsicht.zeigeFeld(feldId);
  else navigieren('hof', feldId ?? '');
}

export function hofAnsichtBauen(): Ansicht {
  const a = new HofAnsicht();
  aktuelleAnsicht = a;
  return a.schnittstelle();
}

class HofAnsicht {
  private el = h('section', { class: 'hof vollbild', 'aria-label': t('titel') });
  private karteEl = h('div', { class: 'hof-karte' });
  private ladeEl = h('div', { class: 'hof-laden', role: 'status' },
    h('div', { class: 'hof-spinner', 'aria-hidden': 'true' }), h('p', { class: 'hof-laden-text' }, t('laden')), h('p', { class: 'hof-laden-unter' }, t('ladenHinweis')));
  private fehlerEl = h('div', { class: 'hof-fehler versteckt' });
  private creditsEl = h('span', { class: 'hof-cesium-credits' });
  private knoepfeEl = h('div', { class: 'hof-knoepfe versteckt' });
  private auswahlKnopfEl = h('button', { class: 'karten-knopf breit', onClick: () => this.auswahlUmschalten() });
  private offlineEl = h('div', { class: 'hof-offline versteckt', role: 'status' }, t('offlineHinweis'));
  private panelEl = h('div', { class: 'hof-panel versteckt' });
  private blattEl = h('div', { class: 'hof-blatt versteckt' });
  private ansichtKnopf!: HTMLButtonElement;

  private basis?: Basiskarte;
  private ebene?: FlaechenEbene;
  private aufbauen?: Promise<void>;
  private betrieb?: Betrieb;
  private felder: Feld[] = [];
  private infos = new Map<string, KulturInfo | undefined>();
  private schmutzig = true;
  private aktiv = false;
  private panel: 'ebenen' | 'legende' | undefined;
  private infoId: string | undefined;
  private auswahlModus = false;
  private gewaehlt = new Set<string>();
  private wunschFeld: string | undefined;
  private hinzu?: FelderHinzufuegen;
  private fuehrtZusammen = false;
  private ebenenWahl: EbenenWahl = { ...STANDARD_EBENEN, ...(zuletztLesen<Partial<EbenenWahl>>('karte.ebenen') ?? {}) };
  private abmelden: (() => void)[] = [];

  constructor() {
    this.ansichtKnopf = h('button', { class: 'karten-knopf', onClick: () => this.ansichtWechseln() }) as HTMLButtonElement;
    const knopf = (name: IconName, label: string, fn: () => void) =>
      h('button', { class: 'karten-knopf', 'aria-label': label, title: label, onClick: fn, 'data-aktion': name }, icon(name));
    this.knoepfeEl.append(
      knopf('ebenen', t('ebenen'), () => this.panelUmschalten('ebenen')),
      this.ansichtKnopf,
      knopf('standort', t('zumHof'), () => void this.zumHof()),
      knopf('liste', t('legende'), () => this.panelUmschalten('legende')),
      knopf('plus', t('felderHinzufuegen'), () => this.hinzufuegenStarten()),
    );
    const unten = h('div', { class: 'hof-unten' },
      h('div', { class: 'hof-quelle' }, h('span', {}, t('quelle')), this.creditsEl),
      this.blattEl);
    this.el.append(this.karteEl, this.ladeEl, this.fehlerEl, this.knoepfeEl, this.auswahlKnopfEl, this.offlineEl, this.panelEl, unten);
    this.auswahlKnopfEl.classList.add('versteckt');
    this.ansichtKnopfAktualisieren();
    this.auswahlKnopfAktualisieren();
    this.abmelden.push(
      beobachten('felder', () => this.datenGeaendert()),
      beobachten('anbau', () => this.datenGeaendert()),
      einstellungenBeobachten(() => void this.modusAnwenden()),
    );
    const netz = () => this.offlineEl.classList.toggle('versteckt', navigator.onLine !== false);
    window.addEventListener('online', netz);
    window.addEventListener('offline', netz);
    netz();
  }

  schnittstelle(): Ansicht {
    return {
      el: this.el,
      titel: () => t('titel'),
      anzeigen: (arg) => this.anzeigen(arg),
      verlassen: () => this.verlassen(),
    };
  }

  // ------------------------------------------------------------ Lebenszyklus

  private async anzeigen(arg: string): Promise<void> {
    this.aktiv = true;
    if (arg) this.wunschFeld = arg;
    if (!this.aufbauen) this.aufbauen = this.starten();
    await this.aufbauen;
    if (!this.aktiv) return;
    if (this.basis) {
      this.basis.pausieren(false);
      if (this.schmutzig) await this.datenLaden();
      this.zeichnen();
    }
    if (this.wunschFeld) {
      const id = this.wunschFeld;
      this.wunschFeld = undefined;
      await this.zeigeFeld(id);
    }
  }

  private verlassen(): void {
    this.aktiv = false;
    this.hinzu?.beenden([]);
    this.basis?.pausieren(true);
    document.body.classList.remove('hof-blatt-offen');
  }

  private async starten(): Promise<void> {
    this.fehlerEl.classList.add('versteckt');
    this.ladeEl.classList.remove('versteckt');
    if (!webglVerfuegbar()) return this.fehlerZeigen(t('fehlerWebgl'));
    try {
      await this.datenLaden();
    } catch {
      /* ohne Betrieb: leere Karte */
    }
    try {
      const e = einstellungen();
      this.basis = await karteErstellen(this.karteEl, {
        modus3d: e.karte3d,
        gelaende: true,
        hintergrund: this.ebenenWahl.hintergrund,
        creditContainer: this.creditsEl,
        start: this.startRahmen(),
      });
    } catch (fehler) {
      console.error('Karte konnte nicht gestartet werden:', fehler);
      this.basis = undefined;
      return this.fehlerZeigen(navigator.onLine === false ? t('fehlerOffline') : t('fehlerStart'));
    }
    const basis = this.basis;
    this.ebene = new FlaechenEbene(basis);
    basis.beiKlick((p) => this.geklickt(p));
    basis.blwSetzen(this.ebenenWahl.blw);
    basis.gebaeudeSetzen(this.ebenenWahl.gebaeude && basis.ist3d());
    if (this.betrieb?.standort) standortMarke(basis, this.betrieb.standort, this.betrieb.name || t('hof'));
    this.zeichnen();
    await this.startAnsicht();
    // Ladeanzeige stehen lassen, bis das Luftbild scharf ist (höchstens kurz), statt eine leere Fläche zu zeigen.
    await basis.aufKacheln(2500);
    this.ladeEl.classList.add('versteckt');
    this.knoepfeEl.classList.remove('versteckt');
    this.auswahlKnopfEl.classList.remove('versteckt');
    this.blattAktualisieren();
    basis.render();
  }

  private fehlerZeigen(text: string): void {
    this.ladeEl.classList.add('versteckt');
    leeren(this.fehlerEl);
    this.fehlerEl.append(
      leer('🗺️', t('fehlerTitel'), text, h('div', { class: 'hof-fehler-knoepfe' },
        h('button', { class: 'knopf-primaer', onClick: () => navigieren('felder') }, t('zurFeldliste')),
        h('button', { class: 'knopf-sekundaer', onClick: () => { this.aufbauen = undefined; void this.anzeigen(''); } }, t('nochmals')))),
    );
    this.fehlerEl.classList.remove('versteckt');
    this.knoepfeEl.classList.add('versteckt');
    this.auswahlKnopfEl.classList.add('versteckt');
  }

  // ------------------------------------------------------------ Daten

  private datenGeaendert(): void {
    this.schmutzig = true;
    if (this.aktiv && this.basis) void this.datenLaden().then(() => this.zeichnen());
  }

  private async datenLaden(): Promise<void> {
    const id = aktiverBetriebId();
    if (!id) return;
    this.schmutzig = false;
    const [betrieb, felder, anbau] = await Promise.all([
      sammlung('betriebe').holen(id), sammlung('felder').alle(), sammlung('anbau').alle(),
    ]);
    this.betrieb = betrieb;
    this.felder = felder.filter((f) => f.aktiv !== false);
    this.infos = kulturenProFeld(this.felder, anbau, new Date().getFullYear());
    // Gelöschte Felder aus Auswahl und Info nehmen.
    for (const gid of [...this.gewaehlt]) if (!this.felder.some((f) => f.id === gid)) this.gewaehlt.delete(gid);
    if (this.infoId && !this.felder.some((f) => f.id === this.infoId)) this.infoId = undefined;
  }

  private darstellung(f: Feld): FlaecheDarstellung | undefined {
    if (!f.geometrie) return undefined;
    const markiert = this.gewaehlt.has(f.id) || (!this.auswahlModus && this.infoId === f.id);
    return {
      id: f.id,
      geometrie: f.geometrie,
      fuellung: kulturFarbe(this.infos.get(f.id)?.kultur),
      deckkraft: markiert ? 0.78 : 0.55,
      linie: markiert ? '#ffeb3b' : '#ffffff',
      linieBreite: markiert ? 5 : 2.5,
      beschriftung: f.name,
    };
  }

  private zeichnen(): void {
    if (!this.ebene) return;
    this.ebene.setzen(this.felder.map((f) => this.darstellung(f)).filter((d): d is FlaecheDarstellung => !!d));
    this.blattAktualisieren();
    if (this.panel === 'legende') this.panelAufbauen();
  }

  private stilAktualisieren(id: string): void {
    const f = this.felder.find((x) => x.id === id);
    const d = f && this.darstellung(f);
    if (d) this.ebene?.stilSetzen(d);
  }

  // ------------------------------------------------------------ Kamera

  private feldRahmen(): Rahmen | undefined {
    return rahmenVereinen(this.felder.filter((f) => f.geometrie).map((f) => rahmen(f.geometrie!)));
  }

  /** Was beim Öffnen zu sehen ist: alle Felder samt Hof, sonst die Umgebung des Hofs. */
  private startRahmen(): Rahmen | undefined {
    const felder = this.feldRahmen();
    const standort = this.betrieb?.standort;
    if (felder) return standort ? rahmenVereinen([felder, rahmenUmPunkt(standort[0], standort[1], 60)])! : felder;
    if (standort) return rahmenUmPunkt(standort[0], standort[1], 450);
    return undefined;
  }

  private async startAnsicht(): Promise<void> {
    const basis = this.basis;
    if (!basis) return;
    const r = this.startRahmen();
    if (r) await basis.zeigen(r);
    else await basis.zeigen(SCHWEIZ, { schraegGrad: 90 });
  }

  private async zumHof(): Promise<void> {
    this.panelSchliessen();
    const standort = this.betrieb?.standort;
    if (standort) await this.basis?.zeigen(rahmenUmPunkt(standort[0], standort[1], 450), { dauer: 1.2 });
    else await this.startAnsicht();
  }

  /** Zum Feld fliegen und sein Info-Blatt öffnen. */
  async zeigeFeld(feldId: string | undefined): Promise<void> {
    if (!feldId) return;
    if (!this.aufbauen) {
      this.wunschFeld = feldId;
      return;
    }
    await this.aufbauen;
    if (this.schmutzig) await this.datenLaden();
    const f = this.felder.find((x) => x.id === feldId);
    if (!f?.geometrie || !this.basis) return;
    this.panelSchliessen();
    this.auswahlModus = false;
    this.gewaehlt.clear();
    this.infoWaehlen(f.id);
    this.zeichnen();
    await this.basis.zeigen(rahmen(f.geometrie), { dauer: 1.4, mindestRadiusM: 70 });
  }

  // ------------------------------------------------------------ Eingaben

  private geklickt(p: Position): void {
    this.panelSchliessen();
    if (this.hinzu) {
      this.hinzu.geklickt(p);
      return;
    }
    const treffer = this.felder
      .filter((f) => f.geometrie && punktInFlaeche(p, f.geometrie))
      .sort((a, b) => a.flaecheAren - b.flaecheAren)[0];
    if (this.auswahlModus) {
      if (!treffer) return;
      if (this.gewaehlt.has(treffer.id)) this.gewaehlt.delete(treffer.id);
      else this.gewaehlt.add(treffer.id);
      this.stilAktualisieren(treffer.id);
      this.blattAktualisieren();
      return;
    }
    if (treffer) this.infoWaehlen(treffer.id);
    else this.infoWaehlen(undefined);
  }

  private infoWaehlen(id: string | undefined): void {
    const alt = this.infoId;
    this.infoId = id;
    if (alt) this.stilAktualisieren(alt);
    if (id) this.stilAktualisieren(id);
    this.blattAktualisieren();
  }

  private auswahlUmschalten(an = !this.auswahlModus): void {
    this.auswahlModus = an;
    this.panelSchliessen();
    const alleBisher = [...this.gewaehlt, ...(this.infoId ? [this.infoId] : [])];
    if (!an) this.gewaehlt.clear();
    this.infoId = undefined;
    for (const id of alleBisher) this.stilAktualisieren(id);
    this.auswahlKnopfAktualisieren();
    this.blattAktualisieren();
  }

  private auswahlKnopfAktualisieren(): void {
    leeren(this.auswahlKnopfEl);
    this.auswahlKnopfEl.append(icon(this.auswahlModus ? 'haken' : 'liste'), h('span', {}, this.auswahlModus ? t('auswahlFertig') : t('auswaehlen')));
    this.auswahlKnopfEl.setAttribute('aria-pressed', String(this.auswahlModus));
    this.auswahlKnopfEl.classList.toggle('aktiv', this.auswahlModus);
  }

  // ------------------------------------------------------------ 2D/3D

  private ansichtKnopfAktualisieren(): void {
    const ist3d = einstellungen().karte3d;
    this.ansichtKnopf.textContent = ist3d ? '2D' : '3D';
    const label = ist3d ? t('auf2d') : t('auf3d');
    this.ansichtKnopf.setAttribute('aria-label', label);
    this.ansichtKnopf.title = label;
  }

  private ansichtWechseln(): void {
    einstellungenAendern({ karte3d: !einstellungen().karte3d });
  }

  private async modusAnwenden(): Promise<void> {
    this.ansichtKnopfAktualisieren();
    const basis = this.basis;
    if (!basis) return;
    const an = einstellungen().karte3d;
    if (an === basis.ist3d()) return;
    await basis.modusSetzen(an);
    basis.gebaeudeSetzen(this.ebenenWahl.gebaeude && an);
    if (this.panel === 'ebenen') this.panelAufbauen();
    const f = this.infoId ? this.felder.find((x) => x.id === this.infoId) : undefined;
    if (f?.geometrie) await basis.zeigen(rahmen(f.geometrie), { mindestRadiusM: 70 });
    else await this.startAnsicht();
  }

  // ------------------------------------------------------------ Panels (Ebenen, Legende)

  private panelUmschalten(art: 'ebenen' | 'legende'): void {
    if (this.panel === art) return this.panelSchliessen();
    this.panel = art;
    this.panelAufbauen();
  }

  private panelSchliessen(): void {
    this.panel = undefined;
    this.panelEl.classList.add('versteckt');
  }

  private ebenenSpeichern(): void {
    zuletztMerken('karte.ebenen', this.ebenenWahl);
  }

  private panelAufbauen(): void {
    leeren(this.panelEl);
    if (!this.panel) return;
    const kopf = (titel: string) => h('div', { class: 'hof-panel-kopf' },
      h('h2', {}, titel),
      h('button', { class: 'hof-panel-zu', 'aria-label': t('schliessen'), onClick: () => this.panelSchliessen() }, icon('kreuz')));
    if (this.panel === 'ebenen') {
      const schalterZeile = (titel: string, unter: string | undefined, an: boolean, fn: (an: boolean) => void, aus = false) => {
        const input = h('input', { type: 'checkbox', role: 'switch', class: 'schalter', 'aria-label': titel }) as HTMLInputElement;
        input.checked = an;
        input.disabled = aus;
        input.addEventListener('change', () => fn(input.checked));
        return h('label', { class: 'zeile' }, h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, titel), unter ? h('span', { class: 'zeile-unter' }, unter) : null), input);
      };
      this.panelEl.append(
        kopf(t('ebenen')),
        h('div', { class: 'hof-panel-segmente' }, segmente<Hintergrund>(
          [{ wert: 'luftbild', name: t('luftbild') }, { wert: 'karte', name: t('landeskarte') }],
          this.ebenenWahl.hintergrund,
          (w) => { this.ebenenWahl.hintergrund = w; this.ebenenSpeichern(); this.basis?.hintergrundSetzen(w); },
          t('hintergrund'))),
        h('div', { class: 'gruppe' },
          schalterZeile(t('blwFlaechen'), t('blwFlaechenUnter'), this.ebenenWahl.blw, (an) => { this.ebenenWahl.blw = an; this.ebenenSpeichern(); this.basis?.blwSetzen(an); }),
          schalterZeile(t('gebaeude'), this.basis && !this.basis.ist3d() ? t('gebaeudeNur3d') : undefined, this.ebenenWahl.gebaeude,
            (an) => { this.ebenenWahl.gebaeude = an; this.ebenenSpeichern(); this.basis?.gebaeudeSetzen(an && !!this.basis?.ist3d()); },
            !!this.basis && !this.basis.ist3d())),
      );
    } else {
      const eintraege = legende(this.felder, this.infos);
      this.panelEl.append(
        kopf(t('legendeTitel')),
        eintraege.length === 0
          ? h('p', { class: 'hof-panel-leer' }, t('legendeLeer'))
          : h('div', { class: 'gruppe' }, eintraege.map((e) =>
            h('div', { class: 'zeile' },
              h('span', { class: 'kultur-punkt', style: `--kultur:${kulturFarbe(e.kultur)}` }),
              h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, e.kultur ? mehrsprachig(kulturHolen(e.kultur).name) : t('ohneKultur')),
                h('span', { class: 'zeile-unter' }, t(e.anzahl === 1 ? 'felderEins' : 'felderMehr', { n: e.anzahl }))),
              h('span', { class: 'zeile-unter' }, flaecheText(e.aren))))),
      );
    }
    this.panelEl.classList.remove('versteckt');
  }

  // ------------------------------------------------------------ Info-Blatt unten

  private blattAktualisieren(): void {
    if (this.hinzu) {
      // Dasselbe Element stehen lassen, sonst verliert das Suchfeld beim Tippen den Fokus.
      if (this.blattEl.firstChild !== this.hinzu.el || this.blattEl.childNodes.length !== 1) {
        leeren(this.blattEl);
        this.blattEl.append(this.hinzu.el);
      }
      this.blattEl.classList.remove('versteckt');
      document.body.classList.toggle('hof-blatt-offen', this.aktiv);
      return;
    }
    leeren(this.blattEl);
    let sichtbar = true;
    const feld = this.infoId ? this.felder.find((f) => f.id === this.infoId) : undefined;
    if (this.auswahlModus) {
      const n = this.gewaehlt.size;
      const aren = this.felder.filter((f) => this.gewaehlt.has(f.id)).reduce((s, f) => s + f.flaecheAren, 0);
      this.blattEl.append(
        h('p', { class: 'hof-blatt-zeile', role: 'status' },
          n === 0 ? t('auswahlHinweis') : `${t(n === 1 ? 'auswahlEins' : 'auswahlMehr', { n })} · ${flaecheText(aren)}`),
        h('div', { class: 'hof-blatt-knoepfe' },
          h('button', { class: 'knopf-primaer', disabled: n === 0, onClick: () => this.erfassen([...this.gewaehlt]) }, t(n === 1 ? 'arbeitFuerEins' : 'arbeitFuerMehr', { n })),
          h('button', { class: 'knopf-sekundaer schmal', onClick: () => this.auswahlUmschalten(false) }, t('abbrechen'))),
        ...(n >= 2
          ? [h('button', { class: 'text-knopf hof-blatt-mehr', disabled: this.fuehrtZusammen, onClick: () => void this.zusammenfuehren() },
            this.fuehrtZusammen ? t('zusammenfuehrenLaeuft') : `${t('zusammenfuehren')} (${t('felderMehr', { n })})`)]
          : []),
      );
    } else if (feld) {
      const info = this.infos.get(feld.id);
      const kultur = info ? kulturHolen(info.kultur) : undefined;
      const unter = kultur
        ? `${mehrsprachig(kultur.name)} ${info!.jahr}`
        : t('keineKulturErfasst');
      this.blattEl.append(
        h('div', { class: 'hof-blatt-kopf' },
          h('span', { class: 'kultur-punkt gross', style: `--kultur:${kulturFarbe(info?.kultur)}` }),
          h('div', { class: 'hof-blatt-titel' }, h('h2', {}, feld.name), h('p', {}, `${unter} · ${flaecheText(feld.flaecheAren)}`)),
          h('button', { class: 'hof-blatt-zu', 'aria-label': t('schliessen'), onClick: () => this.infoWaehlen(undefined) }, icon('kreuz'))),
        h('div', { class: 'hof-blatt-knoepfe' },
          h('button', { class: 'knopf-sekundaer', onClick: () => navigieren('feld', feld.id) }, t('feldakte')),
          h('button', { class: 'knopf-primaer', onClick: () => this.erfassen([feld.id]) }, t('arbeitErfassen'))),
        h('button', { class: 'text-knopf hof-blatt-mehr', onClick: () => { this.gewaehlt = new Set([feld.id]); this.auswahlUmschalten(true); } }, t('weitereAuswaehlen')),
      );
    } else if (this.basis && this.felder.length === 0 && !this.aufbauenLaeuft()) {
      this.blattEl.append(
        leer('🌱', t('keineFelderTitel'), t('keineFelderText'), h('div', { class: 'hof-blatt-knoepfe' },
          h('button', { class: 'knopf-primaer', onClick: () => this.hinzufuegenStarten() }, t('felderAufKarte')),
          h('button', { class: 'knopf-sekundaer schmal', onClick: () => navigieren('felder') }, t('zurFeldliste')))),
      );
    } else sichtbar = false;
    this.blattEl.classList.toggle('versteckt', !sichtbar);
    document.body.classList.toggle('hof-blatt-offen', sichtbar && this.aktiv);
  }

  // ------------------------------------------------------------ Felder hinzufügen und zusammenführen

  private hinzufuegenStarten(): void {
    if (!this.basis || this.hinzu) return;
    this.panelSchliessen();
    if (this.auswahlModus) this.auswahlUmschalten(false);
    this.infoWaehlen(undefined);
    this.hinzu = new FelderHinzufuegen(this.basis, {
      felder: () => this.felder,
      betrieb: () => this.betrieb,
      beenden: (neu) => {
        this.hinzu = undefined;
        this.auswahlKnopfEl.classList.remove('versteckt');
        if (neu.length === 1) this.infoWaehlen(neu[0]);
        else this.blattAktualisieren();
      },
    });
    this.auswahlKnopfEl.classList.add('versteckt');
    this.blattAktualisieren();
  }

  private async zusammenfuehren(): Promise<void> {
    const ids = [...this.gewaehlt];
    if (ids.length < 2 || this.fuehrtZusammen) return;
    this.fuehrtZusammen = true;
    this.blattAktualisieren();
    try {
      const ergebnis = await felderZusammenfuehren(ids);
      if (!ergebnis) return;
      const { ziel, rueckgaengig } = ergebnis;
      toast(t('zusammengefuehrt', { n: ids.length, name: ziel.name, flaeche: flaecheText(ziel.flaecheAren) }), {
        text: t('rueckgaengig'), fn: () => void rueckgaengig(),
      });
      this.auswahlUmschalten(false);
      this.infoWaehlen(ziel.id);
    } catch (e) {
      console.error('Felder zusammenführen:', e);
      toast(t('zusammenfuehrenFehler'));
    } finally {
      this.fuehrtZusammen = false;
      this.blattAktualisieren();
    }
  }

  private aufbauenLaeuft(): boolean {
    return !this.ladeEl.classList.contains('versteckt');
  }

  private erfassen(feldIds: string[]): void {
    if (feldIds.length === 0) return;
    if (!befehl('massnahme-erfassen', { feldIds })) toast(t('erfassenFehlt'));
    else if (this.auswahlModus) this.auswahlUmschalten(false);
  }
}
