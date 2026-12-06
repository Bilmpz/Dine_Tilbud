import "server-only";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import type { RaaTilbud } from "../db";

// Oversætter Gomas svar til appens tilbudsformat.
//
// Gomas værktøjer (navne og felter) er ikke offentligt dokumenteret – de kan først ses,
// når appen er logget ind hos Goma. Værktøjslisten gemmes automatisk ved første login
// (tilstand "goma_vaerktoejer"), og denne adapter skrives færdig ud fra den.
//
// Indtil da returnerer adapteren `null`, og synk-jobbet melder "adapter mangler".

export type AdapterResultat = {
  /** De kæder, der blev hentet komplet – gamle tilbud i dem ryddes efter synk. */
  butikker: string[];
  tilbud: RaaTilbud[];
};

export const ADAPTER_VERSION = "0 (afventer Gomas værktøjsliste)";

/** Sættes til true, når adapteren er skrevet – først da synkes der automatisk. */
export const ADAPTER_KLAR = false;

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function hentTilbudFraGoma(klient: Client): Promise<AdapterResultat | null> {
  return null;
}
