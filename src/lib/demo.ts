import { besparelsePct, erGodtTilbud } from "./godt-tilbud";
import type { Sortering, Tilbud } from "./typer";

// Eksempeldata. Vises KUN, mens der endnu ikke er hentet rigtige tilbud fra Goma,
// og altid med en tydelig "Eksempel"-markering. Varer og priser er opdigtede.

type Froe = [butik: string, titel: string, maengde: string, pris: number, foerPris: number | null, dage: number];

const FROE: Froe[] = [
  ["netto", "Hakket oksekød 8-12 %", "500 g", 29, 39, 3],
  ["netto", "Økologisk letmælk", "1 l", 9.95, 12.95, 5],
  ["netto", "Rugbrød med kerner", "1000 g", 12, null, 5],
  ["rema-1000", "Kaffe, hele bønner", "400 g", 34.95, 59.95, 6],
  ["rema-1000", "Smør", "200 g", 14, 19.95, 6],
  ["rema-1000", "Bananer", "pr. stk.", 2, 2.75, 2],
  ["365discount", "Kyllingebrystfilet", "900 g", 49, 79, 4],
  ["365discount", "Pasta, penne", "1 kg", 8, 10, 4],
  ["lidl", "Skyr naturel", "1 kg", 15, 19, 3],
  ["lidl", "Vaskemiddel, color", "1,5 l", 39, 69, 7],
  ["lidl", "Rød peber", "pr. stk.", 5, null, 3],
  ["foetex", "Laksefilet", "400 g", 59, 74.95, 5],
  ["foetex", "Skiveskåret ost 45+", "300 g", 25, 34.95, 5],
  ["bilka", "Toiletpapir, 3-lags", "16 ruller", 35, 59.95, 9],
  ["bilka", "Sodavand", "6 x 1,5 l", 45, 59, 9],
  ["kvickly", "Svinemørbrad", "ca. 500 g", 30, 55, 2],
  ["kvickly", "Æg, fritgående", "10 stk.", 22, 29.95, 6],
  ["superbrugsen", "Havregryn, finvalsede", "1 kg", 10, 12.95, 4],
  ["superbrugsen", "Appelsinjuice", "1 l", 12, 14.95, 4],
  ["brugsen", "Frosne ærter", "650 g", 12, 15.95, 5],
  ["meny", "Entrecote", "ca. 400 g", 89, 119, 3],
  ["meny", "Frisk pasta", "250 g", 18, 24.95, 3],
  ["spar", "Leverpostej", "450 g", 12, 14.95, 6],
  ["min-koebmand", "Chokoladekiks", "300 g", 15, 18, 8],
  ["loevbjerg", "Gulerødder", "2 kg", 10, 12, 4],
  ["abc-lavpris", "Opvasketabs", "60 stk.", 49, 89, 10],
  ["nemlig", "Bleer, str. 4", "50 stk.", 69, 85, 7],
  ["wolt-market", "Is, vanilje", "900 ml", 25, 39.95, 2],
];

function dato(dageFrem: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dageFrem);
  return d.toISOString().slice(0, 10);
}

export function demoTilbud(): Tilbud[] {
  return FROE.map(([butik, titel, maengde, pris, foerPris, dage], i) => ({
    id: `demo-${i}`,
    butik,
    titel,
    beskrivelse: null,
    maerke: null,
    kategori: null,
    pris,
    foerPris,
    besparelsePct: besparelsePct(pris, foerPris),
    maengde,
    enhedspris: null,
    enhed: null,
    gyldigFra: null,
    gyldigTil: dato(dage),
    billedeUrl: null,
    linkUrl: null,
    godtTilbud: erGodtTilbud(pris, foerPris),
  }));
}

/** Det tilbud med størst rabat i hver butik. */
export function demoBedstPrButik(butikker: string[]): Tilbud[] {
  const set = new Set<string>();
  return filtrerDemo({ butikker, soegeord: [], kunGode: false, sortering: "rabat" }).filter(
    (t) => t.besparelsePct != null && !set.has(t.butik) && set.add(t.butik),
  );
}

/** Samme filtrering som databasen laver – bare i hukommelsen. */
export function filtrerDemo(p: {
  butikker: string[];
  soegeord: string[];
  kunGode: boolean;
  sortering: Sortering;
}): Tilbud[] {
  const ord = p.soegeord.map((o) => o.toLowerCase());
  const fundet = demoTilbud().filter(
    (t) =>
      (p.butikker.length === 0 || p.butikker.includes(t.butik)) &&
      (!p.kunGode || t.godtTilbud) &&
      (ord.length === 0 || ord.some((o) => t.titel.toLowerCase().includes(o))),
  );

  const stor = Number.MAX_SAFE_INTEGER;
  return fundet.sort((a, b) => {
    // Eksemplerne er få, så "blandet" og "rabat" sorteres ens: størst rabat først.
    if (p.sortering === "pris") return a.pris - b.pris;
    if (p.sortering === "udloeber") return (a.gyldigTil ?? "9").localeCompare(b.gyldigTil ?? "9");
    return (b.besparelsePct ?? -stor) - (a.besparelsePct ?? -stor);
  });
}
