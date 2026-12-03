// Texte des Moduls «heute» (Startseite). Nur Deutsch; FR/IT übersetzt der Übersetzungs-Agent.
import { texte } from '../../i18n';

export const t = texte('heute', {
  de: {
    titel: 'Heute',
    grussMorgen: 'Guten Morgen',
    grussTag: 'Guten Tag',
    grussAbend: 'Guten Abend',
    datumZeile: '{name} · {datum}',

    kachelFelder: 'Felder',
    feldEin: '{n} Feld',
    feldMehr: '{n} Felder',
    flaecheUnter: '{flaeche} bewirtschaftet',
    kachelTiere: 'Tiere',
    tierEin: '{n} Tier',
    tierMehr: '{n} Tiere',
    tiereUnter: 'im Bestand',

    gruppeUeberfaellig: 'Überfällig',
    gruppeHeute: 'Heute',
    gruppeWoche: 'Diese Woche',
    gruppeSpaeter: 'Später',
    gruppeHinweise: 'Hinweise',
    pilleHeute: 'Heute',
    emojiStandard: '📌',

    leerTitel: 'Alles erledigt',
    leerText: 'Hier erscheinen fällige Arbeiten im Stall und auf dem Feld.',
    teilweiseFehler: 'Einige Hinweise konnten nicht geladen werden.',
  },
  fr: {
    titel: 'Aujourd’hui',
    grussMorgen: 'Bonjour',
    grussTag: 'Bonjour',
    grussAbend: 'Bonsoir',
    datumZeile: '{name} · {datum}',

    kachelFelder: 'Parcelles',
    feldEin: '{n} parcelle',
    feldMehr: '{n} parcelles',
    flaecheUnter: '{flaeche} exploités',
    kachelTiere: 'Animaux',
    tierEin: '{n} animal',
    tierMehr: '{n} animaux',
    tiereUnter: 'dans l’effectif',

    gruppeUeberfaellig: 'En retard',
    gruppeHeute: 'Aujourd’hui',
    gruppeWoche: 'Cette semaine',
    gruppeSpaeter: 'Plus tard',
    gruppeHinweise: 'Remarques',
    pilleHeute: 'Aujourd’hui',
    emojiStandard: '📌',

    leerTitel: 'Tout est fait',
    leerText: 'Les travaux à échéance dans l’étable et sur les parcelles apparaîtront ici.',
    teilweiseFehler: 'Certaines remarques n’ont pas pu être chargées.',
  },
  it: {
    titel: 'Oggi',
    grussMorgen: 'Buongiorno',
    grussTag: 'Buongiorno',
    grussAbend: 'Buonasera',
    datumZeile: '{name} · {datum}',

    kachelFelder: 'Particelle',
    feldEin: '{n} particella',
    feldMehr: '{n} particelle',
    flaecheUnter: '{flaeche} coltivati',
    kachelTiere: 'Animali',
    tierEin: '{n} animale',
    tierMehr: '{n} animali',
    tiereUnter: 'nell’effettivo',

    gruppeUeberfaellig: 'Scaduti',
    gruppeHeute: 'Oggi',
    gruppeWoche: 'Questa settimana',
    gruppeSpaeter: 'Più tardi',
    gruppeHinweise: 'Avvisi',
    pilleHeute: 'Oggi',
    emojiStandard: '📌',

    leerTitel: 'Tutto fatto',
    leerText: 'Qui compaiono i lavori in scadenza in stalla e sulle particelle.',
    teilweiseFehler: 'Alcuni avvisi non hanno potuto essere caricati.',
  },
});
