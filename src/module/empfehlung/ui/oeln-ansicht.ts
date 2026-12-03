// Route «oeln»: ÖLN-Check für das laufende oder nächste Jahr und Fruchtfolgeplanung (Felder und geplante Kulturen).
import { navigieren, type Ansicht } from '../../../app/registry';
import { heute } from '../../../kern/datum';
import { flaecheText, zahl } from '../../../kern/einheiten';
import { beobachten } from '../../../kern/speicher';
import type { Label } from '../../../kern/typen';
import { mehrsprachig } from '../../../i18n';
import { tk } from '../../../i18n/kern';
import { h } from '../../../ui/dom';
import { icon } from '../../../ui/icons';
import { leer, segmente, seite } from '../../../ui/seite';
import { kulturHolen, V2_MIN_KULTUREN, type OelnCheckErgebnis } from '../../agronomie';
import { bedarfAus, datenLaden, type BetriebsDaten } from '../logik/daten';
import { checkFuerJahr, planungsZeilen, zusammenfassen } from '../logik/oeln';
import { istHerbst, laufendesJahr, naechstesJahr } from '../logik/zeit';
import { t, tx } from '../texte';
import { ampelPille, begruendungListe, fussnote, kulturPunkt, nichtVerfuegbar } from './bausteine';
import { planungOeffnen } from './planung';

const LABEL_TEXT: Record<Label, string> = { oeln: 'labelOeln', 'ip-suisse': 'labelIp', 'bio-suisse': 'labelBio' };

function entprellen(fn: () => void, ms = 60): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  };
}

function balkenAnteil(a: OelnCheckErgebnis['kennzahlen']['anteile'][number], v2: boolean): HTMLElement {
  const zahlText = a.abzugAb !== undefined && a.abzugAb !== a.max
    ? t('anteilMaisZeile', { prozent: zahl(Math.round(a.prozent)), max: a.max, abzugAb: a.abzugAb })
    : t('anteilZeile', { prozent: zahl(Math.round(a.prozent)), max: a.max });
  const ueber = v2 && a.ueberschritten;
  return h('div', { class: 'nahr-zeile anteil', 'data-anteil': a.id },
    h('div', { class: 'nahr-kopf' }, h('span', { class: 'nahr-name' }, tx(`anteil_${a.name}`)), h('span', { class: `nahr-status${ueber ? ' ueber' : ''}` }, zahlText)),
    h('div', { class: 'balken-huelle' },
      h('div', { class: `balken${ueber ? ' ueber' : ''}` }, h('i', { style: `width:${Math.min(100, Math.round(a.prozent))}%` })),
      h('span', { class: 'balken-grenze', style: `left:${Math.min(100, a.max)}%`, title: `${a.max} %` })));
}

export function oelnAnsicht(): Ansicht {
  const s = seite(t('oelnTitel'), {
    links: h('button', { class: 'nav-knopf zurueck', onClick: () => { if (history.length > 1) history.back(); else navigieren('felder'); } }, icon('zurueck'), t('zurueckFelder')),
  });
  s.el.classList.add('oeln-seite');
  let daten: BetriebsDaten | undefined;
  let jahr = 0;
  let jahrGesetzt = false;
  let abmelden: (() => void)[] = [];

  function zeichnen() {
    if (!daten) {
      s.inhalt.replaceChildren(leer('🌾', t('ohneAckerTitel'), t('ohneAckerText'), h('button', { class: 'knopf-primaer', onClick: () => navigieren('felder') }, t('zuDenFeldern'))));
      return;
    }
    try {
      inhaltBauen(daten);
    } catch (e) {
      console.error('ÖLN-Ansicht:', e);
      s.inhalt.replaceChildren(nichtVerfuegbar());
    }
  }

  function inhaltBauen(d: BetriebsDaten) {
    const tag = heute();
    const aktuell = laufendesJahr(tag);
    const naechst = naechstesJahr(tag);
    const bedarf = bedarfAus(d.tiere);
    const zeilenNaechst = planungsZeilen(d.felder, d.anbau, naechst);
    if (!zeilenNaechst.length) {
      s.inhalt.replaceChildren(leer('🌾', t('ohneAckerTitel'), t('ohneAckerText'), h('button', { class: 'knopf-primaer', onClick: () => navigieren('felder') }, t('zuDenFeldern'))));
      return;
    }
    const checkNaechst = checkFuerJahr(d, naechst, bedarf);
    const check = jahr === naechst ? checkNaechst : checkFuerJahr(d, jahr, bedarf);
    const z = zusammenfassen(check);
    const kz = check.kennzahlen;
    const v2 = check.variante === 2;

    // Jahr wählen
    const wahl = segmente<number>(
      [{ wert: aktuell, name: t('jahrLaufend', { jahr: aktuell }) }, { wert: naechst, name: t('jahrNaechst', { jahr: naechst }) }],
      jahr, (w) => { jahr = w; jahrGesetzt = true; zeichnen(); }, t('jahrWahl'));

    // Stand
    const stand = h('div', { class: `oeln-stand ${z.ampel}` }, ampelPille(z.ampel), h('span', { class: 'oeln-stand-text' }, z.text));

    // Kennzahlen
    const anteile = kz.anteile.filter((a) => a.prozent > 0);
    const kennzahlen = h('div', { class: 'gruppe-block' },
      h('h3', { class: 'gruppe-titel' }, t('kennzahlen')),
      h('div', { class: 'zusammenfassung oeln-zahlen' },
        h('div', { class: 'zahl-karte' }, h('span', { class: 'zahl-gross' }, flaecheText(kz.offeneAckerflaecheAren)), h('span', { class: 'zahl-klein' }, t('offeneAcker'))),
        h('div', { class: 'zahl-karte' }, h('span', { class: 'zahl-gross' }, String(kz.anzahlKulturen)), h('span', { class: 'zahl-klein' }, v2 ? `${t('anzahlKulturen')} · ${t('anzahlKulturenVon', { min: V2_MIN_KULTUREN })}` : t('anzahlKulturen')))),
      anteile.length
        ? h('div', { class: 'gruppe empf-balken' }, h('div', { class: 'empf-balken-inhalt' }, h('h4', {}, t('anteileTitel')), anteile.map((a) => balkenAnteil(a, v2))))
        : null,
      !v2 && anteile.length ? h('p', { class: 'gruppe-fuss' }, t('anteileV1')) : null);

    // Befunde Betrieb
    const befunde = check.betrieb.length
      ? h('div', { class: 'gruppe-block' }, h('h3', { class: 'gruppe-titel' }, t('befundeTitel')), h('div', { class: 'gruppe empf-pad' }, begruendungListe(check.betrieb)))
      : null;

    // Felder mit Ampel und Begründungen
    const schwere = { rot: 0, gelb: 1, grau: 2, gruen: 3 } as const;
    const feldBloecke = [...check.felder].sort((a, b) => schwere[a.ampel] - schwere[b.ampel] || a.name.localeCompare(b.name, 'de')).map((f) => {
      const wichtig = f.begruendungen.filter((b) => b.wirkung === 'ausschluss' || b.wirkung === 'abzug');
      const rest = f.begruendungen.filter((b) => b.wirkung !== 'ausschluss' && b.wirkung !== 'abzug');
      return h('div', { class: `oeln-feld ${f.ampel}`, 'data-feld': f.feldId },
        h('a', { class: 'oeln-feld-kopf', href: `#/feld/${encodeURIComponent(f.feldId)}` },
          f.kultur ? kulturPunkt(f.kultur) : h('span', { class: 'kultur-punkt', style: '--kultur:#9e9e9e' }),
          h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, f.name), h('span', { class: 'zeile-unter' }, f.kultur ? mehrsprachig(kulturHolen(f.kultur).name) : t('feldOhneAnbau', { jahr }))),
          ampelPille(f.ampel)),
        wichtig.length ? begruendungListe(wichtig) : null,
        rest.length ? h('details', { class: 'empf-weitere klein' }, h('summary', {}, t('detailsZeigen')), begruendungListe(rest)) : null);
    });
    const felder = h('div', { class: 'gruppe-block' }, h('h3', { class: 'gruppe-titel' }, t('felderTitel', { jahr })), h('div', { class: 'gruppe oeln-felder' }, feldBloecke));

    // Planung nächstes Jahr
    const nachFeld = new Map(checkNaechst.felder.map((f) => [f.feldId, f]));
    const offen = zeilenNaechst.filter((r) => !r.anbau).length;
    const planZeilen = zeilenNaechst.map((r) => {
      const ergebnis = nachFeld.get(r.feld.id);
      const k = r.anbau ? kulturHolen(r.anbau.kultur) : undefined;
      return h('button', { class: 'zeile zeile-knopf plan-zeile', 'data-feld': r.feld.id, onClick: () => planungOeffnen(d, r.feld, naechst) },
        k ? kulturPunkt(k.code) : h('span', { class: 'kultur-punkt leer-punkt' }),
        h('span', { class: 'zeile-text' },
          h('span', { class: 'zeile-titel' }, r.feld.name),
          h('span', { class: `zeile-unter${k ? '' : ' offen'}` }, `${k ? mehrsprachig(k.name) : t('planungOffen')} · ${flaecheText(r.feld.flaecheAren)}`)),
        r.anbau && ergebnis ? ampelPille(ergebnis.ampel) : null,
        icon('weiter', 'zeile-pfeil'));
    });
    const planung = h('div', { class: 'gruppe-block' },
      h('h3', { class: 'gruppe-titel' }, t('planungTitel', { jahr: naechst })),
      h('p', { class: 'blatt-info' }, t('planungHilfe')),
      h('div', { class: 'gruppe' }, planZeilen),
      h('p', { class: 'gruppe-fuss' }, offen === 0 ? t('planungFertig', { jahr: naechst }) : offen === 1 ? t('planungNochEins') : t('planungNoch', { n: offen })));

    // Variante und Label
    const label = d.betrieb.label;
    const variante = h('div', { class: 'empf-info-box' },
      h('h4', {}, t('varianteTitel', { v: d.betrieb.oelnVariante })),
      h('p', {}, d.betrieb.oelnVariante === 1 ? t('variante1Hilfe') : t('variante2Hilfe', { min: V2_MIN_KULTUREN })),
      h('p', {}, t('varianteAendern')),
      h('p', {}, tx(LABEL_TEXT[label])),
      label !== 'oeln' ? h('p', { class: 'empf-leise' }, t('labelUnsicher')) : null,
      h('p', {}, t('labelAendern')));

    s.inhalt.replaceChildren(...[
      h('div', { class: 'oeln-wahl' }, wahl),
      stand,
      kennzahlen, befunde, felder, planung,
      variante,
      fussnote(tk('hinweisEmpfehlung')),
    ].filter((x): x is HTMLElement => !!x));
  }

  async function laden() {
    daten = await datenLaden();
    if (daten && !jahrGesetzt) {
      const tag = heute();
      jahr = istHerbst(tag) ? naechstesJahr(tag) : laufendesJahr(tag);
    }
    zeichnen();
  }
  const geaendert = entprellen(() => void laden());

  return {
    el: s.el,
    titel: () => t('oelnTitel'),
    async anzeigen() {
      jahrGesetzt = false;
      if (!abmelden.length) abmelden = (['felder', 'anbau', 'betriebe', 'tiere'] as const).map((n) => beobachten(n, geaendert));
      await laden();
    },
    verlassen() {
      abmelden.forEach((f) => f());
      abmelden = [];
    },
  };
}
