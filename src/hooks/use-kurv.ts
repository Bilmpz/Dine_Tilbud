"use client";

import { useMemo, useSyncExternalStore } from "react";
import { BUTIK_SLUGS } from "@/lib/butikker";
import { lavLager } from "@/lib/lager";
import type { Tilbud } from "@/lib/typer";

// Indkøbslisten ("kurven"). Den ligger kun i browseren på din egen enhed.
// Hver vare gemmes med pris og billede, som de så ud, da den blev tilføjet –
// så kan listen stadig læses, når tilbuddet er væk fra forsiden.

export type KurvVare = {
  id: string;
  butik: string;
  titel: string;
  maerke: string | null;
  maengde: string | null;
  pris: number;
  foerPris: number | null;
  billedeUrl: string | null;
  linkUrl: string | null;
  gyldigTil: string | null;
  antal: number;
  koebt: boolean;
};

const MAKS_VARER = 200;
const INGEN: KurvVare[] = [];

const tekst = (v: unknown, maks: number): string | null => (typeof v === "string" && v ? v.slice(0, maks) : null);
const tal = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
const https = (v: unknown): string | null => {
  const t = tekst(v, 1000);
  return t && t.startsWith("https://") ? t : null;
};

function rens(raa: unknown): KurvVare[] {
  if (!Array.isArray(raa)) return INGEN;
  const varer: KurvVare[] = [];
  for (const r of raa as Record<string, unknown>[]) {
    if (!r || typeof r !== "object") continue;
    const id = tekst(r.id, 200);
    const butik = tekst(r.butik, 40);
    const titel = tekst(r.titel, 300);
    const pris = tal(r.pris);
    if (!id || !butik || !BUTIK_SLUGS.includes(butik) || !titel || pris == null) continue;
    varer.push({
      id,
      butik,
      titel,
      maerke: tekst(r.maerke, 120),
      maengde: tekst(r.maengde, 120),
      pris,
      foerPris: tal(r.foerPris),
      billedeUrl: https(r.billedeUrl),
      linkUrl: https(r.linkUrl),
      gyldigTil: tekst(r.gyldigTil, 10),
      antal: Math.min(99, Math.max(1, Math.round(tal(r.antal) ?? 1))),
      koebt: r.koebt === true,
    });
    if (varer.length >= MAKS_VARER) break;
  }
  return varer;
}

const lager = lavLager<KurvVare[]>("dine-tilbud:kurv:v1", INGEN, rens);

function aendr(lav: (varer: KurvVare[]) => KurvVare[]) {
  lager.skriv(rens(lav(lager.laes())));
}

const handlinger = {
  /** Læg et tilbud på listen. Ligger det der allerede, tælles antallet én op. */
  tilfoej(t: Tilbud) {
    aendr((varer) => {
      if (varer.some((v) => v.id === t.id)) {
        return varer.map((v) => (v.id === t.id ? { ...v, antal: v.antal + 1, koebt: false } : v));
      }
      const ny: KurvVare = {
        id: t.id,
        butik: t.butik,
        titel: t.titel,
        maerke: t.maerke,
        maengde: t.maengde,
        pris: t.pris,
        foerPris: t.foerPris,
        billedeUrl: t.billedeUrl,
        linkUrl: t.linkUrl,
        gyldigTil: t.gyldigTil,
        antal: 1,
        koebt: false,
      };
      return [...varer, ny];
    });
  },
  fjern(id: string) {
    aendr((varer) => varer.filter((v) => v.id !== id));
  },
  saetAntal(id: string, antal: number) {
    aendr((varer) => (antal < 1 ? varer.filter((v) => v.id !== id) : varer.map((v) => (v.id === id ? { ...v, antal } : v))));
  },
  skiftKoebt(id: string) {
    aendr((varer) => varer.map((v) => (v.id === id ? { ...v, koebt: !v.koebt } : v)));
  },
  fjernKoebte() {
    aendr((varer) => varer.filter((v) => !v.koebt));
  },
  toem() {
    aendr(() => []);
  },
};

export function useKurv() {
  const varer = useSyncExternalStore(lager.abonner, lager.laes, lager.standard);
  const ider = useMemo(() => new Set(varer.map((v) => v.id)), [varer]);
  const antal = useMemo(() => varer.reduce((sum, v) => sum + v.antal, 0), [varer]);
  return { varer, ider, antal, ...handlinger };
}
