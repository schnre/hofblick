// Arbeit erfassen – der wichtigste Ablauf der App.
// Felder wählen → Was? → Details → Speichern. Höchstens 3–4 Tipper, zuletzt verwendete Werte vorausgefüllt.
import { zuletztLesen } from '../../../kern/betrieb';
import { heute, jahrVon, plusTage } from '../../../kern/datum';
import { flaecheText } from '../../../kern/einheiten';
import { sammlung } from '../../../kern/speicher';
import type { Datum, Feld, Massnahme, MassnahmeTyp } from '../../../kern/typen';
import { mehrsprachig } from '../../../i18n';
import { tk } from '../../../i18n/kern';
import { h } from '../../../ui/dom';
import { gruppe, suchfeld } from '../../../ui/seite';
import { toast } from '../../../ui/toast';
import { kulturHolen } from '../../agronomie';
import { anbauImJahr, anzeigeJahr, naechsteSchnittnummer } from '../logik/anbau';
import { felderGruppieren, felderSortieren, summeAren } from '../logik/feld';
import { ERFASSEN_TYPEN, MASSNAHME_EMOJI, bekannteMittel, haeufigeProdukte } from '../logik/massnahme';
import { arbeitErfassen, erfassungRueckgaengig, massnahmeAendern } from '../speichern';
import { t } from '../texte';
import { blatt, felderText, fehlerBox, haken, kulturPunkt, textZeile } from './bausteine';
import { formularFuer, type Formular } from './formulare';

export interface ErfassenOptionen {
  feldIds?: string[];
  typ?: MassnahmeTyp;
  /** Eine bestehende Massnahme bearbeiten (nur dieses Feld). */
  bearbeiten?: Massnahme;
}

type Schritt = 'felder' | 'typ' | 'details';

/** Datumswahl: Heute / Gestern / Datum. */
function datumWahl(start: Datum, onWert: (d: Datum) => void): HTMLElement {
  const gestern = plusTage(heute(), -1);
  let art: 'heute' | 'gestern' | 'datum' = start === heute() ? 'heute' : start === gestern ? 'gestern' : 'datum';
  const input = h('input', { type: 'date', class: 'datum-eingabe', 'aria-label': t('datum') }) as HTMLInputElement;
  input.value = start;
  input.addEventListener('input', () => { if (input.value) onWert(input.value); });
  const knoepfe: Record<string, HTMLElement> = {};
  const setzen = (a: typeof art) => {
    art = a;
    for (const [k, b] of Object.entries(knoepfe)) {
      b.classList.toggle('aktiv', k === a);
      b.setAttribute('aria-checked', String(k === a));
    }
    input.classList.toggle('versteckt', a !== 'datum');
    if (a === 'heute') onWert(heute());
    if (a === 'gestern') onWert(gestern);
    if (a === 'datum') { if (!input.value) input.value = heute(); onWert(input.value); try { input.showPicker?.(); } catch { /* kein Picker */ } }
  };
  const knopf = (k: typeof art, text: string) => (knoepfe[k] = h('button', { type: 'button', class: 'chip datum-chip', role: 'radio', onClick: () => setzen(k) }, text));
  const wrap = h('div', { class: 'datum-wahl' },
    h('div', { class: 'chip-wolke gross' }, knopf('heute', tk('heute')), knopf('gestern', tk('gestern')), knopf('datum', t('datumWaehlen'))), input);
  for (const [k, b] of Object.entries(knoepfe)) {
    b.classList.toggle('aktiv', k === art);
    b.setAttribute('aria-checked', String(k === art));
  }
  input.classList.toggle('versteckt', art !== 'datum');
  return wrap;
}

export async function erfassenOeffnen(opt: ErfassenOptionen = {}): Promise<void> {
  const [alleFelder, massnahmen, anbau] = await Promise.all([sammlung('felder').alle(), sammlung('massnahmen').alle(), sammlung('anbau').alle()]);
  const anzeigeFuer = (f: Feld) => anzeigeJahr(anbau.filter((x) => x.feldId === f.id), heute(), (c) => !!kulturHolen(c).winter);
  const kulturVon = (f: Feld): string => {
    const a = anbauImJahr(anbau.filter((x) => x.feldId === f.id), anzeigeFuer(f))[0];
    return a ? mehrsprachig(kulturHolen(a.kultur).name) : '';
  };
  const felder = felderSortieren(alleFelder.filter((f) => f.aktiv || opt.bearbeiten?.feldId === f.id), 'name');
  if (!felder.length) { toast(t('keineFelderErfassen')); return; }

  const bearbeiten = opt.bearbeiten;
  const gewaehlt = new Set<string>(bearbeiten ? [bearbeiten.feldId] : (opt.feldIds ?? []).filter((id) => felder.some((f) => f.id === id)));
  let typ: MassnahmeTyp | undefined = bearbeiten?.typ ?? opt.typ;
  let datum: Datum = bearbeiten?.datum ?? heute();
  let notiz = bearbeiten?.notiz ?? '';
  let formular: Formular | undefined;
  let schritt: Schritt = bearbeiten ? 'details' : gewaehlt.size === 0 ? 'felder' : typ ? 'details' : 'typ';
  /** Wurde der Schritt «Felder» von Anfang an übersprungen? Dann gibt es dort kein «Zurück». */
  const feldWahlUebersprungen = gewaehlt.size > 0;
  let suche = '';

  const container = h('div', { class: 'erfassen' });
  const gewaehlteFelder = () => felder.filter((f) => gewaehlt.has(f.id));
  const summe = () => `${felderText(gewaehlt.size)} · ${flaecheText(summeAren(gewaehlteFelder()))}`;

  const b = blatt({
    titel: bearbeiten ? t('eintragBearbeiten') : t('feldarbeitErfassen'),
    gross: true,
    links: { text: tk('abbrechen') },
    rechts: null,
    inhalt: container,
  });

  /** Fehlermeldung direkt über dem Speichern-Knopf (der Fuss klebt am unteren Rand und ist immer sichtbar). */
  const fehler = fehlerBox();
  function fuss(knopf: HTMLElement, mitFehler = false): HTMLElement {
    return h('div', { class: 'erf-fuss' }, mitFehler ? fehler.el : null, knopf);
  }

  // ---------------------------------------------------------- Schritt 1: Felder
  function zeigeFelder() {
    let alleText: (() => void) | undefined;
    const liste = h('div');
    const weiter = h('button', { class: 'knopf-primaer', onClick: () => { if (gewaehlt.size) zeige(typ ? 'details' : 'typ'); } }) as HTMLButtonElement;
    const knopfText = () => {
      weiter.disabled = gewaehlt.size === 0;
      weiter.textContent = gewaehlt.size ? `${tk('weiter')} · ${summe()}` : t('feldWaehlenHinweis');
    };
    const sichtbar = () => felder.filter((f) => !suche.trim() || f.name.toLowerCase().includes(suche.trim().toLowerCase()) || kulturVon(f).toLowerCase().includes(suche.trim().toLowerCase()));
    const zeichnen = () => {
      const gruppen = felderGruppieren(sichtbar());
      liste.replaceChildren(...(gruppen.length ? gruppen.map((g) => gruppe(t(`feldtyp_${g.typ}`), g.felder.map((f) => {
        const zeile = h('button', {
          class: `zeile zeile-knopf${gewaehlt.has(f.id) ? ' gewaehlt' : ''}`, 'aria-pressed': String(gewaehlt.has(f.id)), 'data-feld': f.id,
          onClick: () => {
            if (gewaehlt.has(f.id)) gewaehlt.delete(f.id); else gewaehlt.add(f.id);
            const an = gewaehlt.has(f.id);
            zeile.classList.toggle('gewaehlt', an);
            zeile.setAttribute('aria-pressed', String(an));
            zeile.querySelector('.haken')!.replaceWith(haken(an));
            knopfText();
            alleText?.();
          },
        }, kulturPunkt(anbauImJahr(anbau.filter((x) => x.feldId === f.id), anzeigeFuer(f))[0]?.kultur),
        h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, f.name),
          h('span', { class: 'zeile-unter' }, [kulturVon(f) || t('keineKultur'), flaecheText(f.flaecheAren)].join(' · '))),
        haken(gewaehlt.has(f.id)));
        return zeile;
      }))) : [h('p', { class: 'blatt-info' }, t('keineTreffer'))]));
      alleText?.();
    };
    const s = suchfeld(tk('suchen'), suche, (v) => { suche = v; zeichnen(); });
    const alleAn = () => sichtbar().length > 0 && sichtbar().every((f) => gewaehlt.has(f.id));
    const alle = h('button', { class: 'text-knopf', onClick: () => {
      const an = alleAn();
      for (const f of sichtbar()) { if (an) gewaehlt.delete(f.id); else gewaehlt.add(f.id); }
      zeichnen();
      knopfText();
    } }, t('alleWaehlen'));
    alleText = () => { alle.textContent = alleAn() ? t('keineWaehlen') : t('alleWaehlen'); };
    zeichnen();
    knopfText();
    container.replaceChildren(
      h('h2', { class: 'erf-titel' }, t('welcheFelder')),
      h('div', { class: 'such-bereich erf-suche' }, s.el, alle),
      liste,
      fuss(weiter),
    );
  }

  // ---------------------------------------------------------- Schritt 2: Was?
  function summenChip(): HTMLElement {
    const el = h('button', { class: 'erf-felder-chip', onClick: () => { if (!bearbeiten) zeige('felder'); } },
      h('span', {}, summe()), bearbeiten ? null : h('span', { class: 'aendern' }, t('aendern')));
    return el;
  }

  function zeigeTyp() {
    const kacheln = ERFASSEN_TYPEN.map((x) =>
      h('button', { class: 'kachel', 'data-typ': x, onClick: () => { typ = x; zeige('details'); } },
        h('span', { class: 'kachel-emoji' }, MASSNAHME_EMOJI[x]), h('span', { class: 'kachel-text' }, t(`typ_${x}`))));
    container.replaceChildren(
      h('div', { class: 'erf-nav' }, feldWahlUebersprungen ? null : h('button', { class: 'text-knopf', onClick: () => zeige('felder') }, `‹ ${tk('zurueck')}`), summenChip()),
      h('h2', { class: 'erf-titel' }, t('wasGemacht')),
      h('div', { class: 'kachel-raster' }, kacheln),
    );
  }

  // ---------------------------------------------------------- Schritt 3: Details
  function zeigeDetails() {
    const t0 = typ!;
    const start: Record<string, unknown> | undefined = bearbeiten
      ? { ...(bearbeiten.details as unknown as Record<string, unknown>), bearbeiten: true }
      : zuletztLesen<Record<string, unknown>>(`felder.${t0}`);
    const waehlt = gewaehlteFelder();
    const schnittNr = naechsteSchnittnummer(massnahmen, waehlt.map((f) => f.id), jahrVon(datum));
    formular = formularFuer(t0, {
      felder: waehlt,
      start,
      datum: () => datum,
      vorlagen: { haeufigeProdukte: haeufigeProdukte(massnahmen), mittelNamen: bekannteMittel(massnahmen), massnahmen, naechsteSchnittnummer: schnittNr },
    });
    fehler.verbergen();
    const notizZeile = textZeile(t0 === 'notiz' ? t('notiz') : t('notizOptional'), notiz, { mehrzeilig: true, platzhalter: t('notizPlatzhalter'), onWert: (v) => { notiz = v; } });
    const speichern = h('button', { class: 'knopf-primaer', onClick: () => void sichern() }, `${tk('speichern')} · ${gewaehlt.size === 1 ? waehlteName() : felderText(gewaehlt.size)}`);
    container.replaceChildren(
      h('div', { class: 'erf-nav' },
        bearbeiten ? null : h('button', { class: 'text-knopf', onClick: () => zeige('typ') }, `‹ ${tk('zurueck')}`),
        summenChip()),
      h('h2', { class: 'erf-titel' }, `${MASSNAHME_EMOJI[t0]}  ${t(`typ_${t0}`)}`),
      formular.el,
      gruppe(t('datum'), [h('div', { class: 'datum-zeile' }, datumWahl(datum, (d) => { datum = d; formular?.datumGeaendert?.(); }))]),
      gruppe(null, [notizZeile.el]),
      fuss(speichern, true),
    );
  }
  const waehlteName = () => gewaehlteFelder()[0]?.name ?? '';

  async function sichern() {
    if (!formular || !typ) return;
    const r = formular.lesen();
    if ('fehler' in r) { fehler.zeigen(r.fehler, r.fokus); return; }
    if (typ === 'notiz' && !notiz.trim()) { fehler.zeigen(t('notizFehlt'), container.querySelector('textarea')); return; }
    fehler.verbergen();
    const felderGewaehlt = gewaehlteFelder();
    if (bearbeiten) {
      const feld = felderGewaehlt[0];
      const alt = bearbeiten;
      const e = await massnahmeAendern(alt, { datum, details: r.details, notiz }, feld);
      b.schliessen();
      toast(tk('gespeichert'), {
        text: tk('rueckgaengig'),
        fn: () => {
          void sammlung('massnahmen').speichern(alt);
          for (const a of e.neueAnbau) void sammlung('anbau').loeschen(a.id);
          for (const a of e.alteAnbau) void sammlung('anbau').speichern(a);
        },
      });
      return;
    }
    const e = await arbeitErfassen({ felder: felderGewaehlt, datum, typ, details: r.details, notiz, merken: r.merken });
    b.schliessen();
    toast(`${tk('gespeichert')} · ${felderGewaehlt.length === 1 ? felderGewaehlt[0].name : felderText(felderGewaehlt.length)}`, {
      text: tk('rueckgaengig'),
      fn: () => void erfassungRueckgaengig(e),
    });
  }

  function zeige(s: Schritt) {
    schritt = s;
    if (s === 'felder') zeigeFelder();
    else if (s === 'typ') zeigeTyp();
    else zeigeDetails();
    b.koerper.scrollTop = 0;
  }
  zeige(schritt);
}
