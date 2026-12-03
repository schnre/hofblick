// Formular für ein Ereignis (Details je Typ). Wird beim Erfassen und beim Bearbeiten verwendet.
import { heute as heuteDatum, plusTage } from '../../kern/datum';
import { zuletztLesen, zuletztMerken } from '../../kern/betrieb';
import type { Datum, Geschlecht, Tier, Tierereignis, TierereignisTyp } from '../../kern/typen';
import { anhaengen, h, leeren } from '../../ui/dom';
import { datumKurz } from './anzeige';
import { feldAuswahl, feldDatum, feldSchalter, feldSegmente, feldText, feldZahl, fehlerAnzeige, hinweisZeile } from './formular';
import { wartefristTage } from './fristen';
import { behandlungMitFristen, type BehandlungJournal, type EreignisEingabe } from './tierereignis';
import { ohrmarkeNormalisieren } from './ohrmarke';
import { t } from './texte';

export type EreignisDetails = Omit<EreignisEingabe, 'tierIds'>;

export interface FormularKontext {
  anzahl: number;
  /** Bei genau einem Tier: für Vorgaben (Rasse des Kalbs) und die Kalb-Prüfung. */
  tier?: Tier;
  /** Alle bisherigen Ereignisse, für Vorschläge (Stiere, Besamer, Tierärzte, Medikamente). */
  ereignisse: Tierereignis[];
  /** Normalisierte Ohrmarken im Bestand (Kalb darf nicht doppelt sein). */
  ohrmarken: Set<string>;
  /** Vorhandenes Ereignis beim Bearbeiten. */
  bearbeiten?: Tierereignis;
}

export interface Formular {
  el: HTMLElement;
  /** Fehlermeldung; gehört in den festen Fuss neben «Speichern» (dort ist sie immer sichtbar). */
  fehlerEl: HTMLElement;
  /**
   * Prüft die Eingaben. Bei Fehler: Text (wird sichtbar angezeigt, das Feld bekommt den Fokus und wird in die Mitte gescrollt).
   * Sonst die Details und eine Funktion, die die Werte für das nächste Mal merkt.
   */
  lesen(): { fehler: string } | { details: EreignisDetails; merken: () => void };
}

interface MedikamentVorgabe {
  menge?: string;
  anwendung?: string;
  milchTage?: number;
  fleischTage?: number;
  tierarzt?: string;
}

export const EREIGNIS_TYPEN: TierereignisTyp[] = ['brunst', 'besamung', 'traechtigkeit', 'abkalbung', 'trockenstellen', 'behandlung', 'klauenpflege', 'gewicht', 'weidegang', 'notiz'];

function haeufig(liste: (string | undefined)[], zuerst?: string): string[] {
  const zaehler = new Map<string, number>();
  for (const x of liste) if (x) zaehler.set(x, (zaehler.get(x) ?? 0) + 1);
  const sortiert = [...zaehler.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  return zuerst ? [zuerst, ...sortiert.filter((s) => s !== zuerst)] : sortiert;
}

export function ereignisFormular(typ: TierereignisTyp, ctx: FormularKontext): Formular {
  const alt = ctx.bearbeiten;
  const heute = heuteDatum();
  const datum = feldDatum(t('datum'), alt?.datum ?? heute);
  const chips = h('div', { class: 'st-datum-chips' },
    h('button', { class: 'chip', type: 'button', onClick: () => { datum.setzen(heute); aktualisieren(); } }, t('datumHeute')),
    h('button', { class: 'chip', type: 'button', onClick: () => { datum.setzen(plusTage(heute, -1)); aktualisieren(); } }, t('datumGestern')));
  const zeilen: HTMLElement[] = [datum.el, chips];
  const aktualisierer: (() => void)[] = [];
  const aktualisieren = () => aktualisierer.forEach((f) => f());
  datum.input?.addEventListener('input', aktualisieren);

  const notiz = feldText(typ === 'notiz' ? t('notizFeld') : t('notizOptional'), alt?.notiz ?? '', { mehrzeilig: true });
  let lesenTyp: () => { fehler: string; fokus?: HTMLElement } | { teil: Partial<EreignisDetails>; merken: () => void } = () => ({ teil: {}, merken: () => {} });
  const stiere = haeufig(ctx.ereignisse.filter((e) => e.typ === 'besamung').map((e) => e.besamung?.stier), zuletztLesen<string>('stall.stier'));
  const besamer = haeufig(ctx.ereignisse.filter((e) => e.typ === 'besamung').map((e) => e.besamung?.besamer), zuletztLesen<string>('stall.besamer'));

  if (typ === 'besamung') {
    const stier = feldText(t('stier'), alt?.besamung?.stier ?? zuletztLesen<string>('stall.stier') ?? '', { vorschlaege: stiere });
    const bes = feldText(t('besamer'), alt?.besamung?.besamer ?? zuletztLesen<string>('stall.besamer') ?? '', { vorschlaege: besamer });
    const art = feldAuswahl<'ki' | 'natursprung' | 'et'>(t('besamungsart'), [
      { wert: 'ki', name: t('evArtKi') }, { wert: 'natursprung', name: t('evArtNatur') }, { wert: 'et', name: t('evArtEt') },
    ], alt?.besamung?.art ?? zuletztLesen<'ki' | 'natursprung' | 'et'>('stall.besamungsart') ?? 'ki');
    zeilen.push(stier.el, bes.el, art.el);
    lesenTyp = () => {
      if (!stier.wert()) return { fehler: t('pflichtfeld', { feld: t('stier') }), fokus: stier.input };
      return {
        teil: { besamung: { stier: stier.wert(), besamer: bes.wert() || undefined, art: art.wert() } },
        merken: () => {
          zuletztMerken('stall.stier', stier.wert());
          zuletztMerken('stall.besamer', bes.wert());
          zuletztMerken('stall.besamungsart', art.wert());
        },
      };
    };
  }

  if (typ === 'traechtigkeit') {
    const erg = feldSegmente<'positiv' | 'negativ' | 'unklar'>(t('ergebnis'), [
      { wert: 'positiv', name: t('ergPositiv') }, { wert: 'negativ', name: t('ergNegativ') }, { wert: 'unklar', name: t('ergUnklar') },
    ], alt?.traechtigkeit?.ergebnis ?? 'positiv');
    const meth = feldAuswahl<string>(t('methode'), [
      { wert: 'ultraschall', name: t('methUltraschall') }, { wert: 'tastbefund', name: t('methTastbefund') }, { wert: 'milchtest', name: t('methMilchtest') },
    ], alt?.traechtigkeit?.methode ?? zuletztLesen<string>('stall.methode') ?? 'ultraschall');
    zeilen.push(erg.el, meth.el);
    lesenTyp = () => ({
      teil: { traechtigkeit: { ergebnis: erg.wert(), methode: meth.wert() } },
      merken: () => zuletztMerken('stall.methode', meth.wert()),
    });
  }

  if (typ === 'abkalbung') {
    const verlauf = feldSegmente<'leicht' | 'mittel' | 'schwer' | 'kaiserschnitt'>(t('verlauf'), [
      { wert: 'leicht', name: t('verlaufLeicht') }, { wert: 'mittel', name: t('verlaufMittel') },
      { wert: 'schwer', name: t('verlaufSchwer') }, { wert: 'kaiserschnitt', name: t('verlaufKaiserschnitt') },
    ], alt?.abkalbung?.verlauf ?? 'leicht');
    const kalbBereich = h('div', { class: 'st-unter' });
    const einzeln = ctx.anzahl === 1 && !alt;
    const kalbAn = feldSchalter(t('kalbAnlegen'), true, (an) => { kalbBereich.hidden = !an || tot.wert(); });
    const tot = feldSchalter(t('totgeburt'), !!alt?.abkalbung?.totgeburt, (an) => {
      kalbAn.setzen(!an);
      kalbBereich.hidden = an || !kalbAn.wert();
    });
    const kalbOhr = feldText(t('kalbOhrmarke'), '', { platzhalter: 'CH 120.…', autocapitalize: 'characters' });
    const kalbGeschl = feldSegmente<'w' | 'm'>(t('kalbGeschlecht'), [{ wert: 'w', name: t('geschlechtW') }, { wert: 'm', name: t('geschlechtM') }], 'w');
    const kalbName = feldText(t('kalbName'), '');
    kalbBereich.append(kalbOhr.el, kalbGeschl.el, kalbName.el);
    zeilen.push(verlauf.el, tot.el);
    if (einzeln) zeilen.push(kalbAn.el, kalbBereich);
    zeilen.push(hinweisZeile(t('abkalbungFolgen')));
    lesenTyp = () => {
      const totgeburt = tot.wert();
      const teil: Partial<EreignisDetails> = { abkalbung: { verlauf: verlauf.wert(), totgeburt: totgeburt || undefined } };
      if (einzeln && kalbAn.wert() && !totgeburt) {
        const o = ohrmarkeNormalisieren(kalbOhr.wert());
        if (!o.wert) return { fehler: t('kalbOhrmarkeFehlt'), fokus: kalbOhr.input };
        if (ctx.ohrmarken.has(o.wert)) return { fehler: t('kalbOhrmarkeDoppelt'), fokus: kalbOhr.input };
        teil.kalb = { ohrmarke: o.wert, geschlecht: kalbGeschl.wert() as Geschlecht, name: kalbName.wert() || undefined, rasse: ctx.tier?.rasse };
      }
      return { teil, merken: () => {} };
    };
  }

  if (typ === 'trockenstellen') {
    zeilen.push(hinweisZeile(t('trockenFolgen')));
  }

  if (typ === 'behandlung') {
    const b = (alt?.behandlung ?? {}) as Partial<BehandlungJournal>;
    const letzte = zuletztLesen<MedikamentVorgabe & { medikament?: string }>('stall.behandlung');
    const medikamente = zuletztLesen<Record<string, MedikamentVorgabe>>('stall.medikamente') ?? {};
    const namen = haeufig([...ctx.ereignisse.filter((e) => e.typ === 'behandlung').map((e) => e.behandlung?.medikament), ...Object.keys(medikamente)], letzte?.medikament);
    const diagnosen = haeufig(ctx.ereignisse.filter((e) => e.typ === 'behandlung').map((e) => e.behandlung?.diagnose));
    const tieraerzte = haeufig(ctx.ereignisse.filter((e) => e.typ === 'behandlung').map((e) => e.behandlung?.tierarzt), zuletztLesen<string>('stall.tierarzt'));

    const diagnose = feldText(t('diagnose'), b.diagnose ?? '', { vorschlaege: diagnosen });
    const medikament = feldText(t('medikament'), b.medikament ?? letzte?.medikament ?? '', { vorschlaege: namen });
    const menge = feldText(t('menge'), b.menge ?? letzte?.menge ?? '', { platzhalter: '10 ml' });
    const anwendung = feldAuswahl<string>(t('anwendung'), [
      { wert: 'injektion', name: t('anwInjektion') }, { wert: 'intramammaer', name: t('anwEuter') }, { wert: 'oral', name: t('anwOral') },
      { wert: 'aeusserlich', name: t('anwAeusserlich') }, { wert: 'andere', name: t('anwAndere') },
    ], b.anwendung ?? letzte?.anwendung ?? 'injektion');
    const tierarzt = feldText(t('tierarzt'), b.tierarzt ?? zuletztLesen<string>('stall.tierarzt') ?? '', { vorschlaege: tieraerzte });
    const herkunft = feldText(t('herkunft'), b.herkunft ?? '', { platzhalter: tierarzt.wert() });
    const ende = feldDatum(t('letzteGabe'), b.behandlungEnde ?? '');
    const basis = () => (ende.wert() && ende.wert() >= datum.wert() ? ende.wert() : datum.wert());
    const tageAlt = (bis?: Datum) => (bis && alt ? wartefristTage(b.behandlungEnde && b.behandlungEnde >= alt.datum ? b.behandlungEnde : alt.datum, bis) : undefined);
    const milch = feldZahl(t('fristMilch'), tageAlt(b.wartefristMilchBis) ?? letzte?.milchTage, { einheit: t('fristTage'), schritt: '1' });
    const fleisch = feldZahl(t('fristFleisch'), tageAlt(b.wartefristFleischBis) ?? letzte?.fleischTage, { einheit: t('fristTage'), schritt: '1' });
    const frist = h('div', { class: 'st-frist-hinweis' });
    const fristAnzeigen = () => {
      const fm = behandlungMitFristen({ diagnose: '', medikament: '', behandlungEnde: basis() }, datum.wert() || heute, milch.wert(), fleisch.wert());
      leeren(frist);
      anhaengen(frist, [
        fm.wartefristMilchBis ? h('span', { class: 'pille rot' }, `🥛 ${t('fristBis', { datum: datumKurz(fm.wartefristMilchBis, heute) })}`) : null,
        fm.wartefristFleischBis ? h('span', { class: 'pille rot' }, `🥩 ${t('fristBisFleisch', { datum: datumKurz(fm.wartefristFleischBis, heute) })}`) : null,
        !fm.wartefristMilchBis && !fm.wartefristFleischBis ? h('span', { class: 'pille grau' }, t('fristKeine')) : null,
      ]);
    };
    aktualisierer.push(fristAnzeigen);
    for (const f of [milch, fleisch, ende]) f.input?.addEventListener('input', fristAnzeigen);
    fristAnzeigen();
    // Bekanntes Medikament: Menge, Anwendung und Wartefristen von letztem Mal übernehmen
    medikament.input?.addEventListener('change', () => {
      const v = medikamente[medikament.wert()];
      if (!v) return;
      if (v.menge && !menge.wert()) menge.setzen(v.menge);
      if (v.anwendung) anwendung.setzen(v.anwendung);
      if (v.milchTage !== undefined) milch.setzen(v.milchTage);
      if (v.fleischTage !== undefined) fleisch.setzen(v.fleischTage);
      fristAnzeigen();
    });
    zeilen.push(diagnose.el, medikament.el, menge.el, anwendung.el, tierarzt.el, herkunft.el, ende.el, milch.el, fleisch.el, frist, hinweisZeile(t('behandlungHinweis')));
    lesenTyp = () => {
      if (!diagnose.wert()) return { fehler: t('pflichtfeld', { feld: t('diagnose') }), fokus: diagnose.input };
      if (!medikament.wert()) return { fehler: t('pflichtfeld', { feld: t('medikament') }), fokus: medikament.input };
      const basisB: Omit<BehandlungJournal, 'wartefristMilchBis' | 'wartefristFleischBis'> = {
        diagnose: diagnose.wert(), medikament: medikament.wert(), menge: menge.wert() || undefined,
        anwendung: anwendung.wert() as BehandlungJournal['anwendung'], tierarzt: tierarzt.wert() || undefined,
        herkunft: herkunft.wert() || undefined,
        behandlungEnde: ende.wert() && ende.wert() > datum.wert() ? ende.wert() : undefined,
      };
      const behandlung = behandlungMitFristen(basisB, datum.wert(), milch.wert(), fleisch.wert());
      return {
        teil: { behandlung },
        merken: () => {
          zuletztMerken('stall.tierarzt', tierarzt.wert());
          zuletztMerken('stall.behandlung', { medikament: medikament.wert(), menge: menge.wert(), anwendung: anwendung.wert(), milchTage: milch.wert(), fleischTage: fleisch.wert() });
          zuletztMerken('stall.medikamente', { ...medikamente, [medikament.wert()]: { menge: menge.wert(), anwendung: anwendung.wert(), milchTage: milch.wert(), fleischTage: fleisch.wert() } });
        },
      };
    };
  }

  if (typ === 'gewicht') {
    const kg = feldZahl(t('gewichtKg'), alt?.gewichtKg, { einheit: 'kg', schritt: '0.5' });
    zeilen.push(kg.el);
    lesenTyp = () => (kg.wert() === undefined ? { fehler: t('pflichtfeld', { feld: t('gewichtKg') }), fokus: kg.input } : { teil: { gewichtKg: kg.wert() }, merken: () => {} });
  }

  zeilen.push(notiz.el);
  const fehler = fehlerAnzeige();
  const el = h('div', { class: 'st-formular' }, gruppieren(zeilen));

  return {
    el,
    fehlerEl: fehler.el,
    lesen() {
      if (!datum.wert()) {
        const text = t('pflichtfeld', { feld: t('datum') });
        fehler.zeigen(text, datum.input);
        return { fehler: text };
      }
      const r = lesenTyp();
      if ('fehler' in r) {
        fehler.zeigen(r.fehler, r.fokus);
        return { fehler: r.fehler };
      }
      fehler.verbergen();
      const details: EreignisDetails = { typ, datum: datum.wert(), notiz: notiz.wert() || undefined, ...r.teil };
      return { details, merken: r.merken };
    },
  };
}

/** Teilt Zeilen in Gruppen (weisse Karten) und lose Elemente (Hinweise, Chips) auf. */
function gruppieren(zeilen: HTMLElement[]): HTMLElement[] {
  const aus: HTMLElement[] = [];
  let aktuell: HTMLElement[] = [];
  const abschliessen = () => {
    if (aktuell.length) aus.push(h('div', { class: 'gruppe st-gruppe' }, aktuell));
    aktuell = [];
  };
  for (const z of zeilen) {
    const lose = z.classList.contains('st-datum-chips') || z.classList.contains('st-frist-hinweis') || z.classList.contains('st-hinweis');
    if (lose) {
      abschliessen();
      aus.push(z);
    } else aktuell.push(z); // auch der Unterbereich (Kalb) bleibt in der Gruppe
  }
  abschliessen();
  return aus;
}
