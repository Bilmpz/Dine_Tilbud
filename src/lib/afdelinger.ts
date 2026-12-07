// Gomas afdelinger – de samme navne, som tilbuddene hentes og gemmes under.
// `slug` bruges i adresser og i browserens gemte valg.

export type Afdeling = { slug: string; navn: string };

export const AFDELINGER: readonly Afdeling[] = [
  { slug: "frugt-groent", navn: "Frugt og grønt" },
  { slug: "koed-fisk", navn: "Kød og fisk" },
  { slug: "mejeri-koel", navn: "Mejeri og køl" },
  { slug: "kolonial", navn: "Kolonial" },
  { slug: "frost", navn: "Frost" },
  { slug: "broed-kager", navn: "Brød og kager" },
  { slug: "drikkevarer", navn: "Drikkevarer" },
  { slug: "slik-snacks", navn: "Slik og snacks" },
  { slug: "nemt-hurtigt", navn: "Nemt og hurtigt" },
  { slug: "baby-familie", navn: "Baby og familie" },
  { slug: "personlig-pleje", navn: "Personlig pleje" },
  { slug: "husholdning", navn: "Husholdning" },
  { slug: "dyr", navn: "Dyr" },
];

export const AFDELING_SLUGS: readonly string[] = AFDELINGER.map((a) => a.slug);

const PR_SLUG = new Map(AFDELINGER.map((a) => [a.slug, a.navn]));

/** Slugs → Gomas afdelingsnavne (ukendte springes over). */
export function afdelingsNavne(slugs: readonly string[]): string[] {
  return slugs.map((s) => PR_SLUG.get(s)).filter((n): n is string => Boolean(n));
}
