"use client";

import { useEffect, useRef, type RefObject } from "react";
import type { Tilbud } from "@/lib/typer";
import { Rullepile, useRul } from "./rullepile";
import { Tilbudskort } from "./tilbudskort";

/**
 * Kør `anvend` på elementet, når siden (eller elementet selv) scroller –
 * højst én gang pr. billede. `anvend` sætter CSS-variabler, som stilarket bruger.
 */
function useScrollEffekt<T extends HTMLElement>(
  ref: RefObject<T | null>,
  anvend: (el: T) => void,
  afhaengighed: unknown,
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let ramme = 0;
    const planlaeg = () => {
      if (ramme) return;
      ramme = requestAnimationFrame(() => {
        ramme = 0;
        anvend(el);
      });
    };
    anvend(el);
    window.addEventListener("scroll", planlaeg, { passive: true });
    window.addEventListener("resize", planlaeg);
    el.addEventListener("scroll", planlaeg, { passive: true });
    return () => {
      cancelAnimationFrame(ramme);
      window.removeEventListener("scroll", planlaeg);
      window.removeEventListener("resize", planlaeg);
      el.removeEventListener("scroll", planlaeg);
    };
  }, [ref, anvend, afhaengighed]);
}

/** --p går fra 0 til 1, mens banneret kommer op i skærmen. */
function saetBannerFremdrift(el: HTMLElement) {
  const top = el.getBoundingClientRect().top;
  const hoejde = window.innerHeight;
  const p = Math.min(1, Math.max(0, (hoejde - top) / (hoejde * 0.55)));
  el.style.setProperty("--p", p.toFixed(3));
}

/** --d (−1…1) er kortets afstand fra rækkens midte; --a er den samme uden fortegn. */
function saetBueVinkler(el: HTMLElement) {
  const ramme = el.getBoundingClientRect();
  const midte = ramme.left + ramme.width / 2;
  for (const barn of Array.from(el.children) as HTMLElement[]) {
    const b = barn.getBoundingClientRect();
    const d = Math.min(
      1,
      Math.max(-1, (b.left + b.width / 2 - midte) / (ramme.width * 0.62)),
    );
    barn.style.setProperty("--d", d.toFixed(3));
    barn.style.setProperty("--a", Math.abs(d).toFixed(3));
  }
}

/** Banneret folder sig ud til fuld bredde, mens man scroller ned til det. */
export function Banner() {
  const ref = useRef<HTMLDivElement>(null);
  useScrollEffekt(ref, saetBannerFremdrift, null);

  return (
    <div className="max-w-xl">
      <div ref={ref} className="banner bg-orange">
        {/* eslint-disable-next-line @next/next/no-img-element -- lokalt banner */}
        <img
          src="/banner.webp"
          alt="Gode Tilbud"
          width={1600}
          height={781}
          className="block h-auto w-full"
        />
      </div>
    </div>
  );
}

/** Rækken med det bedste tilbud i hver afdeling. Kortene krummer ind mod én i kanterne, mens man bladrer. */
export function GodeBue({
  tilbud,
  demo,
  onVaelg,
  iKurv,
}: {
  tilbud: Tilbud[];
  demo: boolean;
  onVaelg: (tilbud: Tilbud) => void;
  iKurv: ReadonlySet<string>;
}) {
  const ref = useRef<HTMLUListElement>(null);
  useScrollEffekt(ref, saetBueVinkler, tilbud.length);
  const rul = useRul(ref, tilbud.length);

  return (
    <div className="relative">
      <Rullepile
        venstre={rul.venstre}
        hoejre={rul.hoejre}
        rul={rul.rul}
        hvad="tilbud"
      />
      <ul
        ref={ref}
        className="bue -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-[calc(50%+1rem-min(31vw,7.5rem))] py-4 md:px-4"
      >
        {tilbud.map((t) => (
          <li
            key={t.id}
            className="w-[62vw] max-w-60 shrink-0 snap-center md:snap-start"
          >
            <Tilbudskort
              tilbud={t}
              demo={demo}
              kompakt
              visAfdeling
              onVaelg={onVaelg}
              iKurv={iKurv.has(t.id)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
