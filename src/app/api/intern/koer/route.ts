import { connection, type NextRequest } from "next/server";
import { database } from "@/lib/db";
import { env } from "@/lib/env";
import { koerOpgaver } from "@/lib/goma/opgaver";
import { anonymSpand } from "@/lib/krypto";

// Kører ventende opgaver fra køen i databasen. Endpointet tager ingen input og svarer
// kun med et antal, så det er ufarligt at kalde: opgaver kan kun oprettes af serveren
// selv eller af en med adgang til databasen.

export async function GET(request: NextRequest) {
  await connection(); // altid ved kald – aldrig forudberegnet ved build
  const ingenCache = { "Cache-Control": "no-store" };
  if (!env.harDatabase()) return Response.json({ koert: 0 }, { headers: ingenCache });

  try {
    if (!(await database.takst(`koer:${anonymSpand(request.headers)}`, 60, 6))) {
      return Response.json({ fejl: "For mange kald." }, { status: 429, headers: ingenCache });
    }
    const koert = await koerOpgaver(2);
    return Response.json({ koert }, { headers: ingenCache });
  } catch (fejl) {
    console.error("[api/intern/koer]", fejl);
    return Response.json({ fejl: "Opgaverne kunne ikke køres." }, { status: 500, headers: ingenCache });
  }
}
