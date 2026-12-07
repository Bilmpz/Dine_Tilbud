// De 16 kæder Goma dækker. `nuance` er en farvetone (OKLCH-hue), som giver hver kæde
// sin egen rolige kortfarve – det er ikke kædernes logoer eller officielle farver.

export type Butik = {
  slug: string;
  navn: string;
  /** Kort mærke til de små runde knapper i butikshjulet. */
  kort: string;
  nuance: number;
  /** Kædens side på eTilbudsavis (stierne er tjekket 7/12-2026). */
  avis: string;
  /** Andre stavemåder, som kan komme tilbage fra Goma. */
  aliaser?: string[];
};

export const BUTIKKER: readonly Butik[] = [
  { slug: "rema-1000", avis: "/REMA-1000", navn: "REMA 1000", kort: "REMA", nuance: 255, aliaser: ["rema", "rema1000"] },
  { slug: "netto", avis: "/Netto", navn: "Netto", kort: "Netto", nuance: 95 },
  { slug: "365discount", avis: "/365discount", navn: "365discount", kort: "365", nuance: 150, aliaser: ["365", "coop 365", "coop365"] },
  { slug: "lidl", avis: "/Lidl", navn: "Lidl", kort: "Lidl", nuance: 230 },
  { slug: "foetex", avis: "/fotex", navn: "Føtex", kort: "Føtex", nuance: 275, aliaser: ["fotex", "føtex"] },
  { slug: "bilka", avis: "/Bilka", navn: "Bilka", kort: "Bilka", nuance: 215 },
  { slug: "kvickly", avis: "/Kvickly", navn: "Kvickly", kort: "Kvick", nuance: 25 },
  { slug: "superbrugsen", avis: "/SuperBrugsen", navn: "SuperBrugsen", kort: "Super", nuance: 5, aliaser: ["super brugsen"] },
  { slug: "brugsen", avis: "/Brugsen", navn: "Brugsen", kort: "Brugs", nuance: 345, aliaser: ["dagli brugsen", "daglibrugsen"] },
  { slug: "meny", avis: "/MENY", navn: "MENY", kort: "MENY", nuance: 325 },
  { slug: "spar", avis: "/SPAR", navn: "Spar", kort: "Spar", nuance: 135 },
  { slug: "min-koebmand", avis: "/Min-Kobmand", navn: "Min Købmand", kort: "Købm", nuance: 55, aliaser: ["min kobmand", "min købmand"] },
  { slug: "loevbjerg", avis: "/Lovbjerg", navn: "Løvbjerg", kort: "Løvb", nuance: 165, aliaser: ["lovbjerg", "løvbjerg"] },
  { slug: "abc-lavpris", avis: "/ABC-Lavpris", navn: "ABC Lavpris", kort: "ABC", nuance: 75, aliaser: ["abc"] },
  { slug: "nemlig", avis: "/nemlig", navn: "Nemlig", kort: "Nemlig", nuance: 40, aliaser: ["nemlig.com"] },
  { slug: "wolt-market", avis: "/Wolt-Market", navn: "Wolt Market", kort: "Wolt", nuance: 195, aliaser: ["wolt"] },
];

export const BUTIK_SLUGS: readonly string[] = BUTIKKER.map((b) => b.slug);

const PR_SLUG = new Map(BUTIKKER.map((b) => [b.slug, b]));

export function butik(slug: string): Butik | undefined {
  return PR_SLUG.get(slug);
}

function normaliser(tekst: string): string {
  return tekst
    .toLowerCase()
    .replace(/æ/g, "ae")
    .replace(/ø/g, "oe")
    .replace(/å/g, "aa")
    .replace(/[^a-z0-9]/g, "");
}

const PR_NAVN = new Map<string, Butik>();
for (const b of BUTIKKER) {
  for (const navn of [b.slug, b.navn, ...(b.aliaser ?? [])]) {
    PR_NAVN.set(normaliser(navn), b);
  }
}

/** Find kæden ud fra et frit navn (fx "Rema 1000" eller "Føtex"). */
export function findButik(navn: string): Butik | undefined {
  return PR_NAVN.get(normaliser(navn));
}

/** Kortets baggrund (tone), hjulets fyld (pastel) og kædens tekstfarve, udledt af nuancen. */
export function butiksFarver(b: Butik | undefined): { tone: string; pastel: string; farve: string } {
  const h = b?.nuance ?? 250;
  return {
    tone: `oklch(0.955 0.032 ${h})`,
    pastel: `oklch(0.9 0.065 ${h})`,
    farve: `oklch(0.47 0.13 ${h})`,
  };
}

/** Adressen til kædens aktuelle tilbudsaviser. */
export function avisUrl(b: Butik): string {
  return `https://etilbudsavis.dk${b.avis}`;
}
