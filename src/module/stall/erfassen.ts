// Erfassen eines Tierereignisses: Tier(e) wählen → Ereignis → Details → Speichern (mit «Rückgängig»).
// Von der Kuhkarte aus ist das Tier schon gewählt; die Kacheln dort öffnen direkt die Details.
import { zuletztLesen, zuletztMerken } from '../../kern/betrieb';
import type { Tier, Tierereignis, TierereignisTyp } from '../../kern/typen';
import { blattOeffnen } from '../../ui/blatt';
import { anhaengen, h, leeren } from '../../ui/dom';
import { icon } from '../../ui/icons';
import { gruppeEinzahl, EREIGNIS_EMOJI, ereignisName, tierTitel } from './anzeige';
import { Aenderung } from './aenderung';
import { standLaden, type Stand } from './daten';
import { EREIGNIS_TYPEN, ereignisFormular, type FormularKontext } from './ereignisform';
import { ohrmarkeKurz, ohrmarkeNormalisieren, tierPasst, tierSortKey } from './ohrmarke';
import { suchfeld } from '../../ui/seite';
import { toast } from '../../ui/toast';
import { ereignisErfassen } from './tierereignis';
import { t } from './texte';

const ZULETZT = 'stall.zuletztTiere';

function kontextBauen(stand: Stand, tiere: Tier[], bearbeiten?: Tierereignis): FormularKontext {
  return {
    anzahl: tiere.length,
    tier: tiere.length === 1 ? tiere[0] : undefined,
    ereignisse: stand.ereignisse,
    ohrmarken: new Set(stand.tiere.map((x) => ohrmarkeNormalisieren(x.ohrmarke).wert)),
    bearbeiten,
  };
}

function tiereMerken(ids: string[]): void {
  const alt = zuletztLesen<string[]>(ZULETZT) ?? [];
  zuletztMerken(ZULETZT, [...ids, ...alt.filter((x) => !ids.includes(x))].slice(0, 12));
}

/** Öffnet das Erfassungsblatt. Ohne `tierIds` zuerst Tiere wählen, ohne `typ` die Ereignis-Kacheln zeigen. */
export async function ereignisErfassenOeffnen(opt: { tierIds?: string[]; typ?: TierereignisTyp } = {}): Promise<void> {
  const stand = await standLaden();
  const aktive = stand.tiere.filter((x) => x.status === 'aktiv');
  let ids = (opt.tierIds ?? []).filter((id) => stand.tiere.some((x) => x.id === id));
  const koerper = h('div', { class: 'st-erfassen' });
  const blatt = blattOeffnen({ titel: t('erfassenTitel'), inhalt: koerper, links: { text: t('abbrechen') }, rechts: null, gross: true });

  const gewaehlteTiere = () => ids.map((id) => stand.tiere.find((x) => x.id === id)).filter((x): x is Tier => !!x);
  const tierText = () => {
    const l = gewaehlteTiere();
    return l.length === 1 ? tierTitel(l[0]) : t('tiereAnzahl', { n: l.length });
  };

  // ---------------- Schritt 1: Tiere
  function schrittTiere() {
    const gewaehlt = new Set<string>();
    const listeEl = h('div', { class: 'st-tierliste' });
    const fuss = h('div', { class: 'st-fuss' });
    const such = suchfeld(t('suchen'), '', () => zeichnen());
    such.input.setAttribute('autofocus', '');

    const zeile = (tier: Tier) => {
      const an = gewaehlt.has(tier.id);
      const haken = h('button', {
        class: `st-haken${an ? ' an' : ''}`, type: 'button', 'aria-pressed': String(an), 'aria-label': tierTitel(tier),
        onClick: () => umschalten(tier.id),
      }, an ? icon('haken') : null);
      const text = h('button', {
        class: 'st-tierzeile-text', type: 'button',
        onClick: () => {
          if (gewaehlt.size === 0) {
            ids = [tier.id];
            schrittTyp();
          } else umschalten(tier.id);
        },
      }, h('span', { class: 'zeile-titel' }, tierTitel(tier)), h('span', { class: 'zeile-unter' }, `${ohrmarkeKurz(tier.ohrmarke)} · ${gruppeEinzahl(tier.gruppe)}`));
      return h('div', { class: `zeile st-tierzeile${an ? ' gewaehlt' : ''}` }, haken, text);
    };
    const umschalten = (id: string) => {
      if (gewaehlt.has(id)) gewaehlt.delete(id);
      else gewaehlt.add(id);
      zeichnen();
    };
    function zeichnen() {
      leeren(listeEl);
      const q = such.input.value;
      const treffer = aktive.filter((x) => tierPasst(x, q)).sort((a, b) => tierSortKey(a).localeCompare(tierSortKey(b), 'de-CH'));
      if (!q.trim()) {
        const zuletzt = (zuletztLesen<string[]>(ZULETZT) ?? []).map((id) => aktive.find((x) => x.id === id)).filter((x): x is Tier => !!x).slice(0, 6);
        if (zuletzt.length) listeEl.append(h('h3', { class: 'gruppe-titel' }, t('zuletztVerwendet')), h('div', { class: 'gruppe' }, zuletzt.map(zeile)), h('h3', { class: 'gruppe-titel' }, t('alleTiere')));
      }
      listeEl.append(treffer.length ? h('div', { class: 'gruppe' }, treffer.map(zeile)) : h('p', { class: 'st-hinweis' }, t('keineTiereZumWaehlen')));
      leeren(fuss);
      if (gewaehlt.size) {
        fuss.append(h('button', { class: 'knopf-primaer', type: 'button', onClick: () => { ids = [...gewaehlt]; schrittTyp(); } }, t('weiter', { n: gewaehlt.size })));
      }
    }
    leeren(koerper);
    koerper.append(h('h3', { class: 'st-schritt-titel' }, t('tierWaehlen')), h('p', { class: 'blatt-info' }, t('tierWaehlenHinweis')), h('div', { class: 'such-bereich' }, such.el), listeEl, fuss);
    zeichnen();
  }

  // ---------------- Schritt 2: Ereignis
  function schrittTyp() {
    leeren(koerper);
    const zurueck = opt.tierIds?.length ? null : h('button', { class: 'text-knopf', type: 'button', onClick: schrittTiere }, `‹ ${t('zurueck')}`);
    anhaengen(koerper, [
      zurueck,
      h('h3', { class: 'st-schritt-titel' }, t('ereignisWaehlen')),
      h('p', { class: 'blatt-info' }, tierText()),
      h('div', { class: 'st-kacheln' }, EREIGNIS_TYPEN.map((typ) =>
        h('button', { class: 'st-kachel', type: 'button', onClick: () => schrittDetails(typ) },
          h('span', { class: 'st-kachel-emoji' }, EREIGNIS_EMOJI[typ]), h('span', {}, ereignisName(typ))))),
    ]);
  }

  // ---------------- Schritt 3: Details
  function schrittDetails(typ: TierereignisTyp) {
    const tiere = gewaehlteTiere();
    const form = ereignisFormular(typ, kontextBauen(stand, tiere));
    const speichern = h('button', { class: 'knopf-primaer st-speichern', type: 'button' }, t('speichern')) as HTMLButtonElement;
    speichern.addEventListener('click', async () => {
      const r = form.lesen();
      if ('fehler' in r) return;
      speichern.disabled = true;
      const erg = await ereignisErfassen({ tierIds: ids, ...r.details });
      r.merken();
      tiereMerken(ids);
      blatt.schliessen();
      let text = tiere.length === 1
        ? t('erfasst', { ereignis: ereignisName(typ), tier: tierTitel(tiere[0]) })
        : t('erfasstMehrere', { ereignis: ereignisName(typ), n: tiere.length });
      if (erg.kalb) text += t('kalbAngelegt', { ohrmarke: ohrmarkeKurz(erg.kalb.ohrmarke) });
      toast(text, { text: t('rueckgaengig'), fn: () => void erg.aenderung.rueckgaengig().then(() => toast(t('rueckgaengigGemacht'))) });
    });
    leeren(koerper);
    const zurueck = opt.typ && opt.tierIds?.length ? null : h('button', { class: 'text-knopf', type: 'button', onClick: schrittTyp }, `‹ ${t('zurueck')}`);
    anhaengen(koerper, [
      zurueck,
      h('h3', { class: 'st-schritt-titel' }, `${EREIGNIS_EMOJI[typ]}  ${ereignisName(typ)}`),
      h('p', { class: 'blatt-info' }, tierText()),
      form.el,
      h('div', { class: 'st-fuss' }, form.fehlerEl, speichern),
    ]);
  }

  if (!ids.length) schrittTiere();
  else if (opt.typ) schrittDetails(opt.typ);
  else schrittTyp();
}

/** Bearbeitet ein vorhandenes Ereignis (nur dessen Angaben, ohne Nebenwirkungen auf das Tier). */
export async function ereignisBearbeitenOeffnen(ereignis: Tierereignis): Promise<void> {
  const stand = await standLaden();
  const tier = stand.tiere.find((x) => x.id === ereignis.tierId);
  const form = ereignisFormular(ereignis.typ, kontextBauen(stand, tier ? [tier] : [], ereignis));
  const speichern = h('button', { class: 'knopf-primaer st-speichern', type: 'button' }, t('speichern')) as HTMLButtonElement;
  const blatt = blattOeffnen({
    titel: t('ereignisBearbeitenTitel', { ereignis: ereignisName(ereignis.typ) }),
    inhalt: [form.el, h('div', { class: 'st-fuss' }, form.fehlerEl, speichern)],
    links: { text: t('abbrechen') }, rechts: null, gross: true,
  });
  speichern.addEventListener('click', async () => {
    const r = form.lesen();
    if ('fehler' in r) return;
    speichern.disabled = true;
    const d = r.details;
    const aenderung = new Aenderung();
    await aenderung.aendern('tierereignisse', ereignis, {
      datum: d.datum,
      notiz: d.notiz,
      besamung: d.besamung,
      traechtigkeit: d.traechtigkeit,
      abkalbung: d.abkalbung ? { ...ereignis.abkalbung, ...d.abkalbung } : undefined,
      behandlung: d.behandlung,
      gewichtKg: d.gewichtKg,
    });
    r.merken();
    blatt.schliessen();
    toast(t('evGespeichert'), { text: t('rueckgaengig'), fn: () => void aenderung.rueckgaengig().then(() => toast(t('rueckgaengigGemacht'))) });
  });
}
