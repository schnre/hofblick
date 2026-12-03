// Tier von Hand erfassen oder bearbeiten, Abgang erfassen.
import { heute as heuteDatum } from '../../kern/datum';
import type { Datum, Geschlecht, Tier, TierGruppe } from '../../kern/typen';
import { blattOeffnen } from '../../ui/blatt';
import { h } from '../../ui/dom';
import { toast } from '../../ui/toast';
import { navigieren } from '../../app/registry';
import { sammlung } from '../../kern/speicher';
import { Aenderung } from './aenderung';
import { gruppeName } from './anzeige';
import { feldAuswahl, feldDatum, feldSegmente, feldText, feldZahl, fehlerAnzeige, hinweisZeile } from './formular';
import { gruppeVorschlagen, TRAGZEIT_TAGE } from './fristen';
import { ohrmarkeNormalisieren } from './ohrmarke';
import { abgangErfassen } from './tierereignis';
import { t } from './texte';

const GRUPPEN: TierGruppe[] = ['laktierend', 'galt', 'rind', 'kalb', 'stier', 'mast', 'andere'];
const RASSEN = Object.keys(TRAGZEIT_TAGE);

/** Neues Tier erfassen (ohne `tier`) oder ein vorhandenes bearbeiten. */
export async function tierFormularOeffnen(tier?: Tier): Promise<void> {
  const alle = await sammlung('tiere').alle();
  const vorhanden = new Set(alle.filter((x) => x.id !== tier?.id).map((x) => ohrmarkeNormalisieren(x.ohrmarke).wert));
  const heute = heuteDatum();
  const ohr = feldText(t('ohrmarke'), tier?.ohrmarke ?? '', { platzhalter: 'CH 120.1234.5678.9', autocapitalize: 'characters' });
  const name = feldText(t('tierName'), tier?.name ?? '');
  const geschlecht = feldSegmente<Geschlecht>(t('feldGeschlecht'), [
    { wert: 'w', name: t('geschlechtW') }, { wert: 'm', name: t('geschlechtM') }, { wert: 'mk', name: t('geschlechtMk') },
  ], tier?.geschlecht ?? 'w');
  const rasse = feldText(t('rasse'), tier?.rasse ?? '', { vorschlaege: RASSEN, autocapitalize: 'characters' });
  const geburt = feldDatum(t('tierGeburt'), tier?.geburt ?? '');
  const gruppe = feldAuswahl<TierGruppe>(t('gruppe'), GRUPPEN.map((g) => ({ wert: g, name: gruppeName(g) })), tier?.gruppe ?? 'laktierend');
  const laktation = feldZahl(t('tierLaktation'), tier?.laktation, { schritt: '1', min: 0 });
  const mutter = feldText(t('tierMutter'), tier?.mutterOhrmarke ?? '', { vorschlaege: alle.filter((x) => x.geschlecht === 'w').map((x) => x.ohrmarke) });
  const vater = feldText(t('tierVater'), tier?.vater ?? '');
  const hb = feldText(t('herdebuch'), tier?.herdebuchNr ?? '');
  const notiz = feldText(t('notizFeld'), tier?.notiz ?? '', { mehrzeilig: true });
  const fehler = fehlerAnzeige();
  let gruppeManuell = !!tier;
  gruppe.input?.addEventListener('change', () => { gruppeManuell = true; });
  const vorschlagen = () => {
    if (gruppeManuell) return;
    gruppe.setzen(gruppeVorschlagen(geschlecht.wert(), geburt.wert() || undefined, heute));
  };
  geburt.input?.addEventListener('change', vorschlagen);

  const speichern = h('button', { class: 'knopf-primaer st-speichern', type: 'button' }, t('speichern')) as HTMLButtonElement;
  const blatt = blattOeffnen({
    titel: t(tier ? 'tierBearbeitenTitel' : 'tierNeuTitel'),
    inhalt: [
      h('div', { class: 'gruppe' }, [ohr.el, name.el, geschlecht.el, rasse.el, geburt.el]),
      hinweisZeile(t('tierOhrmarkeHinweis')),
      h('div', { class: 'gruppe st-gruppe' }, [gruppe.el, laktation.el]),
      h('div', { class: 'gruppe st-gruppe' }, [mutter.el, vater.el, hb.el]),
      h('div', { class: 'gruppe st-gruppe' }, [notiz.el]),
      h('div', { class: 'st-fuss' }, fehler.el, speichern),
    ],
    links: { text: t('abbrechen') }, rechts: null, gross: true,
  });
  speichern.addEventListener('click', async () => {
    const o = ohrmarkeNormalisieren(ohr.wert());
    if (!o.wert) return fehler.zeigen(t('tierOhrmarkeFehlt'), ohr.input);
    if (vorhanden.has(o.wert)) return fehler.zeigen(t('tierOhrmarkeDoppelt'), ohr.input);
    fehler.verbergen();
    speichern.disabled = true;
    const m = mutter.wert() ? ohrmarkeNormalisieren(mutter.wert()).wert : undefined;
    const werte = {
      ohrmarke: o.wert, name: name.wert() || undefined, geschlecht: geschlecht.wert(), rasse: rasse.wert().toUpperCase() || undefined,
      geburt: (geburt.wert() as Datum) || undefined, gruppe: gruppe.wert(), laktation: laktation.wert(), mutterOhrmarke: m,
      vater: vater.wert() || undefined, herdebuchNr: hb.wert() || undefined, notiz: notiz.wert() || undefined,
    };
    const aenderung = new Aenderung();
    let ziel: Tier | undefined;
    if (tier) ziel = await aenderung.aendern('tiere', tier, werte);
    else {
      const roh = werte as Record<string, unknown>;
      for (const k of Object.keys(roh)) if (roh[k] === undefined) delete roh[k];
      ziel = await aenderung.anlegen('tiere', { ...(werte as Omit<Tier, 'id' | 'betriebId' | 'erstellt' | 'geaendert' | 'geloescht'>), status: 'aktiv', zugang: { datum: heute, grund: 'andere' } });
    }
    blatt.schliessen();
    toast(t(tier ? 'tierGespeichert' : 'tierErfasstName', { name: o.wert }), { text: t('rueckgaengig'), fn: () => void aenderung.rueckgaengig().then(() => toast(t('rueckgaengigGemacht'))) });
    if (!tier && ziel) navigieren('tier', ziel.id);
  });
}

/** Abgang erfassen: Datum, Grund, Käufer. */
export function abgangOeffnen(tier: Tier): void {
  const datum = feldDatum(t('abgangDatumFeld'), heuteDatum());
  const grund = feldAuswahl<NonNullable<Tier['abgang']>['grund']>(t('abgangGrund'), [
    { wert: 'verkauf', name: t('abgangVerkauf') }, { wert: 'schlachtung', name: t('abgangSchlachtung') }, { wert: 'tod', name: t('abgangTod') },
    { wert: 'alp', name: t('abgangAlp') }, { wert: 'andere', name: t('abgangAndere') },
  ], 'verkauf');
  const an = feldText(t('abgangAn'), '');
  const fehler = fehlerAnzeige();
  const speichern = h('button', { class: 'knopf-primaer st-speichern', type: 'button' }, t('speichern')) as HTMLButtonElement;
  const blatt = blattOeffnen({
    titel: t('abgangTitel'), inhalt: [h('div', { class: 'gruppe' }, [datum.el, grund.el, an.el]), h('div', { class: 'st-fuss' }, fehler.el, speichern)],
    links: { text: t('abbrechen') }, rechts: null,
  });
  speichern.addEventListener('click', async () => {
    if (!datum.wert()) return fehler.zeigen(t('pflichtfeld', { feld: t('abgangDatumFeld') }), datum.input);
    speichern.disabled = true;
    const aenderung = await abgangErfassen(tier.id, { datum: datum.wert(), grund: grund.wert(), an: an.wert() || undefined });
    blatt.schliessen();
    toast(t('abgangErfasstName', { name: tier.name ?? tier.ohrmarke }), { text: t('rueckgaengig'), fn: () => void aenderung.rueckgaengig().then(() => toast(t('rueckgaengigGemacht'))) });
  });
}
