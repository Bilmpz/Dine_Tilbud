import { z } from "zod";
import { AFDELING_SLUGS } from "./afdelinger";
import { BUTIK_SLUGS } from "./butikker";

export type Tilbud = {
  id: string;
  butik: string;
  titel: string;
  beskrivelse: string | null;
  maerke: string | null;
  kategori: string | null;
  pris: number;
  foerPris: number | null;
  besparelsePct: number | null;
  maengde: string | null;
  enhedspris: number | null;
  enhed: string | null;
  gyldigFra: string | null;
  gyldigTil: string | null;
  billedeUrl: string | null;
  linkUrl: string | null;
  godtTilbud: boolean;
};

// blandet = det bedste fra hver butik først; rabat = strengt efter største rabat.
export const SORTERINGER = ["blandet", "rabat", "pris", "udloeber"] as const;
export type Sortering = (typeof SORTERINGER)[number];

export type TilbudsSvar = {
  tilbud: Tilbud[];
  iAlt: number;
  side: number;
  prSide: number;
  /** true = eksempeldata, fordi der endnu ikke er hentet rigtige tilbud. */
  demo: boolean;
};

export type StatusSvar = {
  butikker: Record<string, number>;
  /** Antal gode tilbud pr. butik. */
  godeButikker: Record<string, number>;
  iAlt: number;
  gode: number;
  opdateret: string | null;
  demo: boolean;
  gomaForbundet: boolean;
};

export const PR_SIDE = 48;

const liste = (maks: number) =>
  z
    .string()
    .max(1200)
    .optional()
    .transform((v) =>
      (v ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, maks),
    );

/** Validering af query-parametrene til /api/tilbud. */
export const tilbudsForespoergsel = z.object({
  butikker: liste(BUTIK_SLUGS.length).transform((v) => v.filter((s) => BUTIK_SLUGS.includes(s))),
  afd: liste(AFDELING_SLUGS.length).transform((v) => v.filter((s) => AFDELING_SLUGS.includes(s))),
  q: liste(12).transform((v) => v.map((s) => s.slice(0, 60)).filter((s) => s.length >= 2)),
  gode: z
    .enum(["0", "1"])
    .optional()
    .transform((v) => v === "1"),
  /** 1 = kun det bedste tilbud i hver afdeling (til buen på forsiden). */
  bedst: z
    .enum(["0", "1"])
    .optional()
    .transform((v) => v === "1"),
  /** 1 = slå søgeordene op hos Goma (bruges for gemte søgeord, ikke mens der skrives). */
  live: z
    .enum(["0", "1"])
    .optional()
    .transform((v) => v === "1"),
  sort: z.enum(SORTERINGER).optional().default("blandet"),
  side: z.coerce.number().int().min(1).max(100).optional().default(1),
});

export type TilbudsForespoergsel = z.infer<typeof tilbudsForespoergsel>;
