import { after, connection, type NextRequest } from "next/server";
import { database } from "@/lib/db";
import { env } from "@/lib/env";
import { koerOpgaver } from "@/lib/goma/opgaver";
import { anonymSpand } from "@/lib/krypto";

// Sætter ventende opgaver fra køen i databasen i gang. Endpointet tager ingen input og
// svarer ikke med data, så det er ufarligt at kalde: opgaver kan kun oprettes af serveren
// selv eller af en med adgang til databasen. Arbejdet kører videre, efter der er svaret
// (en fuld synk tager et par minutter).

export async function GET(request: NextRequest) {
  await connection(); // altid ved kald – aldrig forudberegnet ved build
  const ingenCache = { "Cache-Control": "no-store" };
  if (!env.harDatabase()) return Response.json({ startet: false }, { headers: ingenCache });

  try {
    if (!(await database.takst(`koer:${anonymSpand(request.headers)}`, 60, 6))) {
      return Response.json({ fejl: "For mange kald." }, { status: 429, headers: ingenCache });
    }
    after(() => koerOpgaver(2).catch((fejl) => console.error("[api/intern/koer]", fejl)));
    return Response.json({ startet: true }, { headers: ingenCache });
  } catch (fejl) {
    console.error("[api/intern/koer]", fejl);
    return Response.json({ fejl: "Opgaverne kunne ikke køres." }, { status: 500, headers: ingenCache });
  }
}
