import { NextResponse, type NextRequest } from "next/server";
import { startGomaLogin } from "@/lib/goma/klient";
import { SESSION_COOKIE, sessionErGyldig } from "@/lib/krypto";

// Sender ejeren videre til Gomas login. Kræver en gyldig opsætnings-session.
export async function GET(request: NextRequest) {
  const tilbage = new URL("/opsaetning", request.nextUrl.origin);

  if (!sessionErGyldig(request.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.redirect(tilbage);
  }

  try {
    const url = await startGomaLogin();
    if (url.protocol !== "https:") throw new Error("Gomas login-adresse er ikke https.");
    return NextResponse.redirect(url);
  } catch (fejl) {
    console.error("[goma/start]", fejl);
    tilbage.searchParams.set("fejl", "start");
    return NextResponse.redirect(tilbage);
  }
}
