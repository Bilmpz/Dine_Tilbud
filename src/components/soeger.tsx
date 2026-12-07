"use client";

import { Plus, Search, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { butiksFarver, type Butik } from "@/lib/butikker";

// Søgeren. Tre effekter, der hver viser noget, der faktisk sker:
//   1. Feltet folder sig ud, når man går i gang med at søge.
//   2. En strøm løber fra de valgte butikker ned i feltet, mens der søges hos Goma.
//   3. Resultaterne kommer ind fra dybden (styres af .fra-dybden i globals.css).

type Props = {
  tekst: string;
  onTekst: (tekst: string) => void;
  /** Søg nu (Enter eller søgeknappen). */
  onSoeg: () => void;
  /** Gem det skrevne som fast søgeord. */
  onGem: () => void;
  /** Der søges lige nu hos Goma. */
  soeger: boolean;
  /** De butikker, der søges i – én prik og én strøm pr. butik. */
  butikker: readonly Butik[];
};

export function Soeger({
  tekst,
  onTekst,
  onSoeg,
  onGem,
  soeger,
  butikker,
}: Props) {
  const [fokus, saetFokus] = useState(false);
  const skrevet = tekst.trim();
  const aaben = fokus || skrevet.length > 0;

  function send(e: FormEvent) {
    e.preventDefault();
    onSoeg();
  }

  return (
    <form
      onSubmit={send}
      role="search"
      onFocus={() => saetFokus(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) saetFokus(false);
      }}
      className="mt-6"
    >
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          {/* Strømmen: en prik pr. butik, og en linje fra hver prik ned til feltets midte. */}
          <div
            className="soeger-baand"
            data-vis={aaben ? "1" : undefined}
            data-aktiv={soeger ? "1" : undefined}
            aria-hidden
          >
            <svg viewBox="0 0 100 40" preserveAspectRatio="none">
              {butikker.map((b, i) => {
                const x = ((i + 0.5) / butikker.length) * 100;
                return (
                  <path
                    key={b.slug}
                    d={`M ${x} 4 C ${x} 24, 50 20, 50 40`}
                    stroke={butiksFarver(b).farve}
                    vectorEffect="non-scaling-stroke"
                    style={{ animationDelay: `${(i % 5) * -140}ms` }}
                  />
                );
              })}
            </svg>
            {butikker.map((b, i) => (
              <span
                key={b.slug}
                className="soeger-prik"
                style={{
                  left: `${((i + 0.5) / butikker.length) * 100}%`,
                  backgroundColor: butiksFarver(b).farve,
                }}
              />
            ))}
          </div>

          <label
            className="soeger-felt relative block"
            data-aaben={aaben ? "1" : undefined}
          >
            <span className="sr-only">Søg efter en vare, fx Pepsi Max</span>
            <Search
              aria-hidden
              className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-daempet"
            />
            <input
              value={tekst}
              onChange={(e) => onTekst(e.target.value)}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              maxLength={60}
              placeholder="Søg efter en vare, fx Pepsi Max"
              className="w-full rounded-full bg-flade pl-12 pr-12 outline-none placeholder:text-daempet"
            />
            {skrevet.length > 0 && (
              <button
                type="button"
                onClick={() => onTekst("")}
                aria-label="Ryd søgningen"
                className="absolute right-2 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-daempet"
              >
                <X aria-hidden className="size-5" />
              </button>
            )}
          </label>
        </div>
        {skrevet.length >= 2 && (
          <button
            type="button"
            onClick={onGem}
            className="flex h-14 shrink-0 items-center gap-1.5 rounded-full bg-blaek px-4 font-semibold text-white"
          >
            <Plus aria-hidden className="size-4" />
            Gem<span className="sr-only"> som fast søgeord</span>
          </button>
        )}
      </div>

      <p className="mt-2 min-h-5 text-sm text-daempet" aria-live="polite">
        {soeger
          ? `Søger i ${butikker.length} ${butikker.length === 1 ? "butik" : "butikker"} …`
          : skrevet.length >= 2
            ? "Tryk Gem for at beholde søgeordet på forsiden."
            : ""}
      </p>
    </form>
  );
}
