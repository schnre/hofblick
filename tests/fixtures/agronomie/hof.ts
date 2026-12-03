// Testbetrieb: Ackerbau-Milchviehbetrieb im Thurgau (Talzone). Felder in Aren.
import type { Anbau, Betrieb, Feld } from '../../../src/kern/typen';

const basis = { betriebId: 'b1', erstellt: 0, geaendert: 0 };

export function feld(id: string, flaecheAren: number, extra: Partial<Feld> = {}): Feld {
  return { ...basis, id, name: id, flaecheAren, herkunft: 'blw', typ: 'acker', aktiv: true, ...extra };
}

export function anbau(feldId: string, jahr: number, kultur: string, extra: Partial<Anbau> = {}): Anbau {
  return { ...basis, id: `${feldId}-${jahr}-${kultur}`, feldId, jahr, kultur, art: 'haupt', ...extra };
}

export const BETRIEB_OELN_V1: Pick<Betrieb, 'label' | 'oelnVariante' | 'hoehenzone'> = { label: 'oeln', oelnVariante: 1, hoehenzone: 'tal' };
export const BETRIEB_OELN_V2: Pick<Betrieb, 'label' | 'oelnVariante' | 'hoehenzone'> = { label: 'oeln', oelnVariante: 2, hoehenzone: 'tal' };
export const BETRIEB_IPS: Pick<Betrieb, 'label' | 'oelnVariante' | 'hoehenzone'> = { label: 'ip-suisse', oelnVariante: 1, hoehenzone: 'tal' };
export const BETRIEB_BIO: Pick<Betrieb, 'label' | 'oelnVariante' | 'hoehenzone'> = { label: 'bio-suisse', oelnVariante: 1, hoehenzone: 'tal' };
