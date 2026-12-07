"use client";

import { ArrowLeft, Minus, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useKurv, type KurvVare } from "@/hooks/use-kurv";
import { BUTIKKER, butik, butiksFarver } from "@/lib/butikker";
import { formatKroner } from "@/lib/format";

function erSlut(vare: KurvVare): boolean {
  if (!vare.gyldigTil) return false;
  return new Date(`${vare.gyldigTil}T23:59:59`).getTime() < Date.now();
}

function Vare({ vare }: { vare: KurvVare }) {
  const kurv = useKurv();
  const slut = erSlut(vare);

  return (
    <li className="flex items-center gap-3 rounded-2xl bg-white p-2.5">
      <input
        type="checkbox"
        checked={vare.koebt}
        onChange={() => kurv.skiftKoebt(vare.id)}
        aria-label={`${vare.titel} er købt`}
        className="size-6 shrink-0 accent-blaek"
      />
      <div className="size-14 shrink-0 overflow-hidden rounded-xl bg-flade">
        {vare.billedeUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- billederne ligger hos butikkerne
          <img src={vare.billedeUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-contain" />
        )}
      </div>
      <div className={`min-w-0 flex-1 ${vare.koebt ? "text-daempet line-through" : ""}`}>
        <p className="line-clamp-2 font-bold leading-snug">{vare.titel}</p>
        <p className="text-sm text-daempet">
          {[vare.maengde, `${formatKroner(vare.pris)} kr.`].filter(Boolean).join(" · ")}
          {slut && <span className="ml-1 font-semibold text-orange no-underline">Tilbuddet er slut</span>}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => kurv.saetAntal(vare.id, vare.antal - 1)}
          aria-label={vare.antal === 1 ? `Fjern ${vare.titel}` : "Én færre"}
          className="flex size-9 items-center justify-center rounded-full bg-flade"
        >
          {vare.antal === 1 ? <Trash2 aria-hidden className="size-4" /> : <Minus aria-hidden className="size-4" />}
        </button>
        <span className="tal w-6 text-center font-bold" aria-label={`${vare.antal} stk.`}>
          {vare.antal}
        </span>
        <button
          type="button"
          onClick={() => kurv.saetAntal(vare.id, Math.min(99, vare.antal + 1))}
          aria-label="Én mere"
          className="flex size-9 items-center justify-center rounded-full bg-flade"
        >
          <Plus aria-hidden className="size-4" />
        </button>
      </div>
    </li>
  );
}

export function Indkoebsliste() {
  const kurv = useKurv();

  const iAlt = kurv.varer.reduce((sum, v) => sum + v.pris * v.antal, 0);
  const sparet = kurv.varer.reduce(
    (sum, v) => sum + (v.foerPris != null && v.foerPris > v.pris ? (v.foerPris - v.pris) * v.antal : 0),
    0,
  );
  const koebte = kurv.varer.filter((v) => v.koebt).length;
  const grupper = BUTIKKER.map((b) => ({ b, varer: kurv.varer.filter((v) => v.butik === b.slug) })).filter(
    (g) => g.varer.length > 0,
  );

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-16">
      <header className="flex items-center justify-between py-4">
        <Link href="/" className="flex h-11 items-center gap-2 rounded-full bg-flade px-4 font-semibold">
          <ArrowLeft aria-hidden className="size-4" />
          Tilbud
        </Link>
      </header>

      <main>
        <h1 className="mt-2 text-[2.1rem] font-extrabold leading-[1.08] tracking-tight">Indkøb</h1>

        {kurv.varer.length === 0 ? (
          <div className="mt-6 rounded-[26px] bg-flade p-6">
            <p>Listen er tom. Tryk på et tilbud, og vælg “Tilføj til indkøb”.</p>
            <Link href="/" className="mt-4 inline-flex h-11 items-center rounded-full bg-blaek px-5 font-semibold text-white">
              Se tilbud
            </Link>
          </div>
        ) : (
          <>
            <p className="mt-2 text-daempet">
              <span className="tal">{kurv.antal}</span> {kurv.antal === 1 ? "vare" : "varer"} fra{" "}
              <span className="tal">{grupper.length}</span> {grupper.length === 1 ? "butik" : "butikker"}
            </p>

            <div className="mt-6 space-y-5">
              {grupper.map(({ b, varer }) => {
                const { tone, farve } = butiksFarver(butik(b.slug));
                const delsum = varer.reduce((sum, v) => sum + v.pris * v.antal, 0);
                return (
                  <section key={b.slug} className="rounded-[26px] p-3" style={{ backgroundColor: tone }}>
                    <h2 className="flex items-baseline justify-between px-1.5 pb-2.5 pt-1 font-extrabold" style={{ color: farve }}>
                      {b.navn}
                      <span className="whitespace-nowrap text-blaek">{formatKroner(delsum)} kr.</span>
                    </h2>
                    <ul className="space-y-2">
                      {varer.map((v) => (
                        <Vare key={v.id} vare={v} />
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>

            <dl className="mt-6 rounded-[26px] bg-flade p-5">
              <div className="flex items-baseline justify-between">
                <dt className="font-semibold">I alt</dt>
                <dd className="whitespace-nowrap text-2xl font-extrabold tracking-tight">{formatKroner(iAlt)} kr.</dd>
              </div>
              {sparet > 0 && (
                <div className="mt-1 flex items-baseline justify-between text-daempet">
                  <dt>Du sparer</dt>
                  <dd className="whitespace-nowrap font-semibold">{formatKroner(sparet)} kr.</dd>
                </div>
              )}
              <p className="mt-3 text-sm text-daempet">
                Priser og besparelse er regnet ud fra butikkens tilbudspris og normalpris, da du tilføjede varen. Listen ligger kun på denne enhed.
              </p>
            </dl>

            <div className="mt-4 flex flex-wrap gap-2">
              {koebte > 0 && (
                <button type="button" onClick={kurv.fjernKoebte} className="h-11 rounded-full bg-blaek px-5 font-semibold text-white">
                  Fjern købte ({koebte})
                </button>
              )}
              <button type="button" onClick={kurv.toem} className="h-11 rounded-full bg-white px-5 font-semibold ring-1 ring-linje">
                Tøm listen
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
