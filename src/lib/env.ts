import "server-only";

// Al adgang til miljøvariabler samlet ét sted. Ingen af dem har NEXT_PUBLIC_-præfiks,
// så ingen af dem ender i browseren.

function laes(navn: string): string | undefined {
  const v = process.env[navn]?.trim();
  return v ? v : undefined;
}

function kraev(navn: string): string {
  const v = laes(navn);
  if (!v) throw new Error(`Miljøvariablen ${navn} mangler`);
  return v;
}

export const env = {
  /** true når databasen er sat op (ellers viser appen eksempeldata). */
  harDatabase: () =>
    Boolean(laes("SUPABASE_URL") && laes("SUPABASE_PUBLISHABLE_KEY") && laes("SERVER_DB_NOEGLE")),
  supabaseUrl: () => kraev("SUPABASE_URL"),
  supabaseNoegle: () => kraev("SUPABASE_PUBLISHABLE_KEY"),
  serverDbNoegle: () => kraev("SERVER_DB_NOEGLE"),
  krypteringsNoegle: () => kraev("KRYPTERINGSNOEGLE"),
  opsaetningsNoegle: () => laes("OPSAETNINGSNOEGLE"),
  gomaMcpUrl: () => laes("GOMA_MCP_URL") ?? "https://mcp.goma.gg/mcp/konto",
  /** Appens offentlige adresse – bruges til Gomas login-retur. */
  appUrl: () => {
    const fast = laes("APP_URL");
    if (fast) return fast.replace(/\/$/, "");
    const prod = laes("VERCEL_PROJECT_PRODUCTION_URL");
    if (prod) return `https://${prod}`;
    return "http://localhost:3000";
  },
};
