import "server-only";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { auth, type OAuthClientProvider, type OAuthDiscoveryState } from "@modelcontextprotocol/sdk/client/auth.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type {
  OAuthClientInformationMixed,
  OAuthClientMetadata,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import { database } from "../db";
import { env } from "../env";
import { dekrypter, ens, krypter, tilfaeldig, type Krypteret } from "../krypto";

// Goma har ingen API-nøgle. Deres MCP-server bruger OAuth, så appen logger ind én gang
// med ejerens Goma-konto (fra opsætningssiden) og gemmer forbindelsen krypteret.

const LAGER = "goma_oauth";
const STATUS = "goma_status";

type Lager = {
  klient?: OAuthClientInformationMixed;
  tokens?: OAuthTokens;
  verifier?: string;
  state?: string;
  opdagelse?: OAuthDiscoveryState;
};

export class GomaKraeverLogin extends Error {
  constructor() {
    super("Goma-forbindelsen er udløbet. Forbind Goma igen fra opsætningssiden.");
    this.name = "GomaKraeverLogin";
  }
}

function returAdresse(): string {
  return `${env.appUrl()}/api/goma/callback`;
}

class GomaLager implements OAuthClientProvider {
  private lager: Lager | null = null;
  autorisationsUrl: URL | null = null;

  /** interaktiv = der sidder et menneske klar til at logge ind i browseren. */
  constructor(private readonly interaktiv: boolean) {}

  get redirectUrl(): string {
    return returAdresse();
  }

  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: "Dine Tilbud",
      redirect_uris: [returAdresse()],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
  }

  async hent(): Promise<Lager> {
    if (!this.lager) {
      const gemt = await database.hentTilstand<Krypteret>(LAGER);
      this.lager = gemt ? dekrypter<Lager>(gemt) : {};
    }
    return this.lager;
  }

  async gem(aendring: Partial<Lager>): Promise<void> {
    const lager = await this.hent();
    Object.assign(lager, aendring);
    await database.gemTilstand(LAGER, krypter(lager));
  }

  async state(): Promise<string> {
    const state = tilfaeldig();
    await this.gem({ state });
    return state;
  }

  async clientInformation() {
    return (await this.hent()).klient;
  }

  async saveClientInformation(klient: OAuthClientInformationMixed) {
    await this.gem({ klient });
  }

  async tokens() {
    return (await this.hent()).tokens;
  }

  async saveTokens(tokens: OAuthTokens) {
    await this.gem({ tokens, verifier: undefined, state: undefined });
  }

  async redirectToAuthorization(url: URL) {
    if (!this.interaktiv) throw new GomaKraeverLogin();
    this.autorisationsUrl = url;
  }

  async saveCodeVerifier(verifier: string) {
    await this.gem({ verifier });
  }

  async codeVerifier(): Promise<string> {
    const { verifier } = await this.hent();
    if (!verifier) throw new Error("Login-forsøget er udløbet. Start forfra fra opsætningssiden.");
    return verifier;
  }

  async saveDiscoveryState(opdagelse: OAuthDiscoveryState) {
    await this.gem({ opdagelse });
  }

  async discoveryState() {
    return (await this.hent()).opdagelse;
  }

  async invalidateCredentials(omfang: "all" | "client" | "tokens" | "verifier" | "discovery") {
    const ryd: Partial<Lager> = {};
    if (omfang === "all" || omfang === "client") ryd.klient = undefined;
    if (omfang === "all" || omfang === "tokens") ryd.tokens = undefined;
    if (omfang === "all" || omfang === "verifier") ryd.verifier = undefined;
    if (omfang === "all" || omfang === "discovery") ryd.opdagelse = undefined;
    await this.gem(ryd);
  }
}

async function saetStatus(forbundet: boolean, besked?: string) {
  await database.gemTilstand(STATUS, {
    forbundet,
    siden: new Date().toISOString(),
    ...(besked ? { besked } : {}),
  });
}

/** Trin 1: start login hos Goma. Returnerer adressen, browseren skal sendes til. */
export async function startGomaLogin(): Promise<URL> {
  const lager = new GomaLager(true);
  // Et nyt login starter altid forfra, så en gammel forbindelse ikke genbruges ved en fejl.
  await lager.gem({ tokens: undefined, verifier: undefined, state: undefined });

  const resultat = await auth(lager, { serverUrl: env.gomaMcpUrl() });
  if (resultat === "REDIRECT" && lager.autorisationsUrl) return lager.autorisationsUrl;
  throw new Error("Goma gav ingen login-adresse tilbage.");
}

/** Trin 2: Goma sender browseren tilbage med en kode, som veksles til en forbindelse. */
export async function afslutGomaLogin(kode: string, state: string | null): Promise<void> {
  const lager = new GomaLager(true);
  const forventet = (await lager.hent()).state;
  if (!forventet || !state || !ens(forventet, state)) {
    throw new Error("Login-svaret passer ikke til det forsøg, der blev startet. Prøv igen.");
  }

  const resultat = await auth(lager, { serverUrl: env.gomaMcpUrl(), authorizationCode: kode });
  if (resultat !== "AUTHORIZED") throw new Error("Goma godkendte ikke forbindelsen.");
  await saetStatus(true);
}

export async function afbrydGoma(): Promise<void> {
  await database.gemTilstand(LAGER, null);
  await saetStatus(false, "Forbindelsen er fjernet.");
}

/** Åbn en MCP-forbindelse til Goma, kør `arbejde`, og luk igen. */
export async function medGoma<T>(arbejde: (klient: Client) => Promise<T>): Promise<T> {
  const lager = new GomaLager(false);
  if (!(await lager.tokens())) throw new GomaKraeverLogin();

  const transport = new StreamableHTTPClientTransport(new URL(env.gomaMcpUrl()), { authProvider: lager });
  const klient = new Client({ name: "dine-tilbud", version: "1.0.0" });

  try {
    await klient.connect(transport);
    return await arbejde(klient);
  } catch (fejl) {
    if (fejl instanceof GomaKraeverLogin) await saetStatus(false, fejl.message);
    throw fejl;
  } finally {
    await klient.close().catch(() => undefined);
  }
}
