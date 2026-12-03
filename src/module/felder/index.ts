// Modul «felder»: Feldliste, Feldakte (Fruchtfolge, Massnahmen, Bodenproben) und «Arbeit erfassen».
import { befehlAnbieten, modulRegistrieren } from '../../app/registry';
import type { MassnahmeTyp } from '../../kern/typen';
import { heuteEintraege } from './heute-quelle';
import { t } from './texte';
import { erfassenOeffnen } from './ui/erfassen';
import { feldakteAnsicht } from './ui/feldakte';
import { felderListeAnsicht } from './ui/liste';
import './felder.css';

modulRegistrieren({
  name: 'felder',
  tabs: [{ name: 'felder', reihenfolge: 30, titel: () => t('titel'), icon: 'feld', bauen: felderListeAnsicht }],
  routen: [{ name: 'feld', tab: 'felder', bauen: feldakteAnsicht }],
  plusAktionen: [{
    id: 'feldarbeit',
    reihenfolge: 10,
    emoji: '🚜',
    titel: () => t('feldarbeitErfassen'),
    ausfuehren: ({ route, arg }) => void erfassenOeffnen(route === 'feld' && arg ? { feldIds: [arg] } : {}),
  }],
  heute: heuteEintraege,
});

// Andere Module (Karte, Empfehlungen) können die Erfassung so öffnen.
befehlAnbieten('massnahme-erfassen', (args) => {
  const feldIds = Array.isArray(args.feldIds) ? (args.feldIds as string[]) : undefined;
  return erfassenOeffnen({ feldIds, typ: args.typ as MassnahmeTyp | undefined });
});

if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__hofblickTestdaten = async () => {
    const { testdatenAnlegen } = await import('./testdaten');
    return testdatenAnlegen();
  };
}

