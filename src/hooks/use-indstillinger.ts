"use client";

import { useCallback, useSyncExternalStore } from "react";
import { AFDELING_SLUGS } from "@/lib/afdelinger";
import { BUTIK_SLUGS } from "@/lib/butikker";
import { lavLager } from "@/lib/lager";
import { SORTERINGER, type Sortering } from "@/lib/typer";

// Dine valg (butikker, søgeord, afdelinger, filtre) huskes fra gang til gang.
// De gemmes kun i browseren på din egen enhed – en anden enhed eller browser har sine egne.

export type Indstillinger = {
  /** null = alle butikker. */
  butikker: string[] | null;
  soegeord: string[];
  /** Valgte afdelinger (slugs). Tom = alle. */
  afdelinger: string[];
  kunGode: boolean;
  sortering: Sortering;
  /** Er butikshjulet foldet ud? */
  hjulAabent: boolean;
};

const STANDARD: Indstillinger = {
  butikker: null,
  soegeord: [],
  afdelinger: [],
  kunGode: false,
  sortering: "blandet",
  hjulAabent: true,
};

function rens(raa: unknown): Indstillinger {
  if (!raa || typeof raa !== "object") return STANDARD;
  const r = raa as Record<string, unknown>;
  const tekster = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const butikker = Array.isArray(r.butikker) ? tekster(r.butikker).filter((s) => BUTIK_SLUGS.includes(s)) : null;
  return {
    butikker: butikker && butikker.length < BUTIK_SLUGS.length ? butikker : null,
    soegeord: tekster(r.soegeord)
      .map((s) => s.trim().slice(0, 60))
      .filter((s) => s.length >= 2)
      .slice(0, 12),
    afdelinger: tekster(r.afdelinger).filter((s) => AFDELING_SLUGS.includes(s)),
    kunGode: r.kunGode === true,
    // Ukendte værdier (også den gamle "besparelse") bliver til standarden.
    sortering: SORTERINGER.includes(r.sortering as Sortering) ? (r.sortering as Sortering) : "blandet",
    hjulAabent: r.hjulAabent !== false,
  };
}

const lager = lavLager<Indstillinger>("dine-tilbud:indstillinger:v1", STANDARD, rens);

export function useIndstillinger() {
  const indstillinger = useSyncExternalStore(lager.abonner, lager.laes, lager.standard);
  const aendr = useCallback((aendring: Partial<Indstillinger>) => {
    lager.skriv(rens({ ...lager.laes(), ...aendring }));
  }, []);
  return [indstillinger, aendr] as const;
}
