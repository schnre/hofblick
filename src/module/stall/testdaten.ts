// Testdaten für Sichtkontrollen (nur in der Entwicklung über window.__hofblickStallTestdaten()).
// Legt bei Bedarf einen Betrieb an, aktiviert ihn und erzeugt ~25 Tiere mit Ereignissen und Milchwerten.
import { aktiverBetriebId, einstellungenAendern } from '../../kern/betrieb';
import { heute as heuteDatum, plusTage } from '../../kern/datum';
import { sammlung } from '../../kern/speicher';
import type { Geschlecht, Milchmessung, Neu, Tier, TierGruppe, Tierereignis } from '../../kern/typen';
import { behandlungMitFristen } from './tierereignis';

const PRAEFIX = 'CH 120.9';

function zufall(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export async function stallTestdatenAnlegen(): Promise<{ tiere: number; ereignisse: number; milch: number }> {
  if (!aktiverBetriebId()) {
    const vorhanden = (await sammlung('betriebe').alle())[0];
    const b = vorhanden ?? (await sammlung('betriebe').speichern({
      name: 'Testhof Reutershaus', adresse: 'Reutershaus 2', plz: '8506', ort: 'Lanzenneunforn', gemeinde: 'Herdern', kanton: 'TG', label: 'ip-suisse', oelnVariante: 2, hoehenzone: 'huegel',
    }));
    einstellungenAendern({ aktiverBetriebId: b.id });
  }
  const tiereS = sammlung('tiere');
  const evS = sammlung('tierereignisse');
  const milchS = sammlung('milch');
  // frühere Testtiere entfernen
  const alt = await tiereS.filtern((x) => x.ohrmarke.startsWith(PRAEFIX));
  const altIds = new Set(alt.map((x) => x.id));
  for (const x of alt) await tiereS.loeschen(x.id);
  for (const e of await evS.filtern((e) => altIds.has(e.tierId))) await evS.loeschen(e.id);
  for (const m of await milchS.filtern((m) => altIds.has(m.tierId))) await milchS.loeschen(m.id);

  const H = heuteDatum();
  const vor = (n: number) => plusTage(H, -n);
  const rnd = zufall(42);
  let nr = 0;
  const ohr = () => `${PRAEFIX}${String(++nr).padStart(3, '0')}.${String(1000 + nr * 37).slice(-4)}.${nr % 10}`;

  interface Plan { name?: string; rasse: string; gruppe: TierGruppe; geschlecht?: Geschlecht; alterTage: number; laktation?: number; ev: (Omit<Tierereignis, 'id' | 'betriebId' | 'erstellt' | 'geaendert' | 'tierId'>)[]; milch?: number; mutter?: number; vater?: string }
  const ereignis = (typ: Tierereignis['typ'], tage: number, teil: Partial<Tierereignis> = {}) => ({ typ, datum: vor(tage), ...teil });
  const bes = (tage: number, stier = 'Jago') => ereignis('besamung', tage, { besamung: { stier, besamer: 'Hans Keller', art: 'ki' } });
  const tu = (tage: number, ergebnis: 'positiv' | 'negativ' = 'positiv') => ereignis('traechtigkeit', tage, { traechtigkeit: { ergebnis, methode: 'ultraschall' } });
  const abk = (tage: number) => ereignis('abkalbung', tage, { abkalbung: { verlauf: 'leicht' } });
  const beh = (tage: number, diagnose: string, medikament: string, milchTage: number, fleischTage: number) =>
    ereignis('behandlung', tage, { behandlung: behandlungMitFristen({ diagnose, medikament, menge: '10 ml', anwendung: 'injektion', tierarzt: 'Dr. Meier' }, vor(tage), milchTage, fleischTage) });
  const jahre = (n: number) => Math.round(n * 365);

  const plan: Plan[] = [
    { name: 'Bella', rasse: 'BS', gruppe: 'laktierend', alterTage: jahre(6), laktation: 3, milch: 26, ev: [abk(330), bes(145), tu(100), ereignis('klauenpflege', 60)] },
    { name: 'Lotte', rasse: 'HO', gruppe: 'laktierend', alterTage: jahre(5), laktation: 2, milch: 31, ev: [abk(90), bes(18)] },
    { name: 'Fina', rasse: 'BS', gruppe: 'laktierend', alterTage: jahre(4), laktation: 1, milch: 24, ev: [abk(30)] },
    { name: 'Rosa', rasse: 'OB', gruppe: 'laktierend', alterTage: jahre(7), laktation: 4, milch: 22, ev: [abk(120), beh(2, 'Mastitis', 'Mastijet', 5, 10)] },
    { name: 'Alma', rasse: 'SI', gruppe: 'laktierend', alterTage: jahre(5), laktation: 2, milch: 25, ev: [abk(100), beh(4, 'Lahmheit', 'Metacam', 4, 6)] },
    { name: 'Berta', rasse: 'BS', gruppe: 'galt', alterTage: jahre(8), laktation: 5, ev: [abk(380), bes(284), tu(240), ereignis('trockenstellen', 40)] },
    { name: 'Mia', rasse: 'HO', gruppe: 'laktierend', alterTage: jahre(4), laktation: 2, milch: 33, ev: [abk(110), bes(60), ereignis('brunst', 20)] },
    { name: 'Nelly', rasse: 'BS', gruppe: 'laktierend', alterTage: jahre(5), laktation: 3, milch: 27, ev: [abk(95), bes(36)] },
    { name: 'Greta', rasse: 'BS', gruppe: 'laktierend', alterTage: jahre(6), laktation: 3, milch: 21, ev: [abk(300), bes(240), tu(200)] },
    { name: 'Heidi', rasse: 'OB', gruppe: 'laktierend', alterTage: jahre(9), laktation: 6, milch: 20, ev: [abk(200), bes(120), tu(80)] },
    { name: 'Vreni', rasse: 'SI', gruppe: 'laktierend', alterTage: jahre(4), laktation: 2, milch: 28, ev: [abk(60)] },
    { name: 'Zora', rasse: 'HO', gruppe: 'laktierend', alterTage: jahre(3), laktation: 1, milch: 29, ev: [abk(150), bes(80, 'Ray'), tu(45)] },
    { name: 'Sina', rasse: 'BS', gruppe: 'laktierend', alterTage: jahre(5), laktation: 3, milch: 25, ev: [abk(250), bes(190), tu(150), ereignis('weidegang', 20)] },
    { name: 'Olga', rasse: 'HO', gruppe: 'galt', alterTage: jahre(6), laktation: 4, ev: [abk(400), bes(300), tu(260), ereignis('trockenstellen', 25)] },
    { name: 'Pia', rasse: 'BS', gruppe: 'laktierend', alterTage: jahre(4), laktation: 2, milch: 23, ev: [abk(180), bes(100), ereignis('brunst', 80), bes(79), tu(40, 'positiv')] },
    { name: 'Ricki', rasse: 'SI', gruppe: 'laktierend', alterTage: jahre(7), laktation: 4, milch: 24, ev: [abk(15)] },
    { name: 'Luna', rasse: 'BS', gruppe: 'rind', alterTage: 520, ev: [ereignis('brunst', 5)] },
    { name: 'Emma', rasse: 'HO', gruppe: 'rind', alterTage: 480, ev: [ereignis('klauenpflege', 30)] },
    { name: 'Hanna', rasse: 'BS', gruppe: 'rind', alterTage: 560, ev: [bes(40), tu(5)] },
    { name: 'Ida', rasse: 'OB', gruppe: 'rind', alterTage: 400, ev: [] },
    { name: 'Kiara', rasse: 'BS', gruppe: 'kalb', alterTage: 20, mutter: 2, ev: [ereignis('gewicht', 5, { gewichtKg: 52 })] },
    { rasse: 'HO', gruppe: 'kalb', alterTage: 75, ev: [] },
    { name: 'Paul', rasse: 'SI', gruppe: 'kalb', geschlecht: 'm', alterTage: 120, ev: [] },
    { name: 'Max', rasse: 'BS', gruppe: 'stier', geschlecht: 'm', alterTage: jahre(2), ev: [] },
    { name: 'Frieda', rasse: 'BS', gruppe: 'laktierend', alterTage: jahre(8), laktation: 5, ev: [abk(500)] },
  ];

  const tiereNeu: Neu<Tier>[] = [];
  plan.forEach((p, i) => {
    const t: Neu<Tier> = {
      ohrmarke: ohr(), name: p.name, geschlecht: p.geschlecht ?? 'w', rasse: p.rasse, geburt: vor(p.alterTage), gruppe: p.gruppe, status: 'aktiv',
      laktation: p.laktation, vater: p.vater ?? ['Jago', 'Ray', 'Rubin', 'Elton'][i % 4], zugang: { datum: vor(p.alterTage), grund: 'geburt' },
    };
    const roh = t as Record<string, unknown>;
    for (const k of Object.keys(roh)) if (roh[k] === undefined) delete roh[k];
    tiereNeu.push(t);
  });
  // Abgang
  tiereNeu.push({ ohrmarke: ohr(), name: 'Mohra', geschlecht: 'w', rasse: 'BS', geburt: vor(jahre(9)), gruppe: 'laktierend', status: 'abgang', abgang: { datum: vor(40), grund: 'schlachtung', an: 'Metzgerei Bühler' }, laktation: 6 });
  const tiere = await tiereS.speichernViele(tiereNeu);
  // Mutter-Beziehung Kalb Kiara → Fina
  const fina = tiere.find((x) => x.name === 'Fina');
  const kiara = tiere.find((x) => x.name === 'Kiara');
  if (fina && kiara) await tiereS.aendern(kiara.id, { mutterOhrmarke: fina.ohrmarke });

  const evNeu: Neu<Tierereignis>[] = [];
  const milchNeu: Neu<Milchmessung>[] = [];
  plan.forEach((p, i) => {
    const tier = tiere[i];
    for (const e of p.ev) evNeu.push({ ...e, tierId: tier.id });
    if (p.milch) {
      let basis = p.milch;
      for (let d = 29; d >= 0; d--) {
        basis += (rnd() - 0.5) * 1.6;
        const m: Neu<Milchmessung> = { tierId: tier.id, datum: vor(d), mengeKg: Math.round(Math.max(8, basis + (rnd() - 0.5) * 3) * 10) / 10, quelle: 'melkstand' };
        if (d % 10 === 0) {
          m.fettProzent = Math.round((3.8 + rnd() * 0.8) * 10) / 10;
          m.eiweissProzent = Math.round((3.2 + rnd() * 0.5) * 10) / 10;
          m.zellzahl = Math.round(50 + rnd() * 200);
        }
        milchNeu.push(m);
      }
    }
  });
  await evS.speichernViele(evNeu);
  await milchS.speichernViele(milchNeu);
  return { tiere: tiere.length, ereignisse: evNeu.length, milch: milchNeu.length };
}
