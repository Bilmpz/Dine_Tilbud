"use client";

import { Check, ExternalLink, Newspaper, ShoppingCart, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useKurv } from "@/hooks/use-kurv";
import { avisUrl, butik, butiksFarver } from "@/lib/butikker";
import { formatPris, formatUdloeb } from "@/lib/format";
import type { Tilbud } from "@/lib/typer";

// Arket, der kommer op, når man trykker på et tilbud. Tre valg:
// tilføj til indkøb, gå til Goma, gå til butikkens tilbudsavis.

const valg = "flex h-14 w-full items-center gap-3 rounded-2xl px-4 text-left font-semibold";

export function Tilbudsark({ tilbud, onLuk }: { tilbud: Tilbud | null; onLuk: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const kurv = useKurv();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (tilbud && !dialog.open) dialog.showModal();
    if (!tilbud && dialog.open) dialog.close();
  }, [tilbud]);

  const b = tilbud ? butik(tilbud.butik) : undefined;
  const { farve } = butiksFarver(b);
  const iKurv = tilbud ? kurv.ider.has(tilbud.id) : false;
  const udloeb = tilbud ? formatUdloeb(tilbud.gyldigTil) : null;

  return (
    <dialog
      ref={ref}
      onClose={onLuk}
      onClick={(e) => {
        if (e.target === e.currentTarget) onLuk(); // tryk uden for arket lukker
      }}
      aria-labelledby="ark-titel"
      className="m-0 mx-auto mt-auto w-full max-w-lg rounded-t-[28px] bg-white p-0 text-blaek backdrop:bg-blaek/45 sm:m-auto sm:rounded-[28px]"
    >
      {tilbud && (
        <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-sm font-bold" style={{ color: farve }}>
                <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: farve }} />
                {b?.navn ?? tilbud.butik}
              </p>
              <h2 id="ark-titel" className="mt-1 text-xl font-extrabold leading-snug tracking-tight">
                {tilbud.titel}
              </h2>
              <p className="mt-1 text-daempet">
                {[tilbud.maerke, tilbud.maengde, udloeb].filter(Boolean).join(" · ")}
              </p>
            </div>
            <button
              type="button"
              onClick={onLuk}
              aria-label="Luk"
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-flade"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>

          <p className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold tracking-tight">{formatPris(tilbud.pris)}</span>
            {tilbud.foerPris != null && tilbud.foerPris > tilbud.pris && (
              <s className="text-daempet">{formatPris(tilbud.foerPris)}</s>
            )}
          </p>

          <div className="mt-5 space-y-2">
            {iKurv ? (
              <div className="flex gap-2">
                <Link href="/indkoeb" className={`${valg} bg-blaek text-white`}>
                  <Check aria-hidden className="size-5" />
                  Ligger i indkøb – se listen
                </Link>
                <button
                  type="button"
                  onClick={() => kurv.fjern(tilbud.id)}
                  className="h-14 shrink-0 rounded-2xl bg-flade px-4 font-semibold"
                >
                  Fjern
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => kurv.tilfoej(tilbud)} className={`${valg} bg-orange text-white`}>
                <ShoppingCart aria-hidden className="size-5" />
                Tilføj til indkøb
              </button>
            )}

            {tilbud.linkUrl && (
              <a href={tilbud.linkUrl} target="_blank" rel="noopener noreferrer" className={`${valg} bg-flade`}>
                <ExternalLink aria-hidden className="size-5" />
                Gå til Goma
              </a>
            )}

            {b && (
              <a href={avisUrl(b)} target="_blank" rel="noopener noreferrer" className={`${valg} bg-flade`}>
                <Newspaper aria-hidden className="size-5" />
                Gå til avisen
                <span className="ml-auto text-sm font-normal text-daempet">{b.navn} på eTilbudsavis</span>
              </a>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
