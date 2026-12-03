// Modul «empfehlung»: zeigt Fruchtfolge- und Düngevorschläge, den ÖLN-Check und die Planung des nächsten Jahres.
//  * Abschnitt 'feldakte'  – «Was als Nächstes?» (Acker) und «Düngung» (Ansicht in der Feldakte)
//  * Abschnitt 'betrieb'   – ÖLN-Check-Karte oben auf der Felder-Seite
//  * Route #/oeln          – ÖLN-Check und Fruchtfolgeplanung
//  * «Heute»-Quelle        – fällige Arbeiten aus dem Kulturkalender, im Herbst offene Planung
import { abschnittRegistrieren, modulRegistrieren } from '../../app/registry';
import './empfehlung.css';
import { heuteEintraege } from './heute-quelle';
import { feldakteAbschnitt } from './ui/feldakte';
import { oelnAnsicht } from './ui/oeln-ansicht';
import { betriebAbschnitt } from './ui/oeln-karte';

abschnittRegistrieren('feldakte', feldakteAbschnitt);
abschnittRegistrieren('betrieb', betriebAbschnitt);

modulRegistrieren({
  name: 'empfehlung',
  routen: [{ name: 'oeln', tab: 'felder', bauen: oelnAnsicht }],
  heute: heuteEintraege,
});
