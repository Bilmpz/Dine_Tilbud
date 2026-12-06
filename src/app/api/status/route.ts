import { after, connection } from "next/server";
import { database } from "@/lib/db";
import { demoTilbud } from "@/lib/demo";
import { env } from "@/lib/env";
import { ADAPTER_KLAR } from "@/lib/goma/adapter";
import { koerOpgaver } from "@/lib/goma/opgaver";
import type { StatusSvar } from "@/lib/typer";

const CACHE = "public, max-age=0, s-maxage=60, stale-while-revalidate=600";
const SEKS_TIMER = 6 * 60 * 60 * 1000;

function demoStatus(gomaForbundet: boolean): StatusSvar {
  const alle = demoTilbud();
  const butikker: Record<string, number> = {};
  for (const t of alle) butikker[t.butik] = (butikker[t.butik] ?? 0) + 1;
  return {
    butikker,
    iAlt: alle.length,
    gode: alle.filter((t) => t.godtTilbud).length,
    opdateret: null,
    demo: true,
    gomaForbundet,
  };
}

export async function GET() {
  await connection(); // altid ved kald – aldrig forudberegnet ved build
  if (!env.harDatabase()) {
    return Response.json(demoStatus(false), { headers: { "Cache-Control": CACHE } });
  }

  try {
    const o = await database.oversigt();
    const forbundet = Boolean(o.goma?.forbundet);

    // Hold tilbuddene friske: er de mere end seks timer gamle, hentes nye i baggrunden.
    const gammel = !o.opdateret || Date.now() - new Date(o.opdateret).getTime() > SEKS_TIMER;
    if (ADAPTER_KLAR && forbundet && gammel) {
      after(async () => {
        try {
          if (await database.takst("auto-synk", 1800, 1)) {
            await database.opretOpgave("synk");
            await koerOpgaver(1);
          }
        } catch (fejl) {
          console.error("[auto-synk]", fejl);
        }
      });
    }

    const svar: StatusSvar =
      o.iAlt === 0
        ? demoStatus(forbundet)
        : {
            butikker: o.butikker,
            iAlt: o.iAlt,
            gode: o.gode,
            opdateret: o.opdateret,
            demo: false,
            gomaForbundet: forbundet,
          };

    return Response.json(svar, { headers: { "Cache-Control": CACHE } });
  } catch (fejl) {
    console.error("[api/status]", fejl);
    return Response.json(
      { fejl: "Status kunne ikke hentes lige nu." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
