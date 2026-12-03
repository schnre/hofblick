// Dünne Hülle um CesiumJS: Viewer mit swisstopo-Gelände, Luftbild/Landeskarte, BLW-Flächen und Gebäuden.
// Cesium wird erst beim ersten Öffnen einer Karte geladen (dynamischer Import), damit der App-Start schnell bleibt.
// Keine Cesium-ion-Dienste, keine Standard-Widgets.
import type * as CesiumTypen from 'cesium';
import type { GeoPolygon } from '../../kern/typen';
import { beschriftungspunkt, polygone, rahmenMitte, type Position, type Rahmen } from './geometrie';

export type Cesium = typeof CesiumTypen;

export const URL_GELAENDE = 'https://3d.geo.admin.ch/ch.swisstopo.terrain.3d/v1/';
export const URL_GEBAEUDE = 'https://3d.geo.admin.ch/ch.swisstopo.swissbuildings3d.3d/v1/tileset.json';
const WMTS = 'https://wmts.geo.admin.ch/1.0.0';
export const URL_LUFTBILD = `${WMTS}/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg`;
export const URL_LANDESKARTE = `${WMTS}/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg`;
/** Ebene ist im WMTS 3857 vorhanden: Format image/png, Zeit «current» (geprüft in WMTSCapabilities.xml). */
export const URL_BLW = `${WMTS}/ch.blw.landwirtschaftliche-nutzungsflaechen/default/current/3857/{z}/{x}/{y}.png`;

export type Hintergrund = 'luftbild' | 'karte';

let ladePromise: Promise<Cesium> | undefined;

/** Lädt CesiumJS samt Widgets-CSS (einmalig). */
export function cesiumLaden(): Promise<Cesium> {
  ladePromise ??= (async () => {
    const [c] = await Promise.all([import('cesium'), import('cesium/Build/Cesium/Widgets/widgets.css')]);
    return c;
  })().catch((e) => {
    ladePromise = undefined;
    throw e;
  });
  return ladePromise;
}

/**
 * Cesium im Leerlauf vorladen (z. B. kurz nach dem App-Start), damit der Tab «Hof» sofort aufgeht.
 * Nicht bei «Datensparen» oder sehr langsamer Verbindung.
 */
export function cesiumVorladen(): void {
  const netz = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (netz?.saveData || /(^|-)2g$/.test(netz?.effectiveType ?? '')) return;
  const los = () => void cesiumLaden().catch(() => { /* beim Öffnen des Tabs erneut versuchen */ });
  const leerlauf = (window as Window & { requestIdleCallback?: (fn: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (leerlauf) leerlauf(los, { timeout: 4000 });
  else setTimeout(los, 1500);
}

/** Geländehöhen über Sitzungen hinweg merken: Beim nächsten Öffnen steht die Kamera sofort richtig. */
const HOEHEN_SCHLUESSEL = 'hofblick.karte.hoehen';
function gemerkteHoehen(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(HOEHEN_SCHLUESSEL) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}
function hoeheMerken(key: string, h: number): void {
  try {
    const alle = gemerkteHoehen();
    alle[key] = Math.round(h * 10) / 10;
    const keys = Object.keys(alle);
    for (const k of keys.slice(0, Math.max(0, keys.length - 200))) delete alle[k];
    localStorage.setItem(HOEHEN_SCHLUESSEL, JSON.stringify(alle));
  } catch {
    /* Speicher voll oder gesperrt: nicht schlimm */
  }
}

export function webglVerfuegbar(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export interface KartenOptionen {
  /** true = 3D (Gelände, Schrägansicht), false = flache 2D-Karte. */
  modus3d: boolean;
  gelaende: boolean;
  hintergrund: Hintergrund;
  creditContainer?: HTMLElement;
  /** Gebiet, über dem die Kamera von Anfang an steht (statt über der ganzen Erde). */
  start?: Rahmen;
}

const mitZeitlimit = <T>(p: Promise<T>, ms: number): Promise<T | undefined> =>
  Promise.race([p, new Promise<undefined>((ok) => setTimeout(() => ok(undefined), ms))]);

export class Basiskarte {
  readonly viewer: CesiumTypen.Viewer;
  private hintergrundSchicht?: CesiumTypen.ImageryLayer;
  private blwSchicht?: CesiumTypen.ImageryLayer;
  private gebaeude?: CesiumTypen.Cesium3DTileset;
  private gebaeudeLaden?: Promise<void>;
  private gebaeudeAn = false;
  private geladeneHoehen = new Map<string, number>();
  private handler?: CesiumTypen.ScreenSpaceEventHandler;
  private beobachter?: ResizeObserver;
  private gelaendeProvider?: CesiumTypen.TerrainProvider;
  private gelaendeBereit?: Promise<void>;
  private zerstoert = false;
  private kachelWarter: (() => void)[] = [];

  constructor(readonly C: Cesium, readonly container: HTMLElement, opt: KartenOptionen) {
    this.viewer = new C.Viewer(container, {
      baseLayer: false,
      baseLayerPicker: false,
      geocoder: false,
      timeline: false,
      animation: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false,
      vrButton: false,
      requestRenderMode: true,
      maximumRenderTimeChange: Infinity,
      shouldAnimate: false,
      sceneMode: opt.modus3d ? C.SceneMode.SCENE3D : C.SceneMode.SCENE2D,
      creditContainer: opt.creditContainer,
      // Kein Sternenhimmel: spart 6 Texturen und zeigt beim Laden keinen schwarzen Weltraum.
      skyBox: false,
      // Handys: Kantenglättung nur per FXAA, MSAA kostet dort viel Füllrate.
      msaaSamples: matchMedia('(pointer: coarse)').matches ? 1 : 4,
    });
    const scene = this.viewer.scene;
    const grund = C.Color.fromCssColorString('#cfd6c8');
    scene.backgroundColor = grund;
    if (scene.sun) scene.sun.show = false;
    if (scene.moon) scene.moon.show = false;
    const globe = scene.globe;
    globe.baseColor = grund;
    globe.depthTestAgainstTerrain = true;
    globe.enableLighting = false;
    globe.showGroundAtmosphere = false;
    // Mehr Kacheln im Speicher halten: beim Hin- und Herschieben über den Hof nichts neu laden.
    globe.tileCacheSize = 600;
    // Beim Laden nicht erst die ganze Ahnenreihe zeigen, sondern Kacheln für die aktuelle Sicht zuerst.
    globe.preloadAncestors = true;
    globe.preloadSiblings = false;
    globe.loadingDescendantLimit = 30;
    // Solange Kacheln nachkommen, weiterzeichnen (sonst bleibt die Karte im Render-auf-Anfrage-Modus stehen).
    globe.tileLoadProgressEvent.addEventListener((offen: number) => {
      if (offen > 0) this.render();
    });
    scene.postRender.addEventListener(() => {
      if (!this.kachelWarter.length || !globe.tilesLoaded) return;
      const warter = this.kachelWarter;
      this.kachelWarter = [];
      for (const fn of warter) fn();
    });
    scene.postProcessStages.fxaa.enabled = true;
    scene.screenSpaceCameraController.minimumZoomDistance = 25;
    scene.screenSpaceCameraController.maximumZoomDistance = 400000;
    if (scene.skyAtmosphere) scene.skyAtmosphere.show = opt.modus3d;
    this.hintergrundSetzen(opt.hintergrund);
    if (opt.start) {
      // Sofort senkrecht über das Gebiet stellen, damit nicht zuerst Kacheln der ganzen Erde geladen werden.
      const [lon, lat] = rahmenMitte(opt.start);
      this.viewer.camera.setView({ destination: C.Cartesian3.fromDegrees(lon, lat, (this.bekannteHoehe(lon, lat) ?? 600) + 3000) });
    }
    if (opt.gelaende) this.gelaendeBereit = this.gelaendeLaden();
    this.beobachter = new ResizeObserver(() => {
      if (this.zerstoert) return;
      this.viewer.resize();
      this.render();
    });
    this.beobachter.observe(container);
  }

  // ------------------------------------------------------------ Ebenen

  private bildEbene(url: string, maxStufe: number, credit: string, hinten: boolean): CesiumTypen.ImageryLayer {
    const C = this.C;
    const anbieter = new C.UrlTemplateImageryProvider({
      url,
      maximumLevel: maxStufe,
      rectangle: C.Rectangle.fromDegrees(5.8, 45.7, 10.7, 47.9),
      credit: new C.Credit(credit),
    });
    const schicht = new C.ImageryLayer(anbieter);
    this.viewer.imageryLayers.add(schicht, hinten ? 0 : undefined);
    return schicht;
  }

  hintergrundSetzen(art: Hintergrund): void {
    if (this.hintergrundSchicht) this.viewer.imageryLayers.remove(this.hintergrundSchicht, true);
    this.hintergrundSchicht = this.bildEbene(art === 'luftbild' ? URL_LUFTBILD : URL_LANDESKARTE, art === 'luftbild' ? 19 : 18, '© swisstopo', true);
    this.render();
  }

  blwSetzen(an: boolean): void {
    if (an && !this.blwSchicht) {
      this.blwSchicht = this.bildEbene(URL_BLW, 18, '© BLW', false);
      this.blwSchicht.alpha = 0.7;
    }
    if (this.blwSchicht) this.blwSchicht.show = an;
    this.render();
  }

  /** Gebäude (swissBUILDINGS3D) ein-/ausblenden. Ladefehler werden still abgefangen. */
  gebaeudeSetzen(an: boolean): void {
    this.gebaeudeAn = an;
    if (this.gebaeude) this.gebaeude.show = an;
    if (an && !this.gebaeude && !this.gebaeudeLaden) {
      this.gebaeudeLaden = (async () => {
        try {
          // Erst Gelände und Luftbild, dann Gebäude: sonst teilen sie sich beim Start die Verbindungen.
          await this.aufKacheln(4000);
          if (this.zerstoert) return;
          const ts = await this.C.Cesium3DTileset.fromUrl(URL_GEBAEUDE, {
            maximumScreenSpaceError: 24,
            // Gebäude erst laden, wenn die Kamera stillsteht, und nicht während eines Flugs.
            cullRequestsWhileMoving: true,
            preferLeaves: false,
          });
          if (this.zerstoert) return;
          ts.show = this.gebaeudeAn;
          this.viewer.scene.primitives.add(ts);
          this.gebaeude = ts;
        } catch {
          /* Gebäude sind nur ein Zusatz – ohne Netz oder bei Fehlern einfach weglassen. */
        } finally {
          this.gebaeudeLaden = undefined;
          this.render();
        }
      })();
    }
    this.render();
  }

  private async gelaendeLaden(): Promise<void> {
    try {
      const tp = await this.C.CesiumTerrainProvider.fromUrl(URL_GELAENDE);
      if (this.zerstoert) return;
      this.viewer.terrainProvider = tp;
      this.gelaendeProvider = tp;
    } catch {
      /* ohne Gelände weiter (flache Erde) */
    }
    this.render();
  }

  /** Wartet (höchstens `ms`) auf das Gelände. */
  async aufGelaende(ms = 5000): Promise<void> {
    if (this.gelaendeBereit) await mitZeitlimit(this.gelaendeBereit, ms);
  }

  /**
   * Wartet (höchstens `ms`), bis die Kacheln für die aktuelle Sicht geladen und gezeichnet sind.
   * Löst nach Ablauf trotzdem auf, damit langsame Netze die Bedienung nicht blockieren.
   */
  aufKacheln(ms = 4000): Promise<void> {
    if (this.zerstoert) return Promise.resolve();
    return new Promise((ok) => {
      let fertig = false;
      const einmal = () => { if (!fertig) { fertig = true; ok(); } };
      this.kachelWarter.push(einmal);
      setTimeout(einmal, ms);
      this.render();
    });
  }

  /** Schon bekannte Höhe (aus dieser Sitzung oder einer früheren), ohne Netz. */
  bekannteHoehe(lon: number, lat: number): number | undefined {
    const key = `${lon.toFixed(3)},${lat.toFixed(3)}`;
    return this.geladeneHoehen.get(key) ?? gemerkteHoehen()[key];
  }

  async gelaendeHoehe(lon: number, lat: number): Promise<number> {
    const key = `${lon.toFixed(3)},${lat.toFixed(3)}`;
    const bekannt = this.bekannteHoehe(lon, lat);
    if (bekannt !== undefined) return bekannt;
    await this.aufGelaende();
    if (!this.gelaendeProvider) return 0;
    try {
      const C = this.C;
      const r = await mitZeitlimit(C.sampleTerrainMostDetailed(this.gelaendeProvider, [C.Cartographic.fromDegrees(lon, lat)]), 3500);
      const h = r?.[0]?.height;
      if (typeof h === 'number' && Number.isFinite(h)) {
        this.geladeneHoehen.set(key, h);
        hoeheMerken(key, h);
        return h;
      }
    } catch {
      /* ignorieren */
    }
    return 0;
  }

  // ------------------------------------------------------------ Modus 2D/3D

  ist3d(): boolean {
    return this.viewer.scene.mode !== this.C.SceneMode.SCENE2D;
  }

  modusSetzen(modus3d: boolean): Promise<void> {
    const scene = this.viewer.scene;
    if (modus3d === this.ist3d()) return Promise.resolve();
    return new Promise((ok) => {
      const fertig = scene.morphComplete.addEventListener(() => {
        fertig();
        if (scene.skyAtmosphere) scene.skyAtmosphere.show = modus3d;
        this.render();
        ok();
      });
      if (modus3d) scene.morphTo3D(0);
      else scene.morphTo2D(0);
      this.render();
    });
  }

  // ------------------------------------------------------------ Kamera

  /** Zeigt einen Rahmen. 3D: schräg (ca. 45°) von Süden, 2D: Draufsicht. */
  async zeigen(r: Rahmen, opt: { dauer?: number; mindestRadiusM?: number; schraegGrad?: number } = {}): Promise<void> {
    const C = this.C;
    const cam = this.viewer.camera;
    const dauer = opt.dauer ?? 0;
    const [mx, my] = rahmenMitte(r);
    if (!this.ist3d()) {
      const pad = Math.max((r[2] - r[0]) * 0.15, 0.0008);
      const padY = Math.max((r[3] - r[1]) * 0.15, 0.0006);
      const ziel = C.Rectangle.fromDegrees(r[0] - pad, r[1] - padY, r[2] + pad, r[3] + padY);
      if (dauer > 0) cam.flyTo({ destination: ziel, duration: dauer });
      else cam.setView({ destination: ziel });
      this.render();
      return;
    }
    const h = await this.gelaendeHoehe(mx, my);
    if (this.zerstoert) return;
    const mitte = C.Cartesian3.fromDegrees(mx, my, h);
    const ecke = C.Cartesian3.fromDegrees(r[0], r[1], h);
    const ecke2 = C.Cartesian3.fromDegrees(r[2], r[3], h);
    const radius = Math.max(C.Cartesian3.distance(ecke, ecke2) / 2, opt.mindestRadiusM ?? 60);
    const kugel = new C.BoundingSphere(mitte, radius);
    // Abstand so wählen, dass die Kugel in Breite und Höhe ins Bild passt.
    const canvas = this.viewer.scene.canvas;
    const fovy = (cam.frustum as CesiumTypen.PerspectiveFrustum).fovy ?? 1.0472;
    const seitenverhaeltnis = Math.max(0.2, canvas.clientWidth / Math.max(1, canvas.clientHeight));
    const fovMin = Math.min(fovy, 2 * Math.atan(Math.tan(fovy / 2) * seitenverhaeltnis));
    const abstand = (radius / Math.sin(fovMin / 2)) * 1.1;
    const neigung = C.Math.toRadians(-(opt.schraegGrad ?? 45));
    cam.flyToBoundingSphere(kugel, { offset: new C.HeadingPitchRange(0, neigung, abstand), duration: dauer });
    this.render();
  }

  /**
   * Was gerade zu sehen ist: Punkt in der Bildmitte und ein Radius, der ungefähr den sichtbaren Boden abdeckt.
   * `hoeheM` ist die Kamerahöhe über Boden (zum Erkennen «zu weit weg»).
   */
  sichtBereich(): { mitte: Position; radiusM: number; hoeheM: number } | undefined {
    const C = this.C;
    const canvas = this.viewer.scene.canvas;
    const mitte = this.punktAusBildschirm(new C.Cartesian2(canvas.clientWidth / 2, canvas.clientHeight / 2));
    if (!mitte) return undefined;
    const kamera = this.viewer.camera.positionCartographic;
    const boden = this.viewer.scene.globe.getHeight(kamera) ?? this.bekannteHoehe(mitte[0], mitte[1]) ?? 0;
    const hoeheM = Math.max(1, kamera.height - boden);
    // In der Schrägansicht reicht der Blick weiter als die Höhe; 2D: halbe Bildbreite ≈ Höhe.
    return { mitte, radiusM: hoeheM * (this.ist3d() ? 1.3 : 1), hoeheM };
  }

  /** Meldet, wenn die Kamera zur Ruhe kommt (nach Verschieben, Zoomen, Flug). Gibt die Abmeldung zurück. */
  beiBewegungEnde(fn: () => void): () => void {
    return this.viewer.camera.moveEnd.addEventListener(fn);
  }

  // ------------------------------------------------------------ Eingaben

  /** Tippen auf die Karte: liefert [lon, lat] des getroffenen Bodenpunkts. */
  beiKlick(fn: (punkt: Position) => void): void {
    const C = this.C;
    this.handler?.destroy();
    this.handler = new C.ScreenSpaceEventHandler(this.viewer.scene.canvas);
    this.handler.setInputAction((e: { position: CesiumTypen.Cartesian2 }) => {
      const p = this.punktAusBildschirm(e.position);
      if (p) fn(p);
    }, C.ScreenSpaceEventType.LEFT_CLICK);
  }

  punktAusBildschirm(pos: CesiumTypen.Cartesian2): Position | undefined {
    const C = this.C;
    const scene = this.viewer.scene;
    let kart: CesiumTypen.Cartesian3 | undefined;
    if (this.ist3d()) {
      const strahl = this.viewer.camera.getPickRay(pos);
      if (strahl) kart = scene.globe.pick(strahl, scene);
    }
    kart ??= this.viewer.camera.pickEllipsoid(pos, scene.globe.ellipsoid);
    if (!kart) return undefined;
    const c = C.Cartographic.fromCartesian(kart);
    return [C.Math.toDegrees(c.longitude), C.Math.toDegrees(c.latitude)];
  }

  // ------------------------------------------------------------ Rendern

  render(): void {
    if (!this.zerstoert) this.viewer.scene.requestRender();
  }

  /** Rendering pausieren (Tab verlassen) bzw. fortsetzen. */
  pausieren(pause: boolean): void {
    if (this.zerstoert) return;
    this.viewer.useDefaultRenderLoop = !pause;
    if (!pause) {
      this.viewer.resize();
      this.render();
    }
  }

  zerstoeren(): void {
    if (this.zerstoert) return;
    this.zerstoert = true;
    this.beobachter?.disconnect();
    this.handler?.destroy();
    if (!this.viewer.isDestroyed()) this.viewer.destroy();
  }
}

export async function karteErstellen(container: HTMLElement, opt: KartenOptionen): Promise<Basiskarte> {
  const C = await cesiumLaden();
  return new Basiskarte(C, container, opt);
}

// ------------------------------------------------------------------ Flächen auf dem Gelände

export interface FlaecheDarstellung {
  id: string;
  geometrie: GeoPolygon;
  /** CSS-Farbe der Füllung, z. B. '#e3b23c'. */
  fuellung: string;
  deckkraft: number;
  linie: string;
  linieBreite: number;
  beschriftung?: string;
}

interface Teil { entity: CesiumTypen.Entity; }

/** Hält Polygone (an Gelände angeschmiegt) mit Umriss und optionaler Beschriftung auf der Karte. */
export class FlaechenEbene {
  private teile = new Map<string, { teile: Teil[]; label?: CesiumTypen.Entity }>();

  constructor(private karte: Basiskarte, private beschriftungBisM = 2500) {}

  private farbe(css: string, alpha = 1): CesiumTypen.Color {
    return this.karte.C.Color.fromCssColorString(css).withAlpha(alpha);
  }

  /** Ersetzt den Inhalt durch `liste` (vorhandene Einträge werden aktualisiert, fehlende entfernt). */
  setzen(liste: FlaecheDarstellung[]): void {
    const ids = new Set(liste.map((f) => f.id));
    for (const id of [...this.teile.keys()]) if (!ids.has(id)) this.entfernen(id);
    for (const f of liste) {
      const vorhanden = this.teile.get(f.id);
      if (vorhanden) this.stilSetzen(f);
      else this.hinzufuegen(f);
    }
    this.karte.render();
  }

  stilSetzen(f: FlaecheDarstellung): void {
    const e = this.teile.get(f.id);
    if (!e) return;
    for (const { entity } of e.teile) {
      if (entity.polygon) (entity.polygon as { material: unknown }).material = this.farbe(f.fuellung, f.deckkraft);
      if (entity.polyline) {
        (entity.polyline as { material: unknown }).material = this.farbe(f.linie);
        (entity.polyline as { width: unknown }).width = f.linieBreite;
      }
    }
    this.karte.render();
  }

  private hinzufuegen(f: FlaecheDarstellung): void {
    const C = this.karte.C;
    const viewer = this.karte.viewer;
    const teile: Teil[] = [];
    polygone(f.geometrie).forEach((ringe, i) => {
      const flach = (ring: number[][]) => ring.flatMap(([x, y]) => [x, y]);
      const aussen = flach(ringe[0]);
      const entity = viewer.entities.add({
        id: `${f.id}#${i}`,
        polygon: {
          hierarchy: new C.PolygonHierarchy(
            C.Cartesian3.fromDegreesArray(aussen),
            ringe.slice(1).map((loch) => new C.PolygonHierarchy(C.Cartesian3.fromDegreesArray(flach(loch)))),
          ),
          material: this.farbe(f.fuellung, f.deckkraft),
          classificationType: C.ClassificationType.TERRAIN,
        },
        polyline: {
          positions: C.Cartesian3.fromDegreesArray(aussen),
          width: f.linieBreite,
          material: this.farbe(f.linie),
          clampToGround: true,
        },
      });
      teile.push({ entity });
    });
    let label: CesiumTypen.Entity | undefined;
    if (f.beschriftung) {
      const [lon, lat] = beschriftungspunkt(f.geometrie);
      label = viewer.entities.add({
        id: `${f.id}#label`,
        position: C.Cartesian3.fromDegrees(lon, lat),
        label: {
          text: f.beschriftung,
          font: '700 15px -apple-system, "Helvetica Neue", Arial, sans-serif',
          fillColor: C.Color.WHITE,
          outlineColor: C.Color.fromCssColorString('#101010'),
          outlineWidth: 4,
          style: C.LabelStyle.FILL_AND_OUTLINE,
          heightReference: C.HeightReference.CLAMP_TO_GROUND,
          verticalOrigin: C.VerticalOrigin.CENTER,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          distanceDisplayCondition: new C.DistanceDisplayCondition(0, this.beschriftungBisM),
        },
      });
    }
    this.teile.set(f.id, { teile, label });
  }

  private entfernen(id: string): void {
    const e = this.teile.get(id);
    if (!e) return;
    for (const { entity } of e.teile) this.karte.viewer.entities.remove(entity);
    if (e.label) this.karte.viewer.entities.remove(e.label);
    this.teile.delete(id);
  }

  leeren(): void {
    for (const id of [...this.teile.keys()]) this.entfernen(id);
    this.karte.render();
  }
}

/** Markierung (Punkt mit Beschriftung) für den Hofstandort. */
export function standortMarke(karte: Basiskarte, pos: Position, text: string): CesiumTypen.Entity {
  const C = karte.C;
  return karte.viewer.entities.add({
    id: 'hof-standort',
    position: C.Cartesian3.fromDegrees(pos[0], pos[1]),
    point: {
      pixelSize: 14,
      color: C.Color.fromCssColorString('#ffffff'),
      outlineColor: C.Color.fromCssColorString('#c62828'),
      outlineWidth: 5,
      heightReference: C.HeightReference.CLAMP_TO_GROUND,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
    label: {
      text,
      font: '700 14px -apple-system, "Helvetica Neue", Arial, sans-serif',
      fillColor: C.Color.WHITE,
      outlineColor: C.Color.fromCssColorString('#101010'),
      outlineWidth: 4,
      style: C.LabelStyle.FILL_AND_OUTLINE,
      verticalOrigin: C.VerticalOrigin.BOTTOM,
      pixelOffset: new C.Cartesian2(0, -14),
      heightReference: C.HeightReference.CLAMP_TO_GROUND,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
      distanceDisplayCondition: new C.DistanceDisplayCondition(0, 6000),
    },
  });
}
