import "server-only";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { BUTIKKER, findButik, type Butik } from "../butikker";
import type { RaaTilbud } from "../db";
import { erGodtTilbud } from "../godt-tilbud";

// Oversætter Gomas værktøj `search_offers` til appens tilbudsformat.
//
// Sådan virker Goma (målt 6/12-2026):
//   * search_offers giver højst 20 tilbud pr. kald og kan ikke bladre.
//   * Uden søgeord: dagens tilbud med størst rabat først, pr. kæde og afdeling.
//   * Med søgeord: de mest relevante tilbud på varen.
// Derfor henter synk de 20 bedste tilbud for hver kæde i hver afdeling, og
// søgeord slås op direkte hos Goma, første gang nogen bruger dem.

export const ADAPTER_VERSION = "1.0 (search_offers)";

/** true = adapteren er klar, så der synkes automatisk. */
export const ADAPTER_KLAR = true;

/** De afdelinger hos Goma, der hentes tilbud fra. */
export const AFDELINGER = [
  "Frugt og grønt",
  "Kød og fisk",
  "Mejeri og køl",
  "Kolonial",
  "Frost",
  "Brød og kager",
  "Drikkevarer",
  "Slik og snacks",
  "Nemt og hurtigt",
  "Baby og familie",
  "Personlig pleje",
  "Husholdning",
  "Dyr",
] as const;

const PR_KALD = 20;
const MAKS_FEJL = 12;

// Goma begyndte at afvise kald efter ca. 200 kald på 9 sekunder (målt 6/12-2026).
// Synk kører derfor ét kald ad gangen med mindst 650 ms imellem (ca. 90 i minuttet),
// og et afvist kald prøves igen én gang efter en pause.
const MS_MELLEM_KALD = 650;
const PAUSE_EFTER_AFVISNING_MS = 20_000;
/** Søgeord er få kald – de må gerne køre to ad gangen. */
const SAMTIDIGE_SOEGEORD = 2;

const vent = (ms: number) => new Promise((klar) => setTimeout(klar, ms));

type GomaTilbud = {
  productId?: string;
  name?: string;
  imageUrl?: string | null;
  brand?: string | null;
  storeName?: string | null;
  amount?: number | null;
  unit?: string | null;
  price?: number | null;
  normalPrice?: number | null;
  pricePerUnit?: number | null;
  url?: string | null;
  validFrom?: string | null;
  validTo?: string | null;
};

const DATO = /^\d{4}-\d{2}-\d{2}$/;
const TAL = new Intl.NumberFormat("da-DK", { maximumFractionDigits: 2 });

function https(url: string | null | undefined): string | null {
  return url && url.startsWith("https://") && url.length <= 1000 ? url : null;
}

/** "TOMATO KETCHUP" → "Tomato ketchup". Navne med blandede bogstaver røres ikke. */
function paenTitel(navn: string): string {
  const t = navn.trim().replace(/\s+/g, " ");
  if (t.length > 3 && t === t.toUpperCase() && /[A-ZÆØÅ]/.test(t)) {
    return t.charAt(0) + t.slice(1).toLowerCase();
  }
  return t;
}

/** Enheden som enhedsprisen er regnet i: gram → kg, milliliter → l. */
function prisEnhed(unit: string | null | undefined): string | null {
  const u = unit?.toLowerCase().trim();
  if (!u) return null;
  if (u === "g" || u === "kg") return "kg";
  if (u === "ml" || u === "cl" || u === "dl" || u === "l") return "l";
  return u.slice(0, 20);
}

function tilRaa(
  t: GomaTilbud,
  forventet: Butik | null,
  kategori: string | null,
  noegleord: string | null,
): RaaTilbud | null {
  const butik = t.storeName ? findButik(t.storeName) : undefined;
  if (!butik || (forventet && butik.slug !== forventet.slug)) return null;
  if (!t.productId || !t.name || typeof t.price !== "number" || t.price < 0) return null;

  const foerPris = typeof t.normalPrice === "number" && t.normalPrice > t.price ? t.normalPrice : null;
  const maengde = typeof t.amount === "number" && t.unit ? `${TAL.format(t.amount)} ${t.unit}` : null;

  return {
    id: `${butik.slug}:${t.productId}`.slice(0, 200),
    butik: butik.slug,
    titel: paenTitel(t.name).slice(0, 300),
    maerke: t.brand?.trim().slice(0, 120) || null,
    kategori,
    pris: t.price,
    foer_pris: foerPris,
    maengde,
    enhedspris: typeof t.pricePerUnit === "number" && t.pricePerUnit >= 0 ? t.pricePerUnit : null,
    enhed: prisEnhed(t.unit),
    gyldig_fra: t.validFrom && DATO.test(t.validFrom) ? t.validFrom : null,
    gyldig_til: t.validTo && DATO.test(t.validTo) ? t.validTo : null,
    billede_url: https(t.imageUrl),
    link_url: https(t.url),
    godt_tilbud: erGodtTilbud(t.price, foerPris),
    noegleord,
  };
}

async function soegTilbud(klient: Client, argumenter: Record<string, unknown>): Promise<GomaTilbud[]> {
  const svar = await klient.callTool({ name: "search_offers", arguments: argumenter });
  if (svar.isError) {
    const besked = (svar.content as { type: string; text?: string }[] | undefined)?.find((c) => c.type === "text")?.text;
    throw new Error(`Goma afviste search_offers: ${(besked ?? "ukendt fejl").slice(0, 200)}`);
  }

  let data = svar.structuredContent as { currentOffers?: GomaTilbud[] } | undefined;
  if (!data) {
    const indhold = svar.content as { type: string; text?: string }[] | undefined;
    const tekst = indhold?.find((c) => c.type === "text")?.text;
    data = tekst ? (JSON.parse(tekst) as { currentOffers?: GomaTilbud[] }) : undefined;
  }
  return Array.isArray(data?.currentOffers) ? data.currentOffers : [];
}

/** Kør `arbejde` for alle `ting`, højst `samtidige` ad gangen. */
async function iPulje<T>(ting: T[], samtidige: number, arbejde: (t: T) => Promise<void>): Promise<void> {
  let naeste = 0;
  await Promise.all(
    Array.from({ length: Math.min(samtidige, ting.length) }, async () => {
      while (naeste < ting.length) await arbejde(ting[naeste++]);
    }),
  );
}

export type AdapterResultat = {
  tilbud: RaaTilbud[];
  /** Antal tilbud pr. kæde – 0 betyder, at Goma ikke kendte kædenavnet eller ikke havde tilbud. */
  prButik: Record<string, number>;
  kald: number;
  fejl: number;
};

/** Fuld synk: de bedste tilbud for hver kæde i hver afdeling. */
export async function hentTilbudFraGoma(klient: Client): Promise<AdapterResultat> {
  const opgaver = BUTIKKER.flatMap((butik) => AFDELINGER.map((afdeling) => ({ butik, afdeling })));
  const fundet = new Map<string, RaaTilbud>();
  let fejl = 0;

  for (const { butik, afdeling } of opgaver) {
    if (fejl >= MAKS_FEJL) break; // Goma har det skidt – stop pænt i stedet for at hamre løs.
    const start = Date.now();
    const argumenter = { storeNames: [butik.navn], category: afdeling, limit: PR_KALD };
    try {
      let liste: GomaTilbud[];
      try {
        liste = await soegTilbud(klient, argumenter);
      } catch {
        await vent(PAUSE_EFTER_AFVISNING_MS);
        liste = await soegTilbud(klient, argumenter);
      }
      for (const t of liste) {
        const raa = tilRaa(t, butik, afdeling, null);
        if (raa) fundet.set(raa.id, raa);
      }
    } catch (e) {
      fejl += 1;
      console.error(`[goma] ${butik.navn} / ${afdeling}:`, e instanceof Error ? e.message : e);
    }
    await vent(Math.max(0, MS_MELLEM_KALD - (Date.now() - start)));
  }

  const prButik: Record<string, number> = Object.fromEntries(BUTIKKER.map((b) => [b.slug, 0]));
  for (const t of fundet.values()) prButik[t.butik] += 1;

  return { tilbud: [...fundet.values()], prButik, kald: opgaver.length, fejl };
}

/** Slå søgeord op hos Goma i alle kæder. Gomas grænse er 10 kæder pr. kald. */
export async function hentSoegeordFraGoma(klient: Client, soegeord: string[]): Promise<RaaTilbud[]> {
  const navne = BUTIKKER.map((b) => b.navn);
  const hold = [navne.slice(0, 10), navne.slice(10)].filter((h) => h.length > 0);
  const opgaver = soegeord.flatMap((ord) => hold.map((storeNames) => ({ ord, storeNames })));
  const fundet = new Map<string, RaaTilbud>();

  await iPulje(opgaver, SAMTIDIGE_SOEGEORD, async ({ ord, storeNames }) => {
    try {
      const liste = await soegTilbud(klient, { query: ord, storeNames, limit: PR_KALD });
      for (const t of liste) {
        const raa = tilRaa(t, null, null, ord.toLowerCase());
        if (!raa) continue;
        // Samme vare kan dukke op på flere søgeord: én række pr. vare, med alle ordene.
        const kendt = fundet.get(raa.id);
        if (kendt && raa.noegleord && !kendt.noegleord?.includes(raa.noegleord)) {
          kendt.noegleord = `${kendt.noegleord ?? ""} ${raa.noegleord}`.trim();
        } else if (!kendt) {
          fundet.set(raa.id, raa);
        }
      }
    } catch (e) {
      console.error(`[goma] søgeord "${ord}":`, e instanceof Error ? e.message : e);
    }
  });

  return [...fundet.values()];
}
