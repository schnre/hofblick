// Modul «karte»: Tab «Hof» (3D-Karte mit CesiumJS), Route «einrichten» (neuen Betrieb einrichten) und der Befehl «karte-zeigen».
import { befehlAnbieten, modulRegistrieren } from '../../app/registry';
import { einrichtenAnsichtBauen } from './einrichten';
import { hofAnsichtBauen, karteZeigen } from './hof';
import { tk } from '../../i18n/kern';

modulRegistrieren({
  name: 'karte',
  tabs: [{ name: 'hof', reihenfolge: 20, titel: () => tk('tabHof'), icon: 'hof', bauen: hofAnsichtBauen, vollbild: true }],
  routen: [{ name: 'einrichten', tab: 'hof', bauen: einrichtenAnsichtBauen, ohneTabbar: true }],
});

befehlAnbieten('karte-zeigen', (args) => karteZeigen(typeof args.feldId === 'string' ? args.feldId : undefined));
