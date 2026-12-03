// Datum und Artikel in den Sprachen, ohne kern/datum.ts zu ändern (Wunsch an den Architekten: dort einbauen).
import { datumAnzeigen } from '../../kern/datum';
import type { Datum } from '../../kern/typen';

/** Wie datumAnzeigen, im Französischen aber mit «1er» (Intl liefert «1 juillet»). */
export function datumText(d: Datum, sprache: string, opt?: Intl.DateTimeFormatOptions): string {
  const s = opt ? datumAnzeigen(d, sprache, opt) : datumAnzeigen(d, sprache);
  return sprache === 'fr' ? s.replace(/(^|\s)1(?= \p{L})/u, '$11er') : s;
}

/** Italienisch: Artikel vor 8 und 11 mit Elision («il 8» → «l’8», «fino al 11» → «fino all’11»). Andere Sprachen unverändert. */
export function italienischeArtikel(text: string, sprache: string): string {
  if (sprache !== 'it') return text;
  return text.replace(/\b(il|al|dal|Il|Al|Dal) (8|11)(?!\d)/g, (_, art: string, n: string) => {
    const gross = art[0] === art[0].toUpperCase();
    const form = { il: 'l’', al: 'all’', dal: 'dall’' }[art.toLowerCase() as 'il' | 'al' | 'dal'];
    return `${gross ? form[0].toUpperCase() + form.slice(1) : form}${n}`;
  });
}

/** Französisch: «de Bella» / «d’Alma» (Elision vor Vokal). Für andere Sprachen genügt «de» nicht – dort nicht verwenden. */
export function deName(name: string): string {
  return /^[AEIOUYÀÂÄÉÈÊËÎÏÔÖÙÛÜŒÆ]/i.test(name.trim()) ? `d’${name}` : `de ${name}`;
}
