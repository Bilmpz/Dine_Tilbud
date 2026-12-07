"use client";

import { useState } from "react";
import { butik, butiksFarver } from "@/lib/butikker";
import { formatKroner, formatPris, formatProcent, formatUdloeb, prisSomTekst } from "@/lib/format";
import type { Tilbud } from "@/lib/typer";

function Billede({ tilbud, farve }: { tilbud: Tilbud; farve: string }) {
  const [fejlet, saetFejlet] = useState(false);

  if (!tilbud.billedeUrl || fejlet) {
    return (
      <div aria-hidden className="flex h-full items-center justify-center text-5xl font-black" style={{ color: farve, opacity: 0.16 }}>
        %
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- billederne ligger hos butikkerne (ukendte domæner)
    <img
      src={tilbud.billedeUrl}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => saetFejlet(true)}
      className="h-full w-full object-contain p-2"
    />
  );
}

export function Tilbudskort({
  tilbud,
  demo,
  kompakt,
  visAfdeling,
  onVaelg,
  iKurv,
}: {
  tilbud: Tilbud;
  demo: boolean;
  kompakt?: boolean;
  /** Vis afdelingen over butiksnavnet (bruges i buen "bedst i hver afdeling"). */
  visAfdeling?: boolean;
  /** Tryk på kortet: åbn arket med de tre valg. */
  onVaelg?: (tilbud: Tilbud) => void;
  /** Ligger varen allerede på indkøbslisten? */
  iKurv?: boolean;
}) {
  const b = butik(tilbud.butik);
  const { tone, farve } = butiksFarver(b);
  const udloeb = formatUdloeb(tilbud.gyldigTil);
  const enhedspris =
    tilbud.enhedspris != null && tilbud.enhed ? `${formatKroner(tilbud.enhedspris)} kr./${tilbud.enhed}` : null;
  const detaljer = [tilbud.maerke, tilbud.maengde, enhedspris].filter(Boolean).join(" · ");

  const indhold = (
    <>
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-white">
        <Billede tilbud={tilbud} farve={farve} />
        {tilbud.besparelsePct != null && (
          <span
            className={`tal absolute left-2 top-2 rounded-full px-2.5 py-1 text-xs font-bold text-white ${
              tilbud.godtTilbud ? "bg-orange" : "bg-blaek"
            }`}
          >
            <span className="sr-only">Rabat </span>−{formatProcent(tilbud.besparelsePct)}
          </span>
        )}
        {demo && (
          <span className="absolute right-2 top-2 rounded-full bg-white px-2 py-1 text-[11px] font-semibold text-daempet ring-1 ring-linje">
            Eksempel
          </span>
        )}
        {iKurv && (
          <span className="absolute bottom-2 right-2 rounded-full bg-blaek px-2 py-1 text-[11px] font-semibold text-white">
            På indkøb
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col px-1 pb-1 pt-3">
        {visAfdeling && tilbud.kategori && <p className="mb-1 text-sm font-extrabold">{tilbud.kategori}</p>}
        <p className="flex items-center gap-1.5 text-xs font-bold" style={{ color: farve }}>
          <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: farve }} />
          {b?.navn ?? tilbud.butik}
        </p>
        <h3 className={`mt-1 line-clamp-2 font-bold leading-snug ${kompakt ? "text-[15px]" : ""}`}>{tilbud.titel}</h3>
        {detaljer && <p className="mt-0.5 line-clamp-1 text-sm text-daempet">{detaljer}</p>}

        <div className="mt-auto pt-3">
          <p className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tracking-tight" aria-label={prisSomTekst(tilbud.pris)}>
              {formatPris(tilbud.pris)}
            </span>
            {tilbud.foerPris != null && tilbud.foerPris > tilbud.pris && (
              <s className="text-sm text-daempet">
                <span className="sr-only">Normalpris </span>
                {formatPris(tilbud.foerPris)}
              </s>
            )}
          </p>
          {udloeb && <p className="mt-0.5 text-xs text-daempet">{udloeb}</p>}
        </div>
      </div>
    </>
  );

  return (
    <article
      className="relative flex h-full flex-col rounded-[26px] p-2 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-blaek"
      style={{ backgroundColor: tone }}
    >
      {indhold}
      {onVaelg && (
        // Hele kortet er én knap (ligger oven på indholdet), så det er let at ramme på en telefon.
        <button
          type="button"
          onClick={() => onVaelg(tilbud)}
          aria-label={`${tilbud.titel}, ${prisSomTekst(tilbud.pris)} – vis valg`}
          className="absolute inset-0 rounded-[26px] outline-none"
        />
      )}
    </article>
  );
}

export function KortSkelet() {
  return (
    <div aria-hidden className="rounded-[26px] bg-flade p-2">
      <div className="aspect-[4/3] rounded-2xl bg-white" />
      <div className="space-y-2 px-1 pb-2 pt-3">
        <div className="h-3 w-1/3 rounded-full bg-white" />
        <div className="h-4 w-4/5 rounded-full bg-white" />
        <div className="h-6 w-2/5 rounded-full bg-white" />
      </div>
    </div>
  );
}
