// App-Hülle: Tab-Leiste, Router, Plus-Knopf, Darstellung. Inhalte kommen aus den Modulen.
import './ui/styles.css';
import { registry, routeLesen, type Ansicht } from './app/registry';
import { aktiverBetriebId, einstellungen, einstellungenBeobachten } from './kern/betrieb';
import { sprache } from './i18n';
import { tk } from './i18n/kern';
import './module';
import { aktionen } from './ui/blatt';
import { h } from './ui/dom';
import { icon } from './ui/icons';

function darstellungAnwenden() {
  const e = einstellungen();
  const root = document.documentElement;
  if (e.thema === 'auto') delete root.dataset.theme;
  else root.dataset.theme = e.thema === 'hell' ? 'light' : 'dark';
  root.dataset.kontrast = e.kontrast;
  root.lang = `${sprache()}-CH`;
}
darstellungAnwenden();
einstellungenBeobachten(darstellungAnwenden);

const TABS = registry.tabs();
const STARTROUTE = TABS[0]?.name ?? 'heute';

const app = document.getElementById('app')!;
const buehne = h('main', { class: 'buehne', id: 'inhalt' });
const tabKnoepfe = TABS.map((t) =>
  h('a', { class: 'tab', href: `#/${t.name}`, 'data-tab': t.name },
    h('span', { class: 'tab-icon' }, icon(t.icon)), h('span', { class: 'tab-text' }, t.titel())));
const tabbar = h('nav', { class: 'tabbar', 'aria-label': tk('hauptnavigation') },
  h('div', { class: 'tabbar-marke' }, h('span', { class: 'marke-logo' }, '🚜'), h('span', {}, tk('app'))),
  tabKnoepfe);
const plusKnopf = h('button', { class: 'plus-knopf', 'aria-label': tk('wasGemacht'), onClick: plusOeffnen }, icon('plus'));
app.replaceChildren(h('a', { class: 'skip', href: '#inhalt' }, tk('zumInhalt')), buehne, tabbar, plusKnopf);

function plusOeffnen() {
  const { name, arg } = routeLesen();
  const liste = registry.plusAktionen();
  if (!liste.length) return;
  aktionen(tk('wasGemacht'), liste.map((a) => ({ text: `${a.emoji}  ${a.titel()}`, fn: () => a.ausfuehren({ route: name, arg }) })));
}

const ansichten = new Map<string, Ansicht>();
let aktiv: { key: string; ansicht: Ansicht } | undefined;
const scrollPos = new Map<string, number>();

function holen(key: string, bauen: () => Ansicht): Ansicht {
  let a = ansichten.get(key);
  if (!a) ansichten.set(key, (a = bauen()));
  return a;
}

function navigieren() {
  const { name, arg, params } = routeLesen();
  // Ohne Betrieb zuerst einrichten (sofern ein Modul die Route «einrichten» anbietet).
  if (!aktiverBetriebId() && name !== 'einrichten' && registry.routen().some((r) => r.name === 'einrichten')) {
    location.replace('#/einrichten');
    return;
  }
  const tab = TABS.find((t) => t.name === name);
  const route = tab ? undefined : registry.routen().find((r) => r.name === name);
  if (!tab && !route) {
    location.replace(`#/${STARTROUTE}`);
    return;
  }
  const ansicht = holen(name, tab ? tab.bauen : route!.bauen);

  if (aktiv && aktiv.key !== name) {
    scrollPos.set(aktiv.key, window.scrollY);
    aktiv.ansicht.verlassen?.();
    aktiv.ansicht.el.remove();
  }
  const neu = aktiv?.ansicht !== ansicht;
  if (neu) {
    buehne.append(ansicht.el);
    ansicht.el.classList.remove('eintritt', 'eintritt-push');
    void ansicht.el.offsetWidth;
    ansicht.el.classList.add(tab ? 'eintritt' : 'eintritt-push');
  }
  aktiv = { key: name, ansicht };
  void ansicht.anzeigen(arg, params);
  if (neu) window.scrollTo(0, tab ? (scrollPos.get(name) ?? 0) : 0);
  document.title = `${ansicht.titel()} · ${tk('app')}`;

  const aktiverTab = tab ? tab.name : route!.tab;
  for (const k of tabKnoepfe) {
    const an = k.dataset.tab === aktiverTab;
    k.classList.toggle('aktiv', an);
    if (an) k.setAttribute('aria-current', 'page');
    else k.removeAttribute('aria-current');
  }
  document.body.dataset.route = name;
  document.body.classList.toggle('ohne-tabbar', !!route?.ohneTabbar || name === 'einrichten');
  document.body.classList.toggle('ohne-plus', !!route?.ohneTabbar || name === 'einrichten' || !aktiverBetriebId());
  document.body.classList.toggle('vollbild-route', !!tab?.vollbild);
}

for (const k of tabKnoepfe) {
  k.addEventListener('click', () => {
    if (location.hash === k.getAttribute('href')) window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

window.addEventListener('hashchange', navigieren);
navigieren();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
