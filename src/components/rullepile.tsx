"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useState, type RefObject } from "react";

// Pile til en række, der kan rulles sidelæns – så man kan trykke sig videre hen ad rækken
// (på en computer er der ingen finger at swipe med).

/** Holder øje med, om rækken kan rulles til venstre/højre, og ruller den et stykke ad gangen. */
export function useRul(ref: RefObject<HTMLElement | null>, afhaengighed?: unknown) {
  const [kan, saetKan] = useState({ venstre: false, hoejre: false });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const maal = () => {
      const venstre = el.scrollLeft > 4;
      const hoejre = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      saetKan((nu) => (nu.venstre === venstre && nu.hoejre === hoejre ? nu : { venstre, hoejre }));
    };
    const foerste = requestAnimationFrame(maal);
    el.addEventListener("scroll", maal, { passive: true });
    const stoerrelse = new ResizeObserver(maal);
    stoerrelse.observe(el);
    return () => {
      cancelAnimationFrame(foerste);
      el.removeEventListener("scroll", maal);
      stoerrelse.disconnect();
    };
  }, [ref, afhaengighed]);

  const rul = useCallback(
    (retning: -1 | 1) => {
      const el = ref.current;
      el?.scrollBy({ left: retning * el.clientWidth * 0.7, behavior: "smooth" });
    },
    [ref],
  );

  return { ...kan, rul };
}

const knap =
  "absolute top-1/2 z-10 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-blaek shadow-[0_2px_10px_rgb(30_43_58/0.18)] ring-1 ring-linje";

/** De to pile. Læg dem i en `relative` ramme rundt om rækken. En pil vises kun, når der er mere i den retning. */
export function Rullepile({
  venstre,
  hoejre,
  rul,
  hvad,
}: {
  venstre: boolean;
  hoejre: boolean;
  rul: (retning: -1 | 1) => void;
  /** Hvad rækken indeholder, fx "afdelinger" – til skærmlæsere. */
  hvad: string;
}) {
  return (
    <>
      {venstre && (
        <button type="button" onClick={() => rul(-1)} aria-label={`Forrige ${hvad}`} className={`${knap} -left-1`}>
          <ChevronLeft aria-hidden className="size-5" />
        </button>
      )}
      {hoejre && (
        <button type="button" onClick={() => rul(1)} aria-label={`Flere ${hvad}`} className={`${knap} -right-1`}>
          <ChevronRight aria-hidden className="size-5" />
        </button>
      )}
    </>
  );
}
