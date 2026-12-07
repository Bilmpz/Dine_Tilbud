"use client";

import { useCallback, useEffect, useState } from "react";
import type { Sortering, StatusSvar, Tilbud, TilbudsSvar } from "@/lib/typer";

export type Filtre = {
  butikker: string[] | null;
  soegeord: string[];
  /** Valgte afdelinger (slugs). Tom/udeladt = alle. */
  afdelinger?: string[];
  kunGode: boolean;
  sortering: Sortering;
  /** Slå søgeordene op hos Goma (kun for gemte søgeord). */
  live?: boolean;
  /** Kun det bedste tilbud i hver butik. */
  bedst?: boolean;
};

function adresse(f: Filtre, side: number): string {
  const p = new URLSearchParams();
  if (f.butikker) p.set("butikker", [...f.butikker].sort().join(","));
  if (f.bedst) p.set("bedst", "1");
  if (f.soegeord.length) p.set("q", f.soegeord.join(","));
  if (f.live && f.soegeord.length) p.set("live", "1");
  if (f.afdelinger?.length) p.set("afd", [...f.afdelinger].sort().join(","));
  if (f.kunGode) p.set("gode", "1");
  if (f.sortering !== "blandet") p.set("sort", f.sortering);
  if (side > 1) p.set("side", String(side));
  const q = p.toString();
  return q ? `/api/tilbud?${q}` : "/api/tilbud";
}

async function hent<T>(url: string, signal?: AbortSignal): Promise<T> {
  const svar = await fetch(url, { signal, headers: { Accept: "application/json" } });
  const data = (await svar.json().catch(() => null)) as (T & { fejl?: string }) | null;
  if (!svar.ok || !data) throw new Error(data?.fejl ?? "Tilbuddene kunne ikke hentes lige nu.");
  return data;
}

const INGEN: Tilbud[] = [];

type Resultat = {
  noegle: string;
  tilbud: Tilbud[];
  iAlt: number;
  side: number;
  demo: boolean;
  fejl: string | null;
};

/** Henter tilbud for de valgte filtre. `aktiv = false` springer hentningen over. */
export function useTilbud(filtre: Filtre, aktiv = true) {
  const noegle = aktiv ? adresse(filtre, 1) : "";
  const [resultat, saetResultat] = useState<Resultat | null>(null);
  const [henterFlere, saetHenterFlere] = useState(false);

  useEffect(() => {
    if (!noegle) return;
    const afbryd = new AbortController();
    // Kort pause, så der ikke hentes for hvert tastetryk i søgefeltet.
    const ur = setTimeout(() => {
      hent<TilbudsSvar>(noegle, afbryd.signal)
        .then((s) => saetResultat({ noegle, tilbud: s.tilbud, iAlt: s.iAlt, side: 1, demo: s.demo, fejl: null }))
        .catch((e: unknown) => {
          if (afbryd.signal.aborted) return;
          const fejl = e instanceof Error ? e.message : "Tilbuddene kunne ikke hentes lige nu.";
          saetResultat({ noegle, tilbud: [], iAlt: 0, side: 1, demo: false, fejl });
        });
    }, 220);
    return () => {
      clearTimeout(ur);
      afbryd.abort();
    };
  }, [noegle]);

  const aktuelt = resultat && resultat.noegle === noegle ? resultat : null;

  const hentFlere = useCallback(async () => {
    if (!aktuelt || henterFlere) return;
    saetHenterFlere(true);
    try {
      const naeste = aktuelt.side + 1;
      const s = await hent<TilbudsSvar>(adresse(filtre, naeste));
      saetResultat((nu) =>
        nu && nu.noegle === aktuelt.noegle
          ? { ...nu, tilbud: [...nu.tilbud, ...s.tilbud], iAlt: s.iAlt, side: naeste }
          : nu,
      );
    } catch (e) {
      const fejl = e instanceof Error ? e.message : "Flere tilbud kunne ikke hentes.";
      saetResultat((nu) => (nu ? { ...nu, fejl } : nu));
    } finally {
      saetHenterFlere(false);
    }
  }, [aktuelt, filtre, henterFlere]);

  return {
    tilbud: aktuelt?.tilbud ?? INGEN,
    iAlt: aktuelt?.iAlt ?? null,
    demo: aktuelt?.demo ?? false,
    fejl: aktuelt?.fejl ?? null,
    indlaeser: aktiv && !aktuelt,
    kanHenteFlere: Boolean(aktuelt && aktuelt.tilbud.length < aktuelt.iAlt),
    henterFlere,
    hentFlere,
  };
}

export function useStatus(): StatusSvar | null {
  const [status, saetStatus] = useState<StatusSvar | null>(null);

  useEffect(() => {
    const afbryd = new AbortController();
    hent<StatusSvar>("/api/status", afbryd.signal)
      .then(saetStatus)
      .catch(() => undefined);
    return () => afbryd.abort();
  }, []);

  return status;
}
