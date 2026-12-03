// Feldakte: Kopf mit Skizze, Fruchtfolge-Zeitleiste, Massnahmen, Bodenproben.
import { abschnitteEinfuegen, befehl, navigieren, routeLesen, type Ansicht } from '../../../app/registry';
import { heute, jahrVon } from '../../../kern/datum';
import { flaecheText } from '../../../kern/einheiten';
import { beobachten, sammlung } from '../../../kern/speicher';
import type { Anbau, Bodenprobe, Feld, Massnahme } from '../../../kern/typen';
import { mehrsprachig, sprache } from '../../../i18n';
import { tk } from '../../../i18n/kern';
import { aktionen } from '../../../ui/blatt';
import { h } from '../../../ui/dom';
import { icon } from '../../../ui/icons';
import { gruppe, leer, seite } from '../../../ui/seite';
import { toast } from '../../../ui/toast';
import { kulturFarbe, kulturHolen } from '../../agronomie';
import { anbauImJahr, zeitleisteJahre } from '../logik/anbau';
import { istGruenlandFeld, nutzungsText, textfarbeFuer, umrissPfade } from '../logik/feld';
import { bodenprobeStatus } from '../logik/heute';
import { MASSNAHME_EMOJI, massnahmeKurztext, nachJahrGruppieren, zahlKurz } from '../logik/massnahme';
import { datumText } from '../datumtext';
import { t } from '../texte';
import { entprellen } from './bausteine';
import { fehlendeVorjahre, jahrOeffnen, vorjahreNachtragen } from './anbau-ui';
import { erfassenOeffnen } from './erfassen';
import { bodenprobeBearbeiten, feldBearbeiten } from './feld-formular';

const MAX_EINTRAEGE = 10;

function skizze(feld: Feld): HTMLElement | null {
  const pfade = umrissPfade(feld.geometrie, 64, 64, 5);
  if (!pfade.length) return null;
  const el = h('div', { class: 'umriss', role: 'img', 'aria-label': t('umrissLabel', { name: feld.name }) });
  el.innerHTML = `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><path d="${pfade.join('')}" fill-rule="evenodd" stroke-linejoin="round"/></svg>`;
  return el;
}

function zeitleiste(feld: Feld, anbau: Anbau[]): HTMLElement {
  const jetzt = jahrVon(heute());
  const kacheln = zeitleisteJahre(jetzt).map((jahr) => {
    const eintraege = anbauImJahr(anbau, jahr);
    const haupt = eintraege[0];
    const farbe = haupt ? kulturFarbe(haupt.kultur) : undefined;
    const k = h('button', {
      class: `zk-kachel${haupt ? '' : ' leer'}${jahr === jetzt ? ' aktuell' : ''}${jahr > jetzt ? ' zukunft' : ''}`,
      'data-jahr': jahr,
      style: farbe ? `background:${farbe};color:${textfarbeFuer(farbe)}` : undefined,
      'aria-label': `${jahr}: ${haupt ? mehrsprachig(kulturHolen(haupt.kultur).name) : t('keineKultur')}`,
      onClick: () => jahrOeffnen(feld, jahr, anbau),
    },
    h('span', { class: 'zk-jahr' }, String(jahr)),
    h('span', { class: 'zk-kultur' }, haupt ? mehrsprachig(kulturHolen(haupt.kultur).name) : '＋'),
    eintraege.length > 1 ? h('span', { class: 'zk-mehr' }, `+${eintraege.length - 1}`) : null);
    return k;
  });
  const leiste = h('div', { class: 'zeitleiste' }, kacheln);
  requestAnimationFrame(() => {
    const a = leiste.querySelector('.aktuell') as HTMLElement | null;
    if (a) leiste.scrollLeft = Math.max(0, a.offsetLeft - leiste.clientWidth + a.offsetWidth * 2.2);
  });
  return leiste;
}

function massnahmeZeile(m: Massnahme): HTMLElement {
  const unter = [datumText(m.datum, sprache()), m.typ !== 'notiz' ? m.notiz?.split('\n')[0] : undefined].filter(Boolean).join(' · ');
  return h('div', { class: 'zeile massnahme-zeile' },
    h('button', { class: 'massnahme-haupt', onClick: () => void erfassenOeffnen({ bearbeiten: m }) },
      h('span', { class: 'massnahme-emoji', 'aria-hidden': 'true' }, MASSNAHME_EMOJI[m.typ]),
      h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, massnahmeKurztext(m)), h('span', { class: 'zeile-unter' }, unter))),
    h('button', {
      class: 'zeile-aktion', 'aria-label': t('menue'),
      onClick: () => aktionen(massnahmeKurztext(m), [
        { text: tk('bearbeiten'), fn: () => void erfassenOeffnen({ bearbeiten: m }) },
        {
          text: tk('loeschen'), gefahr: true,
          fn: () => {
            void sammlung('massnahmen').loeschen(m.id);
            toast(tk('geloescht'), { text: tk('rueckgaengig'), fn: () => void sammlung('massnahmen').wiederherstellen(m.id) });
          },
        },
      ]),
    }, icon('ellipse')));
}

function probeZeile(p: Bodenprobe, feld: Feld): HTMLElement {
  const werte = [
    p.ph !== undefined ? `pH ${zahlKurz(p.ph)}` : undefined,
    p.humusProzent !== undefined ? `${t('humus')} ${zahlKurz(p.humusProzent)} %` : undefined,
    p.klasseP ? `P ${p.klasseP}` : undefined,
    p.klasseK ? `K ${p.klasseK}` : undefined,
    p.klasseMg ? `Mg ${p.klasseMg}` : undefined,
  ].filter(Boolean).join(' · ');
  return h('button', { class: 'zeile zeile-knopf', onClick: () => bodenprobeBearbeiten(feld, p) },
    h('span', { class: 'massnahme-emoji', 'aria-hidden': 'true' }, MASSNAHME_EMOJI.bodenprobe),
    h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, datumText(p.datum, sprache())), h('span', { class: 'zeile-unter' }, [p.labor, werte].filter(Boolean).join(' · ') || t('keineWerte'))),
    icon('weiter', 'zeile-pfeil'));
}

export function feldakteAnsicht(): Ansicht {
  let feldId = '';
  let alleZeigen = false;
  let abmelden: (() => void) | undefined;
  let titel = t('feld');
  const s = seite('', {
    links: h('button', { class: 'nav-knopf zurueck', onClick: () => { if (history.length > 1) history.back(); else navigieren('felder'); } }, icon('zurueck'), tk('tabFelder')),
    rechts: [h('button', { class: 'nav-icon', 'aria-label': t('menue'), onClick: () => menue() }, icon('ellipse'))],
  });
  s.el.classList.add('feldakte', 'mit-plus');
  let aktuell: Feld | undefined;

  async function neuZeichnen() {
    const id = feldId;
    let daten;
    try {
      daten = await Promise.all([
        sammlung('felder').holen(id),
        sammlung('anbau').filtern((a) => a.feldId === id),
        sammlung('massnahmen').filtern((m) => m.feldId === id),
        sammlung('bodenproben').filtern((p) => p.feldId === id),
      ]);
    } catch {
      daten = [undefined, [], [], []] as const; // noch kein Betrieb
    }
    const [feld, anbau, massnahmen, proben] = daten;
    if (id !== feldId) return;
    aktuell = feld;
    if (!feld) {
      titel = t('feld');
      s.titelSetzen(titel);
      s.inhalt.replaceChildren(leer('🌾', t('feldNichtGefunden'), t('feldNichtGefundenText'), h('button', { class: 'knopf-primaer', onClick: () => navigieren('felder') }, t('zurFeldliste'))));
      return;
    }
    titel = feld.name;
    s.titelSetzen(titel);
    document.title = `${titel} · ${tk('app')}`;

    // Kopf
    const sk = skizze(feld);
    const info = [flaecheText(feld.flaecheAren), t(`feldtyp_${feld.typ}`), feld.bodenart && feld.bodenart !== 'unbekannt' ? t(`bodenart_${feld.bodenart}`) : undefined].filter(Boolean).join(' · ');
    // Grünland: Nutzungsart, Intensität und Nutzungen pro Jahr (Grundlage der Düngungsempfehlung).
    const nutzung = istGruenlandFeld(feld.typ, anbauImJahr(anbau, jahrVon(heute()))) ? nutzungsText(feld) : '';
    const kopf = h('div', { class: 'feld-kopf' },
      sk,
      h('div', { class: 'feld-kopf-text' },
        h('div', { class: 'feld-kopf-info' }, info),
        nutzung ? h('div', { class: 'feld-kopf-nutzung' }, nutzung) : null,
        feld.aktiv ? null : h('span', { class: 'pille grau' }, t('inaktiv')),
        feld.notiz ? h('p', { class: 'feld-notiz' }, feld.notiz) : null));
    const knoepfe = h('div', { class: 'knopf-reihe' },
      h('button', { class: 'knopf-primaer', onClick: () => void erfassenOeffnen({ feldIds: [feld.id] }) }, `🚜  ${t('arbeitErfassen')}`),
      h('button', { class: 'knopf-sekundaer', onClick: () => aufKarte(feld) }, icon('standort'), t('aufKarte')));

    // Fruchtfolge
    const fehlende = fehlendeVorjahre(anbau);
    const fruchtfolge = h('div', { class: 'gruppe-block' },
      h('h3', { class: 'gruppe-titel' }, t('fruchtfolge')),
      zeitleiste(feld, anbau),
      h('p', { class: 'gruppe-fuss' }, t('fruchtfolgeHilfe')),
      fehlende.length ? h('button', { class: 'knopf-sekundaer vorjahre', onClick: () => void vorjahreNachtragen(feld) }, t('vorjahreNachtragen')) : null);

    const abschnittBox = h('div', { class: 'abschnitte' });
    void abschnitteEinfuegen('feldakte', abschnittBox, { feldId: feld.id });

    // Massnahmen
    const gruppen = nachJahrGruppieren(massnahmen);
    let gezeigt = 0;
    const massnahmenBloecke: HTMLElement[] = [];
    for (const g of gruppen) {
      const rest = alleZeigen ? Infinity : MAX_EINTRAEGE - gezeigt;
      if (rest <= 0) break;
      const teil = g.eintraege.slice(0, rest);
      gezeigt += teil.length;
      massnahmenBloecke.push(gruppe(String(g.jahr), teil.map((m) => massnahmeZeile(m))));
    }
    const masst = h('div', { class: 'massnahmen' },
      h('div', { class: 'abschnitt-kopf' }, h('h3', { class: 'gruppe-titel' }, t('massnahmen')), h('button', { class: 'text-knopf', onClick: () => void erfassenOeffnen({ feldIds: [feld.id] }) }, `＋ ${t('erfassen')}`)),
      massnahmenBloecke.length ? massnahmenBloecke : gruppe(null, [h('div', { class: 'zeile leer-zeile' }, t('keineMassnahmen'))]),
      massnahmen.length > gezeigt ? h('button', { class: 'knopf-sekundaer', onClick: () => { alleZeigen = true; void neuZeichnen(); } }, t('alleAnzeigen', { n: massnahmen.length })) : null);

    // Bodenproben
    const stand = bodenprobeStatus(proben, heute());
    const probenListe = [...proben].sort((a, b) => b.datum.localeCompare(a.datum));
    const pille = stand.status === 'fehlt' ? h('span', { class: 'pille gelb' }, t('probeFehlt'))
      : stand.status === 'abgelaufen' ? h('span', { class: 'pille rot' }, t('probeAbgelaufen'))
        : stand.status === 'bald' ? h('span', { class: 'pille gelb' }, t('probeBald')) : null;
    const probenBlock = h('div', { class: 'gruppe-block' },
      h('div', { class: 'abschnitt-kopf proben-kopf' }, h('h3', { class: 'gruppe-titel' }, t('bodenproben')), pille),
      h('div', { class: 'gruppe' }, [
        ...probenListe.map((p) => probeZeile(p, feld)),
        h('button', { class: 'zeile zeile-knopf akzent', onClick: () => bodenprobeBearbeiten(feld) }, `＋  ${t('bodenprobeErfassen')}`),
      ]),
      h('p', { class: 'gruppe-fuss' }, t('bodenprobeHilfe')));

    s.inhalt.replaceChildren(kopf, knoepfe, fruchtfolge, abschnittBox, masst, probenBlock);
  }

  function aufKarte(feld: Feld) {
    befehl('karte-zeigen', { feldId: feld.id });
    setTimeout(() => { if (routeLesen().name !== 'hof') navigieren('hof'); }, 60);
  }

  function menue() {
    const feld = aktuell;
    if (!feld) return;
    aktionen(feld.name, [
      { text: t('feldBearbeiten'), fn: () => void feldBearbeiten(feld) },
      { text: t('bodenprobeErfassen'), fn: () => bodenprobeBearbeiten(feld) },
      { text: t('vorjahreNachtragen'), fn: () => void vorjahreNachtragen(feld) },
      { text: t('feldLoeschen'), gefahr: true, fn: () => aktionen(t('feldLoeschenFrage', { name: feld.name }), [{ text: t('feldLoeschenBestaetigt'), gefahr: true, fn: () => void feldLoeschen(feld) }]) },
    ]);
  }

  async function feldLoeschen(feld: Feld) {
    const [anbau, massnahmen, proben] = await Promise.all([
      sammlung('anbau').filtern((a) => a.feldId === feld.id),
      sammlung('massnahmen').filtern((m) => m.feldId === feld.id),
      sammlung('bodenproben').filtern((p) => p.feldId === feld.id),
    ]);
    await Promise.all([
      ...anbau.map((a) => sammlung('anbau').loeschen(a.id)),
      ...massnahmen.map((m) => sammlung('massnahmen').loeschen(m.id)),
      ...proben.map((p) => sammlung('bodenproben').loeschen(p.id)),
    ]);
    await sammlung('felder').loeschen(feld.id);
    navigieren('felder');
    toast(t('feldGeloescht', { name: feld.name }), {
      text: tk('rueckgaengig'),
      fn: () => {
        void sammlung('felder').wiederherstellen(feld.id);
        for (const a of anbau) void sammlung('anbau').wiederherstellen(a.id);
        for (const m of massnahmen) void sammlung('massnahmen').wiederherstellen(m.id);
        for (const p of proben) void sammlung('bodenproben').wiederherstellen(p.id);
      },
    });
  }

  const geaendert = entprellen(() => { if (feldId) void neuZeichnen(); });

  return {
    el: s.el,
    titel: () => titel,
    anzeigen(arg) {
      if (arg !== feldId) alleZeigen = false;
      feldId = arg;
      if (!abmelden) {
        const weg = (['felder', 'anbau', 'massnahmen', 'bodenproben'] as const).map((n) => beobachten(n, geaendert));
        abmelden = () => weg.forEach((f) => f());
      }
      return neuZeichnen();
    },
    verlassen() {
      abmelden?.();
      abmelden = undefined;
    },
  };
}

