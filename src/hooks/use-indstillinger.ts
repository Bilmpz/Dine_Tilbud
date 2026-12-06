"use client";

import { useCallback, useSyncExternalStore } from "react";
import { BUTIK_SLUGS } from "@/lib/butikker";
import { SORTERINGER, type Sortering } from "@/lib/typer";

// Dine valg gemmes kun i browseren på din egen enhed (localStorage).
// Intet om dig sendes til serveren ud over de filtre, du søger med.

export type Indstillinger = {
  /** null = alle butikker. */
  butikker: string[] | null;
  soegeord: string[];
  kunGode: boolean;
  sortering: Sortering;
  /** Er butikshjulet foldet ud? */
  hjulAabent: boolean;
};

const NOEGLE = "dine-tilbud:indstillinger:v1";
const HAENDELSE = "dine-tilbud:indstillinger";

const STANDARD: Indstillinger = {
  butikker: null,
  soegeord: [],
  kunGode: false,
  sortering: "besparelse",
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
    kunGode: r.kunGode === true,
    sortering: SORTERINGER.includes(r.sortering as Sortering) ? (r.sortering as Sortering) : "besparelse",
    hjulAabent: r.hjulAabent !== false,
  };
}

let husket: { raa: string | null; vaerdi: Indstillinger } | null = null;

function laes(): Indstillinger {
  let raa: string | null = null;
  try {
    raa = window.localStorage.getItem(NOEGLE);
  } catch {
    return husket?.vaerdi ?? STANDARD;
  }
  if (husket && husket.raa === raa) return husket.vaerdi;
  let vaerdi = STANDARD;
  if (raa) {
    try {
      vaerdi = rens(JSON.parse(raa));
    } catch {
      vaerdi = STANDARD;
    }
  }
  husket = { raa, vaerdi };
  return vaerdi;
}

function abonner(kald: () => void) {
  window.addEventListener("storage", kald);
  window.addEventListener(HAENDELSE, kald);
  return () => {
    window.removeEventListener("storage", kald);
    window.removeEventListener(HAENDELSE, kald);
  };
}

export function useIndstillinger() {
  const indstillinger = useSyncExternalStore(abonner, laes, () => STANDARD);

  const aendr = useCallback((aendring: Partial<Indstillinger>) => {
    const ny = rens({ ...laes(), ...aendring });
    const raa = JSON.stringify(ny);
    husket = { raa, vaerdi: ny };
    try {
      window.localStorage.setItem(NOEGLE, raa);
    } catch {
      // Privat browsing uden lager: valget gælder så bare for denne visning.
    }
    window.dispatchEvent(new Event(HAENDELSE));
  }, []);

  return [indstillinger, aendr] as const;
}
