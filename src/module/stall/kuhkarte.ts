// Kuhkarte: Route «tier/<id>». Status und Fristen, Milch, Ereignisse, Abstammung.
import { abschnitteEinfuegen, type Ansicht } from '../../app/registry';
import { heute as heuteDatum, tageZwischen } from '../../kern/datum';
import { zahl } from '../../kern/einheiten';
import { beobachten } from '../../kern/speicher';
import type { Datum, Tier, Tierereignis } from '../../kern/typen';
import { aktionen, blattOeffnen } from '../../ui/blatt';
import { h, leeren } from '../../ui/dom';
import { icon } from '../../ui/icons';
import { leer, seite } from '../../ui/seite';
import { toast } from '../../ui/toast';
import {
  EREIGNIS_EMOJI, abgangGrundName, alterText, datumKurz, datumMitJahr, ereignisDetail, ereignisName, gruppeName, relativ, tageText, tierTitel,
} from './anzeige';
import { Aenderung } from './aenderung';
import { milchDurchschnitt, standLaden, tagesmengen } from './daten';
import { verlaufSvg } from './diagramm';
import { ereignisBearbeitenOeffnen, ereignisErfassenOeffnen } from './erfassen';
import { FRISTEN, rasseCode, tierStatus, type TierStatus } from './fristen';
import { milchErfassenOeffnen } from './milch';
import { ohrmarkeNormalisieren } from './ohrmarke';
import { t } from './texte';
import { abgangOeffnen, tierFormularOeffnen } from './tierform';
import { abgangAufheben as abgangAufhebenLogik, tierLoeschbar } from './tierereignis';
import { importOeffnen } from './importieren';

function wert(label: string, text: string, klasse = ''): HTMLElement {
  return h('div', { class: `zeile st-wert ${klasse}` }, h('span', { class: 'st-wert-label' }, label), h('span', { class: 'st-wert-text' }, text));
}

function schnellTypen(tier: Tier, st: TierStatus): ('brunst' | 'besamung' | 'traechtigkeit' | 'trockenstellen' | 'behandlung' | 'abkalbung' | 'klauenpflege' | 'notiz')[] {
  if (st.fortpflanzung === 'keine') return ['behandlung', 'klauenpflege', 'notiz'];
  if (st.fortpflanzung === 'besamt') return ['traechtigkeit', 'brunst', 'behandlung'];
  if (st.fortpflanzung === 'traechtig') return tier.gruppe === 'galt' ? ['abkalbung', 'behandlung', 'notiz'] : ['trockenstellen', 'behandlung', 'abkalbung'];
  return ['brunst', 'besamung', 'behandlung'];
}

export function kuhkarteAnsicht(): Ansicht {
  const s = seite(t('kuhkarte'), {
    links: h('a', { class: 'nav-knopf', href: '#/stall' }, icon('zurueck'), t('zurueckStall')),
  });
  const bearbeiten = h('button', { class: 'nav-knopf', type: 'button' }, t('bearbeiten'));
  s.navbar.querySelector('.navbar-rechts')?.append(bearbeiten);
  s.el.classList.add('mit-plus');
  let tierId = '';
  let abmelden: (() => void)[] = [];
  let tierAktuell: Tier | undefined;
  bearbeiten.addEventListener('click', () => tierAktuell && void tierFormularOeffnen(tierAktuell));

  async function zeichnen() {
    const stand = await standLaden();
    const tier = stand.tiere.find((x) => x.id === tierId);
    tierAktuell = tier;
    leeren(s.inhalt);
    if (!tier) {
      s.titelSetzen(t('kuhkarte'));
      s.inhalt.append(leer('🐄', t('tierFehlt'), '', h('a', { class: 'knopf-sekundaer', href: '#/stall' }, t('zurueckStall'))));
      return;
    }
    const heute = heuteDatum();
    const evs = stand.ereignisse.filter((e) => e.tierId === tier.id).sort((a, b) => (a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : b.erstellt - a.erstellt));
    const st = tierStatus(tier, evs, heute);
    s.titelSetzen(tierTitel(tier));
    document.title = `${tierTitel(tier)} · Hofblick`;

    // Kopf
    const chips = [
      rasseCode(tier.rasse) ?? tier.rasse,
      tier.geburt ? alterText(tier.geburt, heute) : undefined,
      tier.laktation ? t('laktationNr', { n: tier.laktation }) : undefined,
      gruppeName(tier.gruppe),
    ].filter((x): x is string => !!x);
    s.inhalt.append(h('div', { class: 'st-kopf' },
      h('div', { class: 'st-foto', 'aria-hidden': 'true' }, '🐄'),
      h('div', { class: 'st-kopf-text' },
        h('div', { class: 'st-kopf-ohr' }, tier.ohrmarke),
        h('div', { class: 'st-pillen' }, chips.map((c) => h('span', { class: 'pille grau' }, c))))));

    if (tier.status === 'abgang' && tier.abgang) {
      s.inhalt.append(h('div', { class: 'hinweis-karte' }, h('span', { class: 'hinweis-emoji' }, '📤'),
        h('div', {}, h('strong', {}, t('abgangZuletzt')), h('p', {}, t('abgangInfo', { datum: datumMitJahr(tier.abgang.datum), grund: abgangGrundName(tier.abgang.grund) })))));
    }

    // Lange Güstzeit: Hinweis (kein Alarm)
    if (tier.status === 'aktiv' && st.langeGuestzeitTage !== undefined) {
      s.inhalt.append(h('div', { class: 'hinweis-karte st-guest', role: 'note' }, h('span', { class: 'hinweis-emoji st-guest-emoji' }, '⏳'),
        h('div', {}, h('strong', {}, t('guestzeitTitel')), h('p', {}, t('guestzeitText', { n: st.langeGuestzeitTage, max: FRISTEN.guestzeitMaxTage })))));
    }

    // Wartefristen gross und rot
    const sperre = (emoji: string, titel: string, bis: Datum) => {
      const n = tageZwischen(heute, bis);
      return h('div', { class: 'st-sperre', role: 'alert' }, h('span', { class: 'st-sperre-emoji' }, emoji),
        h('div', {}, h('strong', {}, titel), h('p', {}, n === 0 ? t('sperreBisHeute') : t('sperreBis', { datum: datumMitJahr(bis), tage: tageText(n) }))));
    };
    if (st.milchGesperrt && st.wartefristMilchBis) s.inhalt.append(sperre('🥛', t('sperreMilch'), st.wartefristMilchBis));
    if (st.fleischGesperrt && st.wartefristFleischBis) s.inhalt.append(sperre('🥩', t('sperreFleisch'), st.wartefristFleischBis));

    // Schnellerfassung
    if (tier.status === 'aktiv') {
      s.inhalt.append(h('div', { class: 'st-schnell' },
        schnellTypen(tier, st).map((typ) => h('button', { class: 'st-kachel klein', type: 'button', onClick: () => void ereignisErfassenOeffnen({ tierIds: [tier.id], typ }) },
          h('span', { class: 'st-kachel-emoji' }, EREIGNIS_EMOJI[typ]), h('span', {}, ereignisName(typ)))),
        h('button', { class: 'st-kachel klein', type: 'button', onClick: () => void ereignisErfassenOeffnen({ tierIds: [tier.id] }) },
          h('span', { class: 'st-kachel-emoji' }, '➕'), h('span', {}, t('mehrErfassen')))));
    }

    // Status und Fristen
    const zeilen: HTMLElement[] = [];
    const f = (label: string, text: string, klasse = '') => zeilen.push(wert(label, text, klasse));
    const mitRel = (d: Datum) => `${datumKurz(d, heute)} · ${relativ(d, heute)}`;
    /** Fälliger Termin: überfällig klar als «überfällig seit n Tagen» (rot), heute fällig gelb – nicht wie ein erledigter Eintrag. */
    const faelligZeile = (label: string, d: Datum) => {
      const ueber = d < heute;
      f(label, ueber ? `${datumKurz(d, heute)} · ${t('fUeberfaelligSeit', { tage: tageText(tageZwischen(d, heute)) })}` : mitRel(d), ueber ? 'rot' : d === heute ? 'warn' : '');
    };
    if (st.letzteAbkalbung) f(t('fTageAbkalbung'), t('fTageAbkalbungWert', { n: st.tageSeitAbkalbung ?? 0, datum: datumKurz(st.letzteAbkalbung, heute) }));
    if (st.letzteBrunst) f(t('fLetzteBrunst'), mitRel(st.letzteBrunst));
    if (st.letzteBesamung) {
      const stier = evs.find((e) => e.typ === 'besamung' && e.datum === st.letzteBesamung)?.besamung?.stier;
      f(t('fLetzteBesamung'), stier ? t('fLetzteBesamungWert', { datum: datumKurz(st.letzteBesamung, heute), stier }) : datumKurz(st.letzteBesamung, heute));
    }
    if (st.fortpflanzung === 'traechtig') f(t('fTraechtig'), t('fTraechtigWert', { n: st.tageTraechtig ?? 0 }));
    if (st.fortpflanzung === 'besamt') f(t('fTraechtig'), t('fTraechtigBesamt'));
    if (st.erwarteteBrunst) f(t('fErwarteteBrunst'), mitRel(st.erwarteteBrunst));
    if (st.fruehestensBesamung) f(t('fBesamungAb'), mitRel(st.fruehestensBesamung));
    if (st.traechtigkeitsuntersuchungFaellig) faelligZeile(t('fTU'), st.traechtigkeitsuntersuchungFaellig);
    if (st.trockenstellenFaellig) faelligZeile(t('fTrockenstellen'), st.trockenstellenFaellig);
    else if (st.trockenGestellt && st.fortpflanzung !== 'keine') f(t('fTrockenstellen'), t('fGalt'));
    if (st.erwarteteAbkalbung) f(t('fAbkalbung'), `${datumKurz(st.erwarteteAbkalbung, heute, true)} · ${relativ(st.erwarteteAbkalbung, heute)}`, tageZwischen(heute, st.erwarteteAbkalbung) <= FRISTEN.abkalbungVorwarnTage ? 'warn' : '');
    if (st.zwischenkalbezeit) f(t('fZwischenkalbezeit'), t('fZwischenkalbezeitWert', { n: st.zwischenkalbezeit, ziel: FRISTEN.zielZwischenkalbezeitTage }));
    if (st.wartefristMilchBis) f(t('fWartefristMilch'), st.milchGesperrt ? datumMitJahr(st.wartefristMilchBis) : t('fWartefristAbgelaufen', { datum: datumKurz(st.wartefristMilchBis, heute) }), st.milchGesperrt ? 'rot' : '');
    if (st.wartefristFleischBis) f(t('fWartefristFleisch'), st.fleischGesperrt ? datumMitJahr(st.wartefristFleischBis) : t('fWartefristAbgelaufen', { datum: datumKurz(st.wartefristFleischBis, heute) }), st.fleischGesperrt ? 'rot' : '');
    s.inhalt.append(h('div', { class: 'gruppe-block' }, h('h3', { class: 'gruppe-titel' }, t('fristenTitel')),
      zeilen.length ? h('div', { class: 'gruppe' }, zeilen) : h('p', { class: 'gruppe-fuss' }, t('fKeine'))));

    // Abschnitte anderer Module
    const behaelter = h('div', { class: 'st-abschnitte' });
    s.inhalt.append(behaelter);
    void abschnitteEinfuegen('tierkarte', behaelter, { tierId: tier.id });

    // Milch
    const messungen = tagesmengen(stand.milch.filter((m) => m.tierId === tier.id));
    const milchKopf = h('div', { class: 'abschnitt-kopf' }, h('h3', { class: 'gruppe-titel' }, t('milchTitel')),
      tier.status === 'aktiv' && tier.gruppe === 'laktierend' ? h('button', { class: 'text-knopf', type: 'button', onClick: () => void milchErfassenOeffnen({ onImport: () => importOeffnen('milch') }) }, t('plusMilch')) : null);
    if (messungen.length) {
      const letzte = messungen[messungen.length - 1];
      const mitZell = [...messungen].reverse().find((m) => m.zellzahl !== undefined);
      const d7 = milchDurchschnitt(messungen, heute, 7);
      const fmt = (n: number) => zahl(n, 1);
      s.inhalt.append(h('div', { class: 'gruppe-block' }, milchKopf, h('div', { class: 'gruppe st-milch' },
        h('div', { class: 'st-grafik-huelle' }, verlaufSvg(messungen.slice(-30).map((m) => ({ datum: m.datum, wert: m.mengeKg })), {
          format: (n) => zahl(n, 0), datumText: (d) => datumKurz(d, heute), beschreibung: t('milchVerlauf'),
        })),
        wert(t('milchLetzte'), `${t('kg', { n: fmt(letzte.mengeKg) })} · ${datumKurz(letzte.datum, heute)}`),
        d7 !== undefined ? wert(t('milchDurchschnitt'), t('kg', { n: fmt(d7) })) : null,
        mitZell ? wert(t('milchZellzahl'), t('milchZellzahlWert', { n: zahl(mitZell.zellzahl!, 0) })) : null)));
    } else if (tier.gruppe === 'laktierend' && tier.status === 'aktiv') {
      s.inhalt.append(h('div', { class: 'gruppe-block' }, milchKopf, h('p', { class: 'gruppe-fuss' }, t('milchLeer'))));
    }

    // Zeitleiste
    const zeitleiste = h('div', { class: 'gruppe st-zeitleiste' }, evs.map((e) => ereignisZeile(e, heute)));
    s.inhalt.append(h('div', { class: 'gruppe-block' }, h('h3', { class: 'gruppe-titel' }, t('zeitleiste')),
      evs.length ? zeitleiste : h('p', { class: 'gruppe-fuss' }, t('zeitleisteLeer'))));

    // Abstammung
    const mutter = tier.mutterOhrmarke ? stand.tiere.find((x) => ohrmarkeNormalisieren(x.ohrmarke).wert === ohrmarkeNormalisieren(tier.mutterOhrmarke!).wert) : undefined;
    const kaelber = stand.tiere.filter((x) => x.mutterOhrmarke && ohrmarkeNormalisieren(x.mutterOhrmarke).wert === ohrmarkeNormalisieren(tier.ohrmarke).wert);
    const verlinkt = (x: Tier) => h('a', { class: 'zeile st-wert', href: `#/tier/${x.id}` }, h('span', { class: 'st-wert-text' }, `${tierTitel(x)} · ${x.ohrmarke}`), icon('weiter', 'zeile-pfeil'));
    const ab: HTMLElement[] = [
      mutter ? verlinkt(mutter) : wert(t('mutter'), tier.mutterOhrmarke ?? t('unbekannt')),
      wert(t('vater'), tier.vater ?? t('unbekannt')),
    ];
    if (tier.herdebuchNr) ab.push(wert(t('herdebuch'), tier.herdebuchNr));
    if (mutter) ab[0].prepend(h('span', { class: 'st-wert-label' }, t('mutter')));
    s.inhalt.append(h('div', { class: 'gruppe-block' }, h('h3', { class: 'gruppe-titel' }, t('abstammung')), h('div', { class: 'gruppe' }, ab)));
    if (kaelber.length) s.inhalt.append(h('div', { class: 'gruppe-block' }, h('h3', { class: 'gruppe-titel' }, t('kaelber')), h('div', { class: 'gruppe' }, kaelber.map(verlinkt))));

    if (tier.notiz) s.inhalt.append(h('div', { class: 'gruppe-block' }, h('h3', { class: 'gruppe-titel' }, t('notiz')), h('div', { class: 'gruppe' }, h('div', { class: 'zeile' }, tier.notiz))));

    // Aktionen
    const knoepfe: HTMLElement[] = [h('button', { class: 'zeile zeile-knopf akzent', type: 'button', onClick: () => void tierFormularOeffnen(tier) }, t('tierBearbeitenTitel'))];
    if (tier.status === 'aktiv') knoepfe.push(h('button', { class: 'zeile zeile-knopf akzent', type: 'button', onClick: () => abgangOeffnen(tier) }, t('abgangErfassen')));
    else knoepfe.push(h('button', { class: 'zeile zeile-knopf akzent', type: 'button', onClick: async () => {
      const a = await abgangAufhebenLogik(tier.id);
      toast(t('abgangAufgehoben'), { text: t('rueckgaengig'), fn: () => void a.rueckgaengig() });
    } }, t('abgangAufheben')));
    knoepfe.push(h('button', { class: 'zeile zeile-knopf gefahr', type: 'button', onClick: () => {
      // Behandlungen der letzten 3 Jahre gehören ins Journal: dann nur «Abgang erfassen», kein Löschen.
      if (!tierLoeschbar(tier.id, stand.ereignisse, heute)) {
        const bl = blattOeffnen({
          titel: t('tierLoeschenGesperrtTitel'), rechts: { text: t('abbrechen'), fett: false },
          inhalt: [
            h('p', { class: 'blatt-info' }, t('tierLoeschenGesperrt')),
            h('div', { class: 'gruppe' }, tier.status === 'aktiv' ? h('button', { class: 'zeile zeile-knopf akzent', type: 'button', onClick: () => { bl.schliessen(); abgangOeffnen(tier); } }, t('abgangErfassen')) : null),
          ],
        });
        return;
      }
      aktionen(tierTitel(tier), [{
        text: t('tierLoeschen'), gefahr: true, fn: async () => {
          const a = new Aenderung();
          await a.loeschen('tiere', tier.id);
          location.hash = '#/stall';
          toast(t('tierGeloeschtName', { name: tierTitel(tier) }), { text: t('rueckgaengig'), fn: () => void a.rueckgaengig() });
        },
      }]);
    } }, t('tierLoeschen')));
    s.inhalt.append(h('div', { class: 'gruppe' }, knoepfe));
  }

  function ereignisZeile(e: Tierereignis, heute: Datum): HTMLElement {
    const detail = ereignisDetail(e, heute);
    return h('button', {
      class: 'zeile zeile-knopf st-ereignis', type: 'button',
      onClick: () => aktionen(`${ereignisName(e.typ)} · ${datumMitJahr(e.datum)}`, [
        { text: t('evBearbeiten'), fn: () => void ereignisBearbeitenOeffnen(e) },
        { text: t('evLoeschen'), gefahr: true, fn: async () => {
          const a = new Aenderung();
          await a.loeschen('tierereignisse', e.id);
          toast(t('evGeloescht'), { text: t('rueckgaengig'), fn: () => void a.rueckgaengig() });
        } },
      ]),
    }, h('span', { class: 'st-ereignis-emoji' }, EREIGNIS_EMOJI[e.typ]),
    h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, ereignisName(e.typ)), detail ? h('span', { class: 'zeile-unter' }, detail) : null),
    h('span', { class: 'st-ereignis-datum' }, datumKurz(e.datum, heute)));
  }

  return {
    el: s.el,
    titel: () => (tierAktuell ? tierTitel(tierAktuell) : t('kuhkarte')),
    anzeigen(arg) {
      tierId = arg;
      for (const f of abmelden) f();
      abmelden = ['tiere', 'tierereignisse', 'milch'].map((n) => beobachten(n as 'tiere', () => void zeichnen()));
      return zeichnen();
    },
    verlassen() {
      for (const f of abmelden) f();
      abmelden = [];
    },
  };
}
