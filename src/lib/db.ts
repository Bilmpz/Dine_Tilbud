import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";
import type { Sortering, Tilbud } from "./typer";

// Serveren taler kun med databasen gennem srv_-funktionerne, og hver af dem kræver
// servernøglen. Der findes ingen tabeller i det udstillede skema.

let klient: SupabaseClient | null = null;

function db(): SupabaseClient {
  klient ??= createClient(env.supabaseUrl(), env.supabaseNoegle(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return klient;
}

async function kald<T>(funktion: string, argumenter: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db().rpc(funktion, { p_noegle: env.serverDbNoegle(), ...argumenter });
  if (error) throw new Error(`Databasefejl i ${funktion}: ${error.message}`);
  return data as T;
}

export type RaaTilbud = {
  id: string;
  butik: string;
  titel: string;
  beskrivelse?: string | null;
  maerke?: string | null;
  kategori?: string | null;
  pris: number;
  foer_pris?: number | null;
  maengde?: string | null;
  enhedspris?: number | null;
  enhed?: string | null;
  gyldig_fra?: string | null;
  gyldig_til?: string | null;
  billede_url?: string | null;
  link_url?: string | null;
  godt_tilbud: boolean;
  /** Søgeord, Goma fandt tilbuddet på. */
  noegleord?: string | null;
  raa?: unknown;
};

export type Oversigt = {
  butikker: Record<string, number>;
  godeButikker: Record<string, number>;
  iAlt: number;
  gode: number;
  opdateret: string | null;
  goma: { forbundet: boolean; siden?: string; besked?: string } | null;
};

export type Opgave = { id: number; type: "synk" | "vaerktoejer" | "kald"; input: Record<string, unknown> };

export const database = {
  soegTilbud: (p: {
    butikker: string[];
    soegeord: string[];
    kunGode: boolean;
    sortering: Sortering;
    graense: number;
    offset: number;
    spand: string | null;
    afdelinger: string[];
  }) =>
    kald<{ tilbud: Tilbud[]; iAlt: number } | { fejl: string }>("srv_soeg_tilbud", {
      p_butikker: p.butikker.length ? p.butikker : null,
      p_soegeord: p.soegeord.length ? p.soegeord : null,
      p_kun_gode: p.kunGode,
      p_sortering: p.sortering,
      p_graense: p.graense,
      p_offset: p.offset,
      p_spand: p.spand,
      p_afdelinger: p.afdelinger.length ? p.afdelinger : null,
    }),

  bedstPrAfdeling: (butikker: string[], spand: string | null) =>
    kald<{ tilbud: Tilbud[] } | { fejl: string }>("srv_bedst_pr_afdeling", {
      p_butikker: butikker.length ? butikker : null,
      p_spand: spand,
    }),

  oversigt: () => kald<Oversigt>("srv_oversigt"),

  gemTilbud: (raekker: RaaTilbud[]) => kald<number>("srv_gem_tilbud", { p_raekker: raekker }),

  rydTilbud: (butikker: string[] | null, foer: Date) =>
    kald<number>("srv_ryd_tilbud", { p_butikker: butikker, p_foer: foer.toISOString() }),

  hentTilstand: <T>(navn: string) => kald<T | null>("srv_hent_tilstand", { p_navn: navn }),

  gemTilstand: (navn: string, vaerdi: unknown) =>
    kald<null>("srv_gem_tilstand", { p_navn: navn, p_vaerdi: vaerdi ?? null }),

  opretOpgave: (type: Opgave["type"], input: Record<string, unknown> = {}, kunHvisIngenAaben = true) =>
    kald<number | null>("srv_opret_opgave", {
      p_type: type,
      p_input: input,
      p_kun_hvis_ingen_aaben: kunHvisIngenAaben,
    }),

  tagOpgave: () => kald<Opgave | null>("srv_tag_opgave"),

  afslutOpgave: (id: number, ok: boolean, resultat: unknown) =>
    kald<null>("srv_afslut_opgave", { p_id: id, p_ok: ok, p_resultat: resultat ?? null }),

  /** true = inden for grænsen. */
  takst: (spand: string, vindueSek: number, maks: number) =>
    kald<boolean>("srv_takst", { p_spand: spand, p_vindue_sek: vindueSek, p_max: maks }),
};
