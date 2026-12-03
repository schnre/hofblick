// Detail-Formulare je Massnahmentyp für den Erfassungsablauf. Jedes Formular liefert ein Element
// und liest seine Werte als Details der Massnahme. Vorbelegung: zuletzt verwendete Werte.
import { flaecheText } from '../../../kern/einheiten';
import type { Datum, DuengungDetails, ErnteDetails, Feld, Massnahme, MassnahmeTyp, PflanzenschutzDetails, SaatDetails, AllgemeineDetails } from '../../../kern/typen';
import { mehrsprachig } from '../../../i18n';
import { tk } from '../../../i18n/kern';
import { h } from '../../../ui/dom';
import { icon } from '../../../ui/icons';
import { gruppe, segmente, stepper, suchfeld } from '../../../ui/seite';
import { duengerHolen, kulturHolen, naehrstoffeBerechnen } from '../../agronomie';
import { erntejahrFuerSaat } from '../logik/anbau';
import { summeAren } from '../logik/feld';
import {
  EINHEIT_SYMBOL, duengerGeordnet, duengerReihenfolge, einheitTotal, guelleWinterWarnung, letztesMittel, mengeAnzeigen, mengeZuProHa, naehrstoffText, zahlKurz,
  type DuengungErweitert, type MengenModus,
} from '../logik/massnahme';
import { t } from '../texte';
import { blatt, chipAuswahl, kulturPunkt, textZeile, wertZeile, zahlZeile } from './bausteine';
import { kulturWaehlen } from './kulturwahl';

export interface Vorlagen {
  haeufigeProdukte: string[];
  mittelNamen: string[];
  massnahmen: Massnahme[];
  naechsteSchnittnummer: number;
}

export interface FormKontext {
  felder: Feld[];
  start?: Record<string, unknown>;
  vorlagen: Vorlagen;
  datum: () => Datum;
}

/** Bei einem Fehler: Text und das Element, das den Fokus bekommen soll (wird sichtbar in die Mitte gescrollt). */
export type FormLesen = { details: SaatDetails | DuengungDetails | PflanzenschutzDetails | ErnteDetails | AllgemeineDetails; merken?: unknown } | { fehler: string; fokus?: HTMLElement };
export interface Formular {
  el: HTMLElement;
  lesen(): FormLesen;
  /** Datum wurde geändert (z. B. für den Hinweis zum Erntejahr). */
  datumGeaendert?(): void;
}

const feldSegmente = (label: string, el: HTMLElement) => h('div', { class: 'feld-zeile' }, h('span', { class: 'feld-label' }, label), h('div', { class: 'feld-segmente' }, el));
const flaecheDerFelder = (ctx: FormKontext) => summeAren(ctx.felder);

// ------------------------------------------------------------------ Düngung

function duengerWaehlen(haeufig: string[], aktuell: string | undefined, onWahl: (code: string) => void): void {
  const gruppen = duengerGeordnet(haeufig);
  const liste = h('div');
  let suche = '';
  const zeichnen = () => {
    const q = suche.trim().toLowerCase();
    const passt = (d: { name: { de: string } }) => !q || d.name.de.toLowerCase().includes(q);
    const block = (titel: string, ds: typeof gruppen.hof) => {
      const z = ds.filter(passt);
      return z.length ? gruppe(titel, z.map((d) =>
        h('button', { class: `zeile zeile-knopf${d.code === aktuell ? ' gewaehlt' : ''}`, onClick: () => { b.schliessen(); onWahl(d.code); } },
          h('span', { class: 'zeile-text' },
            h('span', { class: 'zeile-titel' }, mehrsprachig(d.name)),
            h('span', { class: 'zeile-unter' }, EINHEIT_SYMBOL[d.einheit])),
          d.code === aktuell ? icon('haken', 'zeile-icon') : null))) : null;
    };
    liste.replaceChildren(...[
      q ? null : block(t('haeufigVerwendet'), gruppen.haeufig),
      block(t('hofduenger'), gruppen.hof),
      block(t('handelsduenger'), gruppen.handel),
    ].filter((x): x is HTMLElement => !!x));
    if (!liste.childNodes.length) liste.append(h('p', { class: 'blatt-info' }, t('keinProdukt')));
  };
  zeichnen();
  const s = suchfeld(tk('suchen'), '', (v) => { suche = v; zeichnen(); });
  const b = blatt({ titel: t('produktWaehlen'), gross: true, rechts: { text: tk('abbrechen'), fett: false }, inhalt: [h('div', { class: 'such-bereich' }, s.el), liste] });
}

export function duengungForm(ctx: FormKontext): Formular {
  const start = (ctx.start ?? {}) as Partial<DuengungErweitert> & { modus?: MengenModus };
  const reihe = duengerReihenfolge(ctx.vorlagen.haeufigeProdukte);
  let produkt = start.produkt && duengerHolen(start.produkt) ? start.produkt : reihe[0]?.code;
  let menge = start.menge;
  let modus: MengenModus = start.modus ?? 'proHa';
  let verd = start.verduennung ?? 0;
  const aren = flaecheDerFelder(ctx);

  const produktName = () => (produkt && duengerHolen(produkt) ? mehrsprachig(duengerHolen(produkt)!.name) : t('waehlen'));
  const produktZeile = wertZeile(t('produkt'), produktName(), () =>
    duengerWaehlen(ctx.vorlagen.haeufigeProdukte, produkt, (c) => { produkt = c; produktZeile.wertSetzen(produktName()); aktualisieren(true); }));

  const mengeZeile = zahlZeile(t('menge'), menge, { onWert: (n) => { menge = n === undefined ? undefined : mengeZuProHa(n, modus, aren); aktualisieren(false); } });
  const modusSeg = segmente<MengenModus>(
    [{ wert: 'proHa', name: t('proHa') }, { wert: 'total', name: t('mengeTotal') }], modus,
    (m) => { modus = m; aktualisieren(true); }, t('mengenModus'));
  const info = h('p', { class: 'gruppe-fuss' });
  const naehr = h('p', { class: 'naehrstoffe' });
  const verdSeg = chipAuswahl<number>(
    [{ wert: 0, name: t('verd_0') }, { wert: 1, name: '1:1' }, { wert: 2, name: '1:2' }], verd,
    (v) => { verd = v; aktualisieren(false); }, 'verd-chips');
  const verdZeile = h('div', { class: 'feld-zeile verd-zeile' }, h('span', { class: 'feld-label' }, t('verduennung')), verdSeg);
  // Gülle zwischen 1. Nov. und Ende Feb.: gut sichtbare Warnung (nicht blockierend). ChemRRV Anh. 2.6 Ziff. 3.2.1.
  const warnung = h('div', { class: 'form-warnung', role: 'note' }, h('span', { class: 'form-warnung-icon', 'aria-hidden': 'true' }, '⚠️'), h('span', {}, t('guelleWinterWarnung')));
  const warnungPruefen = () => {
    const d = produkt ? duengerHolen(produkt) : undefined;
    warnung.classList.toggle('versteckt', !guelleWinterWarnung(ctx.datum(), d?.art));
  };

  function aktualisieren(eingabeNeu: boolean) {
    const d = produkt ? duengerHolen(produkt) : undefined;
    const e = d?.einheit ?? 'm3_ha';
    mengeZeile.einheitEl.textContent = modus === 'proHa' ? EINHEIT_SYMBOL[e] : einheitTotal(e);
    if (eingabeNeu) mengeZeile.setzen(menge === undefined ? undefined : Math.round(mengeAnzeigen(menge, modus, aren) * 100) / 100);
    verdZeile.classList.toggle('versteckt', d?.art !== 'hofduenger_fluessig');
    warnungPruefen();
    if (menge && menge > 0) {
      const proHaText = `${zahlKurz(menge)} ${EINHEIT_SYMBOL[e]}`;
      const totalText = `${zahlKurz(Math.round(mengeAnzeigen(menge, 'total', aren) * 10) / 10)} ${einheitTotal(e)}`;
      info.textContent = modus === 'proHa'
        ? t('mengeInfoProHa', { total: totalText, flaeche: flaecheText(aren) })
        : t('mengeInfoTotal', { proHa: proHaText, flaeche: flaecheText(aren) });
    } else info.textContent = '';
    const n = produkt && menge && menge > 0 ? naehrstoffeBerechnen(produkt, menge, d?.art === 'hofduenger_fluessig' ? verd : 0) : {};
    const text = naehrstoffText(n);
    naehr.textContent = text ? `${t('naehrstoffe')}: ${text}` : '';
    naehr.classList.toggle('versteckt', !text);
  }
  aktualisieren(true);

  return {
    el: h('div', {}, warnung, gruppe(null, [produktZeile, mengeZeile.el, feldSegmente(t('mengenModus'), modusSeg), verdZeile]), info, naehr),
    datumGeaendert: warnungPruefen,
    lesen() {
      const d = produkt ? duengerHolen(produkt) : undefined;
      if (!produkt || !d) return { fehler: t('produktFehlt'), fokus: produktZeile };
      if (!menge || menge <= 0) return { fehler: t('mengeFehlt'), fokus: mengeZeile.input };
      const v = d.art === 'hofduenger_fluessig' ? verd : 0;
      const n = naehrstoffeBerechnen(produkt, menge, v);
      const details: DuengungErweitert = { typ: 'duengung', produkt, ...(produkt === 'eigen' ? { produktName: d.name.de } : {}), menge, einheit: d.einheit, ...(Object.keys(n).length ? { naehrstoffe: n } : {}), ...(v ? { verduennung: v } : {}) };
      return { details, merken: { typ: 'duengung', produkt, menge, einheit: d.einheit, verduennung: verd, modus } };
    },
  };
}

// ------------------------------------------------------------------ Pflanzenschutz

export function pflanzenschutzForm(ctx: FormKontext): Formular {
  const s = (ctx.start ?? {}) as Partial<PflanzenschutzDetails>;
  const z = { mittel: s.mittel ?? '', w: s.wNummer ?? '', menge: s.menge, einheit: s.einheit ?? 'l_ha', indikation: s.indikation ?? '', frist: s.wartefristTage };
  const mittelZeile = textZeile(t('mittel'), z.mittel, { platzhalter: t('mittelPlatzhalter'), vorschlaege: ctx.vorlagen.mittelNamen, onWert: (v) => { z.mittel = v; } });
  const wZeile = textZeile(t('wNummer'), z.w, { platzhalter: t('wNummerPlatzhalter'), onWert: (v) => { z.w = v; } });
  const mengeZeile = zahlZeile(t('menge'), z.menge, { onWert: (n) => { z.menge = n; } });
  const indikZeile = textZeile(t('indikation'), z.indikation, { platzhalter: t('indikationPlatzhalter'), onWert: (v) => { z.indikation = v; } });
  const fristZeile = zahlZeile(t('wartefrist'), z.frist, { einheit: t('tage'), onWert: (n) => { z.frist = n; } });
  const einheitSeg = segmente<PflanzenschutzDetails['einheit']>(
    (['l_ha', 'kg_ha', 'g_ha', 'ml_ha'] as const).map((e) => ({ wert: e, name: EINHEIT_SYMBOL[e] })), z.einheit, (e) => { z.einheit = e; }, t('einheit'));

  // Bekanntes Mittel gewählt: Angaben vom letzten Mal übernehmen.
  mittelZeile.input.addEventListener('change', () => {
    const letzte = letztesMittel(ctx.vorlagen.massnahmen, mittelZeile.input.value);
    if (!letzte) return;
    z.w = letzte.wNummer ?? '';
    wZeile.setzen(z.w);
    z.menge = letzte.menge;
    mengeZeile.setzen(z.menge);
    z.einheit = letzte.einheit;
    einheitSeg.querySelectorAll('.segment').forEach((b, i) => {
      const an = (['l_ha', 'kg_ha', 'g_ha', 'ml_ha'] as const)[i] === z.einheit;
      b.classList.toggle('aktiv', an);
      b.setAttribute('aria-checked', String(an));
    });
    z.indikation = letzte.indikation ?? '';
    indikZeile.setzen(z.indikation);
    z.frist = letzte.wartefristTage;
    fristZeile.setzen(z.frist);
  });

  return {
    el: h('div', {}, gruppe(null, [mittelZeile.el, wZeile.el, mengeZeile.el, feldSegmente(t('einheit'), einheitSeg), indikZeile.el, fristZeile.el]),
      h('p', { class: 'gruppe-fuss' }, t('wNummerHilfe'))),
    lesen() {
      if (!z.mittel.trim()) return { fehler: t('mittelFehlt'), fokus: mittelZeile.input };
      if (!z.menge || z.menge <= 0) return { fehler: t('mengeFehlt'), fokus: mengeZeile.input };
      const details: PflanzenschutzDetails = {
        typ: 'pflanzenschutz', mittel: z.mittel.trim(), menge: z.menge, einheit: z.einheit,
        ...(z.w.trim() ? { wNummer: z.w.trim() } : {}), ...(z.indikation.trim() ? { indikation: z.indikation.trim() } : {}),
        ...(z.frist !== undefined ? { wartefristTage: z.frist } : {}),
      };
      return { details, merken: details };
    },
  };
}

// ------------------------------------------------------------------ Saat

export function saatForm(ctx: FormKontext): Formular {
  const s = (ctx.start ?? {}) as Partial<SaatDetails>;
  const z = { kultur: s.kultur, sorte: s.sorte ?? '', menge: s.saatmenge, einheit: s.saatmengeEinheit ?? 'kg_ha' };
  const kulturName = () => (z.kultur ? mehrsprachig(kulturHolen(z.kultur).name) : t('waehlen'));
  const kulturZeile = wertZeile(t('kultur'), kulturName(), () => {
    void kulturWaehlen({ aktuell: z.kultur, onWahl: (c) => { z.kultur = c; kulturZeile.wertSetzen(kulturName()); kulturZeile.querySelector('.kultur-punkt')?.setAttribute('style', kulturPunkt(c).getAttribute('style') ?? ''); hinweis(); } });
  }, kulturPunkt(z.kultur));
  const sorteZeile = textZeile(t('sorte'), z.sorte, { onWert: (v) => { z.sorte = v; } });
  const mengeZeile = zahlZeile(t('saatmenge'), z.menge, { onWert: (n) => { z.menge = n; } });
  const einheiten = [{ wert: 'kg_ha', name: 'kg/ha' }, { wert: 'koerner_m2', name: t('einheitKoernerM2') }, { wert: 'einheiten_ha', name: t('einheitEinheitenHa') }] as const;
  const einheitSeg = chipAuswahl<NonNullable<SaatDetails['saatmengeEinheit']>>([...einheiten], z.einheit, (e) => { z.einheit = e; });
  const einheitZeile = h('div', { class: 'feld-zeile verd-zeile' }, h('span', { class: 'feld-label' }, t('einheit')), einheitSeg);
  const info = h('p', { class: 'gruppe-fuss' });
  function hinweis() {
    if (!z.kultur) { info.textContent = ''; return; }
    info.textContent = t('saatAnbauHinweis', { jahr: erntejahrFuerSaat(ctx.datum(), !!kulturHolen(z.kultur).winter) });
  }
  hinweis();
  return {
    el: h('div', {}, gruppe(null, [kulturZeile, sorteZeile.el, mengeZeile.el, einheitZeile]), info),
    datumGeaendert: hinweis,
    lesen() {
      if (!z.kultur) return { fehler: t('kulturFehlt'), fokus: kulturZeile };
      const details: SaatDetails = { typ: 'saat', kultur: z.kultur, ...(z.sorte.trim() ? { sorte: z.sorte.trim() } : {}), ...(z.menge ? { saatmenge: z.menge, saatmengeEinheit: z.einheit } : {}) };
      return { details, merken: details };
    },
  };
}

// ------------------------------------------------------------------ Ernte und Schnitt

export function ernteForm(ctx: FormKontext, typ: 'ernte' | 'schnitt'): Formular {
  const s = (ctx.start ?? {}) as Partial<ErnteDetails> & { modus?: MengenModus };
  const aren = flaecheDerFelder(ctx);
  let modus: MengenModus = s.modus ?? 'proHa';
  let ertrag = s.ertragDtHa;
  let feuchte = s.feuchteProzent;
  let schnitt = s.schnitt ?? ctx.vorlagen.naechsteSchnittnummer;
  let konserv = s.konservierung ?? null;

  // Beim Schnitt: Schnittnummer immer neu vorschlagen, ausser beim Bearbeiten.
  if (typ === 'schnitt' && !(ctx.start as { bearbeiten?: boolean } | undefined)?.bearbeiten) schnitt = ctx.vorlagen.naechsteSchnittnummer;

  const mengeZeile = zahlZeile(t('ertragOderMenge'), ertrag, { onWert: (n) => { ertrag = n === undefined ? undefined : mengeZuProHa(n, modus, aren); aktualisieren(false); } });
  const modusSeg = segmente<MengenModus>([{ wert: 'proHa', name: t('ertragProHa') }, { wert: 'total', name: t('mengeTotal') }], modus, (m) => { modus = m; aktualisieren(true); }, t('mengenModus'));
  const info = h('p', { class: 'gruppe-fuss' });
  function aktualisieren(neu: boolean) {
    mengeZeile.einheitEl.textContent = modus === 'proHa' ? 'dt/ha' : 'dt';
    if (neu) mengeZeile.setzen(ertrag === undefined ? undefined : Math.round(mengeAnzeigen(ertrag, modus, aren) * 100) / 100);
    info.textContent = ertrag && ertrag > 0
      ? (modus === 'proHa'
        ? t('mengeInfoProHa', { total: `${zahlKurz(Math.round(mengeAnzeigen(ertrag, 'total', aren) * 10) / 10)} dt`, flaeche: flaecheText(aren) })
        : t('mengeInfoTotal', { proHa: `${zahlKurz(ertrag)} dt/ha`, flaeche: flaecheText(aren) }))
      : '';
  }
  aktualisieren(true);
  const feuchteZeile = zahlZeile(t('feuchte'), feuchte, { einheit: '%', onWert: (n) => { feuchte = n; } });

  const zeilen: HTMLElement[] = [];
  if (typ === 'schnitt') {
    zeilen.push(h('div', { class: 'feld-zeile' }, h('span', { class: 'feld-label' }, t('schnittNummer')), h('div', { class: 'feld-segmente rechts' }, stepper(schnitt, 1, 8, (n) => { schnitt = n; }, (n) => `${n}.`))));
    zeilen.push(h('div', { class: 'feld-zeile verd-zeile' }, h('span', { class: 'feld-label' }, t('konservierung')),
      chipAuswahl<string | null>(
        (['heu', 'emd', 'silage', 'eingrasen', 'andere'] as const).map((k) => ({ wert: k, name: t(`konservierung_${k}`) })), konserv,
        (k) => { konserv = k as typeof konserv; })));
  }
  zeilen.push(mengeZeile.el, feldSegmente(t('mengenModus'), modusSeg), feuchteZeile.el);

  return {
    el: h('div', {}, gruppe(null, zeilen), info),
    lesen() {
      const details: ErnteDetails = {
        typ: 'ernte',
        ...(ertrag && ertrag > 0 ? { ertragDtHa: ertrag } : {}),
        ...(feuchte !== undefined ? { feuchteProzent: feuchte } : {}),
        ...(typ === 'schnitt' ? { schnitt, ...(konserv ? { konservierung: konserv as ErnteDetails['konservierung'] } : {}) } : {}),
      };
      return { details, merken: { ...details, schnitt: undefined, modus } };
    },
  };
}

// ------------------------------------------------------------------ Übrige (Bodenbearbeitung, Pflege, Beweidung, Notiz)

export function allgemeinForm(ctx: FormKontext, typ: MassnahmeTyp): Formular {
  const s = (ctx.start ?? {}) as Partial<AllgemeineDetails>;
  const z = { geraet: s.geraet ?? '', tiefe: s.tiefeCm, tiere: s.tiere, tage: s.dauerTage };
  const zeilen: HTMLElement[] = [];
  let geraetEl: ReturnType<typeof textZeile> | undefined;
  let vorschlaege: HTMLElement | null = null;
  if (typ === 'bodenbearbeitung' || typ === 'pflege') {
    geraetEl = textZeile(t('geraet'), z.geraet, { platzhalter: t('geraetPlatzhalter'), onWert: (v) => { z.geraet = v; } });
    zeilen.push(geraetEl.el);
    const namen = t(`geraete_${typ}`).split('|');
    vorschlaege = chipAuswahl<string | null>(namen.map((n) => ({ wert: n, name: n })), namen.includes(z.geraet) ? z.geraet : null, (n) => { z.geraet = n ?? ''; geraetEl!.setzen(z.geraet); }, 'vorschlaege');
  }
  if (typ === 'bodenbearbeitung') zeilen.push(zahlZeile(t('tiefe'), z.tiefe, { einheit: 'cm', onWert: (n) => { z.tiefe = n; } }).el);
  if (typ === 'beweidung') {
    zeilen.push(zahlZeile(t('tiere'), z.tiere, { einheit: t('tiereEinheit'), onWert: (n) => { z.tiere = n; } }).el);
    zeilen.push(zahlZeile(t('dauer'), z.tage, { einheit: t('tage'), onWert: (n) => { z.tage = n; } }).el);
  }
  return {
    el: h('div', {}, zeilen.length ? gruppe(null, zeilen) : null, vorschlaege ? h('div', { class: 'vorschlaege-block' }, vorschlaege) : null),
    lesen() {
      const details = {
        typ: typ as AllgemeineDetails['typ'],
        ...(z.geraet.trim() ? { geraet: z.geraet.trim() } : {}),
        ...(z.tiefe ? { tiefeCm: z.tiefe } : {}),
        ...(typ === 'beweidung' && z.tiere ? { tiere: z.tiere } : {}),
        ...(typ === 'beweidung' && z.tage ? { dauerTage: z.tage } : {}),
      } as AllgemeineDetails;
      return { details, merken: details };
    },
  };
}

export function formularFuer(typ: MassnahmeTyp, ctx: FormKontext): Formular {
  switch (typ) {
    case 'duengung': return duengungForm(ctx);
    case 'pflanzenschutz': return pflanzenschutzForm(ctx);
    case 'saat': return saatForm(ctx);
    case 'ernte': return ernteForm(ctx, 'ernte');
    case 'schnitt': return ernteForm(ctx, 'schnitt');
    default: return allgemeinForm(ctx, typ);
  }
}

