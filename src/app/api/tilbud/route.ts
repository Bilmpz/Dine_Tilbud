import type { NextRequest } from "next/server";
import { afdelingsNavne } from "@/lib/afdelinger";
import { database } from "@/lib/db";
import { demoBedstPrButik, filtrerDemo } from "@/lib/demo";
import { env } from "@/lib/env";
import { sikrSoegeord } from "@/lib/goma/opgaver";
import { anonymSpand } from "@/lib/krypto";
import { PR_SIDE, tilbudsForespoergsel, type TilbudsForespoergsel, type TilbudsSvar } from "@/lib/typer";

// Svaret er ens for alle med samme filtre, så Vercels CDN må gemme det i to minutter.
// Det holder både databasen og Goma fri for unødige kald.
const CACHE = "public, max-age=0, s-maxage=120, stale-while-revalidate=900";

function demoSide(f: TilbudsForespoergsel): TilbudsSvar {
  if (f.bedst) {
    const bedst = demoBedstPrButik(f.butikker);
    return { tilbud: bedst, iAlt: bedst.length, side: 1, prSide: PR_SIDE, demo: true };
  }
  const alle = filtrerDemo({ butikker: f.butikker, soegeord: f.q, kunGode: f.gode, sortering: f.sort });
  const start = (f.side - 1) * PR_SIDE;
  return { tilbud: alle.slice(start, start + PR_SIDE), iAlt: alle.length, side: f.side, prSide: PR_SIDE, demo: true };
}

function ok(svar: TilbudsSvar) {
  return Response.json(svar, { headers: { "Cache-Control": CACHE } });
}

export async function GET(request: NextRequest) {
  const tolket = tilbudsForespoergsel.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!tolket.success) {
    return Response.json({ fejl: "Ugyldig forespørgsel." }, { status: 400 });
  }
  const f = tolket.data;

  if (!env.harDatabase()) return ok(demoSide(f));

  const for_mange = () =>
    Response.json(
      { fejl: "For mange forespørgsler på kort tid. Prøv igen om et øjeblik." },
      { status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" } },
    );

  try {
    if (f.bedst) {
      const bedst = await database.bedstPrAfdeling(f.butikker, anonymSpand(request.headers));
      if ("fejl" in bedst) return for_mange();
      if (bedst.tilbud.length === 0 && (await database.oversigt()).iAlt === 0) return ok(demoSide(f));
      return ok({ tilbud: bedst.tilbud, iAlt: bedst.tilbud.length, side: 1, prSide: PR_SIDE, demo: false });
    }

    // Gemte søgeord slås op hos Goma første gang (og højst hver tredje time).
    if (f.live && f.q.length > 0) await sikrSoegeord(f.q, anonymSpand(request.headers));

    const svar = await database.soegTilbud({
      butikker: f.butikker,
      soegeord: f.q,
      kunGode: f.gode,
      sortering: f.sort,
      graense: PR_SIDE,
      offset: (f.side - 1) * PR_SIDE,
      spand: anonymSpand(request.headers),
      afdelinger: afdelingsNavne(f.afd),
    });

    if ("fejl" in svar) return for_mange();

    // Ingen rigtige tilbud i databasen endnu → vis eksempler (tydeligt markeret i appen).
    if (svar.iAlt === 0 && f.side === 1 && (await database.oversigt()).iAlt === 0) {
      return ok(demoSide(f));
    }

    return ok({ tilbud: svar.tilbud, iAlt: svar.iAlt, side: f.side, prSide: PR_SIDE, demo: false });
  } catch (fejl) {
    console.error("[api/tilbud]", fejl);
    return Response.json(
      { fejl: "Tilbuddene kunne ikke hentes lige nu. Prøv igen om lidt." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
