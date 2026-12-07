// Et lille lager i browserens localStorage, som React kan abonnere på.
// Alt gemmes kun på brugerens egen enhed – der er intet login og ingen brugerdata på serveren.

export type Lager<T> = {
  laes: () => T;
  skriv: (ny: T) => void;
  abonner: (kald: () => void) => () => void;
  /** Værdien, før browseren har svaret (bruges ved første tegning på serveren). */
  standard: () => T;
};

export function lavLager<T>(noegle: string, standard: T, rens: (raa: unknown) => T): Lager<T> {
  const haendelse = `lager:${noegle}`;
  let husket: { raa: string | null; vaerdi: T } | null = null;

  function laes(): T {
    let raa: string | null = null;
    try {
      raa = window.localStorage.getItem(noegle);
    } catch {
      return husket?.vaerdi ?? standard;
    }
    if (husket && husket.raa === raa) return husket.vaerdi;
    let vaerdi = standard;
    if (raa) {
      try {
        vaerdi = rens(JSON.parse(raa));
      } catch {
        vaerdi = standard;
      }
    }
    husket = { raa, vaerdi };
    return vaerdi;
  }

  function skriv(ny: T) {
    const raa = JSON.stringify(ny);
    husket = { raa, vaerdi: ny };
    try {
      window.localStorage.setItem(noegle, raa);
    } catch {
      // Privat browsing uden lager: ændringen gælder så bare for denne visning.
    }
    window.dispatchEvent(new Event(haendelse));
  }

  function abonner(kald: () => void) {
    window.addEventListener("storage", kald); // ændringer fra andre faner
    window.addEventListener(haendelse, kald);
    return () => {
      window.removeEventListener("storage", kald);
      window.removeEventListener(haendelse, kald);
    };
  }

  return { laes, skriv, abonner, standard: () => standard };
}
