// Modul «einstellungen»: Tab «Mehr» – Betrieb, Label, Betriebswahl, Sprache, Darstellung, Daten, Quellen.
import { modulRegistrieren, type Ansicht } from '../../app/registry';
import { aktiverBetriebId, einstellungen, einstellungenAendern } from '../../kern/betrieb';
import { heute } from '../../kern/datum';
import { zahl } from '../../kern/einheiten';
import { beobachten, sammlung, sicherungEinspielen, sicherungErstellen, type Sicherung } from '../../kern/speicher';
import type { Betrieb, Hoehenzone, Label } from '../../kern/typen';
import { SPRACHEN, sprache } from '../../i18n';
import { tk } from '../../i18n/kern';
import { blattOeffnen } from '../../ui/blatt';
import { h } from '../../ui/dom';
import { icon } from '../../ui/icons';
import { gruppe, schalter, segmente, seite } from '../../ui/seite';
import { toast } from '../../ui/toast';
import pkg from '../../../package.json';
import { t } from './texte';
import './einstellungen.css';

type Feldname = 'name' | 'adresse' | 'plz' | 'ort' | 'gemeinde' | 'kanton' | 'burNr' | 'tvdNr';
const ZONEN: Hoehenzone[] = ['tal', 'huegel', 'berg1', 'berg2', 'berg3', 'berg4'];

// ---------------------------------------------------------------- Ansicht

function bauen(): Ansicht {
  const s = seite(t('titel'));
  let abmelden: (() => void) | undefined;
  let lauf = 0;

  // Mehrere schnell aufeinanderfolgende Aufrufe: nur das letzte Ergebnis wird angezeigt.
  const zeichnen = async () => {
    const mein = ++lauf;
    const alle = await sammlung('betriebe').alle();
    if (mein !== lauf) return;
    s.inhalt.replaceChildren(...abschnitte(alle, aktiverBetriebId()));
  };

  return {
    el: s.el,
    titel: () => t('titel'),
    anzeigen() {
      void zeichnen();
      abmelden ??= beobachten('betriebe', () => void zeichnen());
    },
    verlassen() {
      abmelden?.();
      abmelden = undefined;
    },
  };
}

function abschnitte(alle: Betrieb[], aktivId: string | undefined): HTMLElement[] {
  const betrieb = alle.find((b) => b.id === aktivId);
  const teile = [
    betrieb ? betriebGruppe(betrieb) : null,
    betrieb ? labelGruppe(betrieb) : null,
    wechselGruppe(alle, aktivId),
    sprachGruppe(),
    darstellungGruppe(),
    datenGruppe(),
    quellenGruppe(),
  ];
  return teile.filter((x): x is HTMLElement => x !== null);
}

// ---------------------------------------------------------------- Betrieb

function betriebGruppe(b: Betrieb): HTMLElement {
  const ortszeile = [b.plz, b.ort].filter(Boolean).join(' ');
  return gruppe(t('abschnittBetrieb'), [
    h('button', { class: 'zeile zeile-knopf', onClick: () => void betriebBlatt(b.id) },
      h('span', { class: 'zeile-text' },
        h('span', { class: 'zeile-titel' }, b.name),
        h('span', { class: 'zeile-unter' }, [b.adresse, ortszeile].filter(Boolean).join(', '))),
      icon('weiter', 'zeile-pfeil')),
  ]);
}

async function betriebBlatt(id: string) {
  const b = await sammlung('betriebe').holen(id);
  if (!b) return;

  const eingaben = {} as Record<Feldname, HTMLInputElement>;
  const reihe = (schl: Feldname, titel: string, wert: string | undefined, opt: Record<string, string | number | boolean> = {}) => {
    const input = h('input', { id: `betrieb-${schl}`, value: wert ?? '', autocomplete: 'off', ...opt }) as HTMLInputElement;
    eingaben[schl] = input;
    return h('div', { class: 'feld-zeile' }, h('label', { for: input.id }, titel), input);
  };
  const wert = (schl: Feldname) => eingaben[schl].value.trim();
  const fehler = h('p', { class: 'form-fehler', role: 'alert', hidden: true });

  blattOeffnen({
    titel: t('blattTitel'),
    gross: true,
    links: { text: tk('abbrechen') },
    rechts: {
      text: tk('speichern'),
      fn: () => {
        if (!wert('name')) {
          // Sichtbar im Formular (ein Toast allein ist schnell weg): Meldung oben, Feld in die Mitte, Fokus.
          fehler.textContent = t('nameFehlt');
          fehler.hidden = false;
          eingaben.name.scrollIntoView({ block: 'center', behavior: 'smooth' });
          eingaben.name.focus({ preventScroll: true });
          return false;
        }
        void sammlung('betriebe')
          .aendern(id, {
            name: wert('name'),
            adresse: wert('adresse'),
            plz: wert('plz'),
            ort: wert('ort'),
            gemeinde: wert('gemeinde'),
            kanton: wert('kanton').toUpperCase(),
            burNr: wert('burNr') || undefined,
            tvdNr: wert('tvdNr') || undefined,
          })
          .then(() => toast(tk('gespeichert')));
        return undefined;
      },
    },
    inhalt: [
      fehler,
      gruppe(null, [
        reihe('name', t('feldName'), b.name, { autofocus: true }),
        reihe('adresse', t('feldAdresse'), b.adresse),
        reihe('plz', t('feldPlz'), b.plz, { inputmode: 'numeric', maxlength: 4 }),
        reihe('ort', t('feldOrt'), b.ort),
        reihe('gemeinde', t('feldGemeinde'), b.gemeinde),
        reihe('kanton', t('feldKanton'), b.kanton, { maxlength: 2 }),
        reihe('burNr', t('feldBur'), b.burNr, { inputmode: 'numeric' }),
        reihe('tvdNr', t('feldTvd'), b.tvdNr),
      ]),
    ],
  });
}

// ---------------------------------------------------------------- Label

function labelGruppe(b: Betrieb): HTMLElement {
  const aendern = (teil: Partial<Betrieb>) => void sammlung('betriebe').aendern(b.id, teil);
  const zonenNamen: Record<Hoehenzone, string> = {
    tal: t('zoneTal'),
    huegel: t('zoneHuegel'),
    berg1: t('zoneBerg1'),
    berg2: t('zoneBerg2'),
    berg3: t('zoneBerg3'),
    berg4: t('zoneBerg4'),
  };

  const labelWahl = segmente<Label>(
    [
      { wert: 'oeln', name: t('labelOeln') },
      { wert: 'ip-suisse', name: t('labelIp') },
      { wert: 'bio-suisse', name: t('labelBio') },
    ],
    b.label,
    (w) => aendern({ label: w }),
    t('label'),
  );

  return gruppe(t('abschnittLabel'), [
    h('div', { class: 'zeile einst-voll' }, labelWahl),
    auswahlFeld(t('fruchtfolge'), 'oelnvariante',
      [{ wert: '1', name: t('fruchtfolge1') }, { wert: '2', name: t('fruchtfolge2') }],
      String(b.oelnVariante),
      (w) => aendern({ oelnVariante: Number(w) as 1 | 2 })),
    auswahlFeld(t('hoehenzone'), 'hoehenzone',
      ZONEN.map((z) => ({ wert: z, name: zonenNamen[z] })),
      b.hoehenzone,
      (w) => aendern({ hoehenzone: w as Hoehenzone })),
  ], t('labelFuss'));
}

function auswahlFeld(titel: string, id: string, optionen: { wert: string; name: string }[], aktuell: string, onWahl: (w: string) => void): HTMLElement {
  const auswahl = h('select', { id, onChange: () => onWahl(auswahl.value) },
    optionen.map((o) => h('option', { value: o.wert, selected: o.wert === aktuell }, o.name))) as HTMLSelectElement;
  return h('label', { class: 'feld-zeile', for: id }, h('span', {}, titel), auswahl);
}

// ---------------------------------------------------------------- Betrieb wechseln

function wechselGruppe(alle: Betrieb[], aktivId: string | undefined): HTMLElement {
  const zeilen: HTMLElement[] = alle.map((b) =>
    h('button', {
      class: 'zeile zeile-knopf',
      onClick: () => {
        einstellungenAendern({ aktiverBetriebId: b.id });
        location.reload();
      },
    },
      h('span', { class: 'zeile-text' },
        h('span', { class: 'zeile-titel' }, b.name),
        h('span', { class: 'zeile-unter' }, b.ort)),
      b.id === aktivId ? icon('haken', 'zeile-icon') : null));

  zeilen.push(h('button', { class: 'zeile zeile-knopf akzent', onClick: neuerBetrieb },
    icon('plus', 'zeile-icon'),
    h('span', { class: 'zeile-titel' }, t('neuerBetrieb'))));

  return gruppe(t('abschnittWechseln'), zeilen);
}

function neuerBetrieb() {
  einstellungenAendern({ aktiverBetriebId: undefined });
  location.hash = '#/einrichten';
  location.reload();
}

// ---------------------------------------------------------------- Sprache

function sprachGruppe(): HTMLElement {
  const aktuell = sprache();
  return gruppe(t('abschnittSprache'), SPRACHEN.map(({ code, name }) =>
    h('button', {
      class: 'zeile zeile-knopf',
      onClick: () => {
        einstellungenAendern({ sprache: code });
        location.reload();
      },
    },
      h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, name)),
      code === aktuell ? icon('haken', 'zeile-icon') : null)));
}

// ---------------------------------------------------------------- Darstellung

function darstellungGruppe(): HTMLElement {
  const e = einstellungen();
  const thema = segmente<'auto' | 'hell' | 'dunkel'>(
    [
      { wert: 'auto', name: t('themaAuto') },
      { wert: 'hell', name: t('themaHell') },
      { wert: 'dunkel', name: t('themaDunkel') },
    ],
    e.thema,
    (w) => einstellungenAendern({ thema: w }),
    t('abschnittDarstellung'),
  );
  const kontrast = schalter(e.kontrast === 'hoch',
    (an) => einstellungenAendern({ kontrast: an ? 'hoch' : 'normal' }),
    t('sonnenlicht'));

  return gruppe(t('abschnittDarstellung'), [
    h('div', { class: 'zeile einst-voll' }, thema),
    h('label', { class: 'zeile' },
      h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, t('sonnenlicht'))),
      kontrast),
  ], t('sonnenlichtFuss'));
}

// ---------------------------------------------------------------- Daten

function datenGruppe(): HTMLElement {
  const datei = h('input', {
    type: 'file',
    accept: 'application/json,.json',
    class: 'versteckt',
    onChange: () => {
      const f = datei.files?.[0];
      datei.value = '';
      if (f) void einspielen(f);
    },
  }) as HTMLInputElement;

  return gruppe(t('abschnittDaten'), [
    h('button', { class: 'zeile zeile-knopf', onClick: () => void exportieren() },
      h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, t('sicherungExportieren'))),
      icon('teilen', 'zeile-icon')),
    h('button', { class: 'zeile zeile-knopf', onClick: () => datei.click() },
      h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel' }, t('sicherungEinspielen'))),
      icon('import', 'zeile-icon')),
    datei,
  ], t('datenFuss'));
}

async function exportieren() {
  const s = await sicherungErstellen();
  const url = URL.createObjectURL(new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' }));
  const link = h('a', { href: url, download: `hofblick-sicherung-${heute()}.json` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function einspielen(f: File) {
  try {
    const s = JSON.parse(await f.text()) as Sicherung;
    const anzahl = await sicherungEinspielen(s);
    toast(t('eingespielt', { n: zahl(anzahl) }));
  } catch {
    toast(t('einspielenFehler'));
  }
}

// ---------------------------------------------------------------- Quellen und Hinweise

function quellenGruppe(): HTMLElement {
  const zeile = (text: string) =>
    h('div', { class: 'zeile' }, h('span', { class: 'zeile-text' }, h('span', { class: 'zeile-titel einst-quelle' }, text)));
  return gruppe(t('abschnittQuellen'), [
    zeile(t('quelleBlw')),
    zeile(t('quelleSwisstopo')),
    zeile(tk('hinweisEmpfehlung')),
    zeile(t('version', { v: pkg.version })),
  ]);
}

// ---------------------------------------------------------------- Registrierung

modulRegistrieren({
  name: 'einstellungen',
  tabs: [{ name: 'mehr', reihenfolge: 90, titel: () => tk('tabMehr'), icon: 'ellipse', bauen }],
});
