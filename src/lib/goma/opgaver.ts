import "server-only";
import { database, type Opgave } from "../db";
import { ADAPTER_VERSION, hentTilbudFraGoma } from "./adapter";
import { medGoma } from "./klient";

// Alt arbejde mod Goma kører som opgaver fra en kø i databasen. En opgave kan kun
// oprettes af serveren selv eller af en med adgang til databasen.

const MAKS_SVAR_TEGN = 300_000;

function afkort(vaerdi: unknown): unknown {
  const tekst = JSON.stringify(vaerdi) ?? "null";
  if (tekst.length <= MAKS_SVAR_TEGN) return vaerdi;
  return { afkortet: true, tegn: tekst.length, start: tekst.slice(0, MAKS_SVAR_TEGN) };
}

/** Hent Gomas værktøjsliste og gem den, så adapteren kan skrives ud fra den. */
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
  const start = new Date();
  const resultat = await medGoma((klient) => hentTilbudFraGoma(klient));

  if (!resultat) {
    return { ok: false, besked: "Adapteren til Gomas svar mangler endnu.", adapter: ADAPTER_VERSION };
  }

  let gemt = 0;
  for (let i = 0; i < resultat.tilbud.length; i += 500) {
    gemt += await database.gemTilbud(resultat.tilbud.slice(i, i + 500));
  }
  const ryddet = await database.rydTilbud(resultat.butikker.length ? resultat.butikker : null, start);

  return { ok: true, gemt, ryddet, butikker: resultat.butikker.length, adapter: ADAPTER_VERSION };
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
