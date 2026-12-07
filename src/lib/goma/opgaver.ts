import "server-only";
import { createHash } from "node:crypto";
import { BUTIK_SLUGS } from "../butikker";
import { database, type Opgave, type RaaTilbud } from "../db";
import { ADAPTER_VERSION, hentSoegeordFraGoma, hentTilbudFraGoma } from "./adapter";
import { medGoma } from "./klient";

// Alt arbejde mod Goma kører som opgaver fra en kø i databasen. En opgave kan kun
// oprettes af serveren selv eller af en med adgang til databasen.

const MAKS_SVAR_TEGN = 300_000;
/** Tilbud, der ikke er set hos Goma i så lang tid, fjernes. */
const LEVETID_MS = 36 * 60 * 60 * 1000;

function afkort(vaerdi: unknown): unknown {
  const tekst = JSON.stringify(vaerdi) ?? "null";
  if (tekst.length <= MAKS_SVAR_TEGN) return vaerdi;
  return { afkortet: true, tegn: tekst.length, start: tekst.slice(0, MAKS_SVAR_TEGN) };
}

async function gemIBidder(tilbud: RaaTilbud[]): Promise<number> {
  let gemt = 0;
  for (let i = 0; i < tilbud.length; i += 500) {
    gemt += await database.gemTilbud(tilbud.slice(i, i + 500));
  }
  return gemt;
}

/** Hent Gomas værktøjsliste og gem den (bruges, hvis Goma ændrer deres værktøjer). */
async function hentVaerktoejer() {
  const vaerktoejer = await medGoma(async (klient) => {
    const { tools } = await klient.listTools();
    return tools.map((t) => ({
      name: t.name,
      description: t.description ?? null,
      inputSchema: t.inputSchema,
      outputSchema: t.outputSchema ?? null,
    }));
  });
  await database.gemTilstand("goma_vaerktoejer", { hentet: new Date().toISOString(), vaerktoejer });
  return { antal: vaerktoejer.length, navne: vaerktoejer.map((v) => v.name) };
}

async function kaldVaerktoej(input: Record<string, unknown>) {
  const navn = typeof input.vaerktoej === "string" ? input.vaerktoej : "";
  if (!navn) throw new Error("Opgaven mangler feltet 'vaerktoej'.");
  const argumenter = (input.argumenter ?? {}) as Record<string, unknown>;
  const svar = await medGoma((klient) => klient.callTool({ name: navn, arguments: argumenter }));
  return afkort(svar);
}

async function synk() {
  const start = Date.now();
  const resultat = await medGoma((klient) => hentTilbudFraGoma(klient));

  // Fejlede det meste, røres databasen ikke – så bliver de gamle tilbud stående.
  if (resultat.tilbud.length === 0 || resultat.fejl > resultat.kald / 4) {
    return {
      ok: false,
      besked: "Goma gav for få svar. De gemte tilbud er ikke ændret.",
      kald: resultat.kald,
      fejl: resultat.fejl,
      adapter: ADAPTER_VERSION,
    };
  }

  const gemt = await gemIBidder(resultat.tilbud);
  const ryddet = await database.rydTilbud([...BUTIK_SLUGS], new Date(start - LEVETID_MS));

  return {
    ok: true,
    gemt,
    ryddet,
    kald: resultat.kald,
    fejl: resultat.fejl,
    sekunder: Math.round((Date.now() - start) / 1000),
    prButik: resultat.prButik,
    adapter: ADAPTER_VERSION,
  };
}

async function udfoer(opgave: Opgave): Promise<unknown> {
  switch (opgave.type) {
    case "vaerktoejer":
      return hentVaerktoejer();
    case "kald":
      return kaldVaerktoej(opgave.input);
    case "synk":
      return synk();
  }
}

/** Kør op til `maks` ventende opgaver. Returnerer hvor mange der blev kørt. */
export async function koerOpgaver(maks = 1): Promise<number> {
  let koert = 0;
  while (koert < maks) {
    const opgave = await database.tagOpgave();
    if (!opgave) break;
    koert += 1;

    try {
      const resultat = await udfoer(opgave);
      await database.afslutOpgave(opgave.id, true, resultat);
      if (opgave.type === "synk") {
        await database.gemTilstand("sidste_synk", { tid: new Date().toISOString(), resultat });
      }
    } catch (fejl) {
      const besked = fejl instanceof Error ? fejl.message : String(fejl);
      await database.afslutOpgave(opgave.id, false, { fejl: besked });
      if (opgave.type === "synk") {
        await database.gemTilstand("sidste_synk", { tid: new Date().toISOString(), resultat: { ok: false, besked } });
      }
    }
  }
  return koert;
}

/** Opret en synk-opgave og kør den med det samme. */
export async function koerSynk(): Promise<void> {
  await database.opretOpgave("synk");
  await koerOpgaver(1);
}

// --- Søgeord -----------------------------------------------------------------

const ORD_VINDUE_SEK = 3 * 60 * 60;
const MAKS_ORD_PR_TIME = 80;
const MAKS_ORD_PR_BESOEGENDE = 30;

/**
 * Sørg for, at tilbud på de gemte søgeord er hentet fra Goma.
 * Hvert ord slås højst op én gang pr. tre timer, og der er et loft pr. time både for
 * hver besøgende og for hele appen – så kan ingen bruge søgefeltet til at overbelaste
 * Goma-kontoen.
 * Fejl her må aldrig vælte en søgning: så svares der bare fra de gemte tilbud.
 */
export async function sikrSoegeord(soegeord: string[], spand: string): Promise<void> {
  try {
    const ord = [...new Set(soegeord.map((o) => o.trim().toLowerCase()).filter((o) => o.length >= 2))];
    if (ord.length === 0) return;

    const nye: string[] = [];
    await Promise.all(
      ord.map(async (o) => {
        const noegle = createHash("sha256").update(o).digest("hex").slice(0, 32);
        // Rate limit-tælleren bruges som huskeseddel: første kald i vinduet er "ikke hentet endnu".
        if (await database.takst(`goma-ord:${noegle}`, ORD_VINDUE_SEK, 1)) nye.push(o);
      }),
    );
    if (nye.length === 0) return;

    const tilladte: string[] = [];
    for (const o of nye) {
      if (!(await database.takst(`goma-ord-ip:${spand}`, 3600, MAKS_ORD_PR_BESOEGENDE))) break;
      if (await database.takst("goma-ord-i-alt", 3600, MAKS_ORD_PR_TIME)) tilladte.push(o);
    }
    if (tilladte.length === 0) return;

    const tilbud = await medGoma((klient) => hentSoegeordFraGoma(klient, tilladte));
    if (tilbud.length > 0) await gemIBidder(tilbud);
  } catch (fejl) {
    console.error("[sikrSoegeord]", fejl instanceof Error ? fejl.message : fejl);
  }
}
