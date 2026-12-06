import { NextResponse, type NextRequest } from "next/server";
import { database } from "@/lib/db";
import { afslutGomaLogin } from "@/lib/goma/klient";
import { koerOpgaver } from "@/lib/goma/opgaver";
import { SESSION_COOKIE, sessionErGyldig } from "@/lib/krypto";

// Goma sender browseren hertil efter login. Koden veksles til en forbindelse,
// og Gomas værktøjsliste hentes med det samme.
export async function GET(request: NextRequest) {
  const tilbage = new URL("/opsaetning", request.nextUrl.origin);
  const p = request.nextUrl.searchParams;

  if (!sessionErGyldig(request.cookies.get(SESSION_COOKIE)?.value)) {
    tilbage.searchParams.set("fejl", "session");
    return NextResponse.redirect(tilbage);
  }

  const kode = p.get("code");
  if (p.get("error") || !kode || kode.length > 4000) {
    tilbage.searchParams.set("fejl", "afvist");
    return NextResponse.redirect(tilbage);
  }

  try {
    await afslutGomaLogin(kode, p.get("state"));
    await database.opretOpgave("vaerktoejer");
    await koerOpgaver(1);
    tilbage.searchParams.set("forbundet", "1");
  } catch (fejl) {
    console.error("[goma/callback]", fejl);
    tilbage.searchParams.set("fejl", "login");
  }
  return NextResponse.redirect(tilbage);
}
