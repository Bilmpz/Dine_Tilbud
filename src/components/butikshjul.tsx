"use client";

import { useState, type CSSProperties } from "react";
import { BUTIKKER, butiksFarver, type Butik } from "@/lib/butikker";

// Butikshjulet: kæderne kredser om logoet, og et tryk slår en kæde til eller fra.
// Under hjulet ligger de samme valg som almindelige knapper med fulde navne.

const INDRE = BUTIKKER.slice(0, 6);
const YDRE = BUTIKKER.slice(6);

type Props = {
  valgte: ReadonlySet<string>;
  antal: Record<string, number> | null;
  skift: (slug: string) => void;
  vaelgAlle: () => void;
  vaelgIngen: () => void;
};

function Ring({
  butikker,
  radius,
  tid,
  modsat,
  valgte,
  skift,
}: {
  butikker: readonly Butik[];
  radius: string;
  tid: string;
  modsat?: boolean;
  valgte: ReadonlySet<string>;
  skift: (slug: string) => void;
}) {
  const stil = {
    "--r": radius,
    "--tid": tid,
    "--retning": modsat ? "reverse" : "normal",
    "--modsat": modsat ? "normal" : "reverse",
  } as CSSProperties;

  return (
    <div style={stil} className="absolute inset-0">
      <div className="hjul-bane" />
      <div className="hjul-ring">
        {butikker.map((b, i) => {
          const til = valgte.has(b.slug);
          const { pastel } = butiksFarver(b);
          return (
            <div
              key={b.slug}
              className="hjul-plads"
              style={{ "--vinkel": `${(360 / butikker.length) * i}deg` } as CSSProperties}
            >
              <button
                type="button"
                aria-pressed={til}
                aria-label={b.navn}
                title={b.navn}
                onClick={() => skift(b.slug)}
                style={til ? { backgroundColor: pastel } : undefined}
                className={`hjul-knap border text-[11px] font-bold leading-none tracking-tight ${
                  til ? "border-transparent text-blaek" : "border-dashed border-blaek/35 bg-white text-daempet"
                }`}
              >
                {b.kort}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Butikshjul({ valgte, antal, skift, vaelgAlle, vaelgIngen }: Props) {
  const [pause, saetPause] = useState(false);

  return (
    <div>
      <div
        className="hjul"
        data-pause={pause ? "1" : undefined}
        onPointerDown={() => saetPause(true)}
        onPointerUp={() => saetPause(false)}
        onPointerCancel={() => saetPause(false)}
        onPointerLeave={() => saetPause(false)}
      >
        <Ring butikker={YDRE} radius="calc(var(--str) * 0.425)" tid="140s" valgte={valgte} skift={skift} />
        <Ring butikker={INDRE} radius="calc(var(--str) * 0.215)" tid="100s" modsat valgte={valgte} skift={skift} />
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- lille lokalt ikon */}
          <img src="/ikon-192.png" alt="" width={56} height={56} className="mx-auto rounded-2xl" />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="font-semibold">
          <span className="tal">{valgte.size}</span> af {BUTIKKER.length} butikker valgt
        </p>
        <div className="flex gap-1.5">
          <button type="button" onClick={vaelgAlle} className="h-9 whitespace-nowrap rounded-full bg-flade px-3.5 text-sm font-semibold">
            Vælg alle
          </button>
          <button type="button" onClick={vaelgIngen} className="h-9 whitespace-nowrap rounded-full bg-flade px-3.5 text-sm font-semibold">
            Fravælg alle
          </button>
        </div>
      </div>

      <ul className="mt-3 flex flex-wrap gap-1.5">
        {BUTIKKER.map((b) => {
          const til = valgte.has(b.slug);
          const { pastel, farve } = butiksFarver(b);
          return (
            <li key={b.slug}>
              <button
                type="button"
                aria-pressed={til}
                onClick={() => skift(b.slug)}
                style={til ? { backgroundColor: pastel } : undefined}
                className={`flex h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold ${
                  til ? "border-transparent text-blaek" : "border-dashed border-blaek/30 bg-white text-daempet"
                }`}
              >
                <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: farve, opacity: til ? 1 : 0.45 }} />
                {b.navn}
                {antal && <span className="tal font-normal opacity-70">{antal[b.slug] ?? 0}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
