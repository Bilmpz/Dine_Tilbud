"use server";

import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { database } from "@/lib/db";
import { env } from "@/lib/env";
import { afbrydGoma } from "@/lib/goma/klient";
import { koerOpgaver } from "@/lib/goma/opgaver";
import { anonymSpand, ens, lavSession, SESSION_COOKIE, SESSION_SEKUNDER, sessionErGyldig } from "@/lib/krypto";

export type LoginTilstand = { fejl: string | null };

/** Åbn opsætningen med opsætningsnøglen. Højst fem forsøg pr. kvarter. */
export async function aabnOpsaetning(_forrige: LoginTilstand, formular: FormData): Promise<LoginTilstand> {
  const noegle = env.opsaetningsNoegle();
  if (!noegle || !env.harDatabase()) return { fejl: "Opsætningen er ikke slået til på serveren." };

  const spand = anonymSpand(await headers());
  if (!(await database.takst(`opsaetning:${spand}`, 900, 5))) {
    return { fejl: "For mange forsøg. Vent et kvarter, og prøv igen." };
  }

  const indtastet = String(formular.get("noegle") ?? "").trim();
  if (!indtastet || !ens(indtastet, noegle)) return { fejl: "Nøglen er forkert." };

  (await cookies()).set(SESSION_COOKIE, lavSession(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax", // lax, så cookien følger med, når Goma sender browseren tilbage
    path: "/",
    maxAge: SESSION_SEKUNDER,
  });
  redirect("/opsaetning");
}

async function kraevSession() {
  if (!sessionErGyldig((await cookies()).get(SESSION_COOKIE)?.value)) redirect("/opsaetning");
}

export async function lukOpsaetning() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/opsaetning");
}

export async function hentVaerktoejer() {
  await kraevSession();
  await database.opretOpgave("vaerktoejer");
  await koerOpgaver(1);
  redirect("/opsaetning");
}

/** En fuld synk tager et par minutter, så den kører videre, efter siden er svaret. */
export async function synkNu() {
  await kraevSession();
  await database.opretOpgave("synk");
  after(() => koerOpgaver(1).catch((fejl) => console.error("[synkNu]", fejl)));
  redirect("/opsaetning?synk=1");
}

export async function fjernGoma() {
  await kraevSession();
  await afbrydGoma();
  redirect("/opsaetning");
}
