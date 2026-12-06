// Ét sted for reglen bag "Gode tilbud".
// Et tilbud er godt, når prisen ligger mindst GODT_TILBUD_PCT under normalprisen.

export const GODT_TILBUD_PCT = 30;

export function besparelsePct(pris: number, foerPris: number | null | undefined): number | null {
  if (foerPris == null || foerPris <= 0 || foerPris <= pris) return null;
  return Math.round((1 - pris / foerPris) * 1000) / 10;
}

export function erGodtTilbud(pris: number, foerPris: number | null | undefined): boolean {
  const pct = besparelsePct(pris, foerPris);
  return pct != null && pct >= GODT_TILBUD_PCT;
}
