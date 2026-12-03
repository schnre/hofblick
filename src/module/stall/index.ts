// Modul «stall»: Herde, Kuhkarte, Ereignisse, Milch, Behandlungsjournal, CSV-Importe.
import { befehlAnbieten, modulRegistrieren } from '../../app/registry';
import type { TierereignisTyp } from '../../kern/typen';
import { tk } from '../../i18n/kern';
import './stall.css';
import { ereignisErfassenOeffnen } from './erfassen';
import { heuteQuelle } from './heute';
import { herdeAnsicht } from './herde';
import { importOeffnen } from './importieren';
import { kuhkarteAnsicht } from './kuhkarte';
import { milchErfassenOeffnen } from './milch';
import { t } from './texte';

befehlAnbieten('tierereignis-erfassen', (args) => {
  const tierIds = Array.isArray(args.tierIds) ? (args.tierIds as string[]) : undefined;
  return ereignisErfassenOeffnen({ tierIds, typ: args.typ as TierereignisTyp | undefined });
});

modulRegistrieren({
  name: 'stall',
  tabs: [{ name: 'stall', reihenfolge: 40, titel: () => tk('tabStall'), icon: 'kuh', bauen: herdeAnsicht }],
  routen: [{ name: 'tier', tab: 'stall', bauen: kuhkarteAnsicht }],
  plusAktionen: [
    {
      id: 'tierereignis', reihenfolge: 20, emoji: '🐄', titel: () => t('plusEreignis'),
      ausfuehren: ({ route, arg }) => void ereignisErfassenOeffnen({ tierIds: route === 'tier' && arg ? [arg] : undefined }),
    },
    {
      id: 'milch', reihenfolge: 30, emoji: '🥛', titel: () => t('plusMilch'),
      ausfuehren: () => void milchErfassenOeffnen({ onImport: () => importOeffnen('milch') }),
    },
  ],
  heute: heuteQuelle,
});

// Nur in der Entwicklung: Testdaten für Sichtkontrollen (window.__hofblickStallTestdaten()).
if (import.meta.env.DEV) {
  (window as unknown as Record<string, unknown>).__hofblickStallTestdaten = async () => (await import('./testdaten')).stallTestdatenAnlegen();
}
