const KRONER = new Intl.NumberFormat("da-DK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const HELE = new Intl.NumberFormat("da-DK", { maximumFractionDigits: 0 });

/** 29,95 eller 14,- (som i en tilbudsavis). */
export function formatPris(pris: number): string {
  return Number.isInteger(pris) ? `${HELE.format(pris)},-` : KRONER.format(pris);
}

/** 8,42 – altid to decimaler (til enhedspriser). */
export function formatKroner(pris: number): string {
  return KRONER.format(pris);
}

/** Til skærmlæsere: "29,95 kroner". */
export function prisSomTekst(pris: number): string {
  return `${Number.isInteger(pris) ? HELE.format(pris) : KRONER.format(pris)} kroner`;
}

export function formatProcent(pct: number): string {
  return `${HELE.format(Math.round(pct))} %`;
}

const DAG = new Intl.DateTimeFormat("da-DK", { weekday: "short", day: "numeric", month: "short" });

/** "til og med søn. 13. dec." – eller "slutter i dag". */
export function formatUdloeb(iso: string | null): string | null {
  if (!iso) return null;
  const slut = new Date(`${iso}T12:00:00`);
  const dage = Math.round((slut.getTime() - Date.now()) / 86_400_000);
  if (dage <= 0) return "Slutter i dag";
  if (dage === 1) return "Slutter i morgen";
  return `Til og med ${DAG.format(slut)}`;
}

const TIDSPUNKT = new Intl.DateTimeFormat("da-DK", { weekday: "long", hour: "2-digit", minute: "2-digit" });

export function formatOpdateret(iso: string | null): string | null {
  if (!iso) return null;
  return TIDSPUNKT.format(new Date(iso));
}
