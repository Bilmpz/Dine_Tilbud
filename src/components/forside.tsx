"use client";

import { ChevronDown, ShoppingCart, Store, X } from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useIndstillinger } from "@/hooks/use-indstillinger";
import { useKurv } from "@/hooks/use-kurv";
import { useStatus, useTilbud, type Filtre } from "@/hooks/use-tilbud";
import { AFDELINGER } from "@/lib/afdelinger";
import { BUTIK_SLUGS, BUTIKKER, butik } from "@/lib/butikker";
import { formatOpdateret } from "@/lib/format";
import { GODT_TILBUD_PCT } from "@/lib/godt-tilbud";
import type { Sortering, Tilbud } from "@/lib/typer";
import { Butikshjul } from "./butikshjul";
import { Banner, GodeBue } from "./gode-bue";
import { Rullepile, useRul } from "./rullepile";
import { Soeger } from "./soeger";
import { Tilbudsark } from "./tilbudsark";
import { KortSkelet, Tilbudskort } from "./tilbudskort";

const SORTERING: { vaerdi: Sortering; navn: string }[] = [
  { vaerdi: "blandet", navn: "Bedst fra hver butik" },
  { vaerdi: "rabat", navn: "Størst rabat" },
  { vaerdi: "pris", navn: "Laveste pris" },
  { vaerdi: "udloeber", navn: "Slutter snart" },
];

function Pille({
  aktiv,
  antal,
  onClick,
  children,
}: {
  aktiv: boolean;
  antal: number | null;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={aktiv}
      onClick={onClick}
      className={`flex h-11 shrink-0 items-center gap-2 rounded-full px-4 font-semibold ${
        aktiv ? "bg-blaek text-white" : "bg-flade text-blaek"
      }`}
    >
      {children}
      {antal != null && (
        <span
          className={`tal font-normal ${aktiv ? "text-white/70" : "text-daempet"}`}
        >
          {antal}
        </span>
      )}
    </button>
  );
}

export function Forside() {
  const [ind, aendr] = useIndstillinger();
  const status = useStatus();
  const [udkast, saetUdkast] = useState("");
  const [valgt, saetValgt] = useState<Tilbud | null>(null);
  const kurv = useKurv();
  const hjulRef = useRef<HTMLElement>(null);
  const afdelingsRef = useRef<HTMLDivElement>(null);
  const afdelingsRul = useRul(afdelingsRef);

  const valgte = useMemo(
    () => new Set(ind.butikker ?? BUTIK_SLUGS),
    [ind.butikker],
  );
  const valgteButikker = useMemo(
    () => BUTIKKER.filter((b) => valgte.has(b.slug)),
    [valgte],
  );
  const ingenValgt = valgte.size === 0;

  // Mens der skrives i søgefeltet, vises resultater for det skrevne. Ellers gælder de gemte søgeord.
  const skrevet = udkast.trim();
  const soegeord = skrevet.length >= 2 ? [skrevet] : ind.soegeord;

  // Det skrevne slås op hos Goma, når man holder en kort pause (eller trykker Enter).
  // Indtil da vises det, der allerede er gemt – så der er noget at se med det samme.
  const [liveOrd, saetLiveOrd] = useState("");
  useEffect(() => {
    if (skrevet.length < 3) return;
    const ur = setTimeout(() => saetLiveOrd(skrevet), 700);
    return () => clearTimeout(ur);
  }, [skrevet]);
  const skrevetErLive = skrevet.length >= 2 && skrevet === liveOrd;

  const filtre: Filtre = {
    butikker: ind.butikker,
    soegeord,
    afdelinger: ind.afdelinger,
    kunGode: ind.kunGode,
    sortering: ind.sortering,
    live: skrevet.length < 2 || skrevetErLive,
  };
  const liste = useTilbud(filtre, !ingenValgt);
  const soeger =
    skrevet.length >= 2 &&
    !ingenValgt &&
    (liste.indlaeser || (skrevet.length >= 3 && !skrevetErLive));

  const viserBue =
    !ind.kunGode &&
    soegeord.length === 0 &&
    ind.afdelinger.length === 0 &&
    !ingenValgt;
  const bedst = useTilbud(
    {
      butikker: ind.butikker,
      soegeord: [],
      kunGode: false,
      sortering: "blandet",
      bedst: true,
    },
    viserBue,
  );

  const demo = liste.demo || Boolean(status?.demo);

  function skiftButik(slug: string) {
    const ny = new Set(valgte);
    if (ny.has(slug)) ny.delete(slug);
    else ny.add(slug);
    aendr({
      butikker:
        ny.size === BUTIK_SLUGS.length
          ? null
          : BUTIK_SLUGS.filter((s) => ny.has(s)),
    });
  }

  function skiftAfdeling(slug: string) {
    const til = ind.afdelinger.includes(slug);
    aendr({
      afdelinger: til
        ? ind.afdelinger.filter((s) => s !== slug)
        : [...ind.afdelinger, slug],
    });
  }

  function aabnHjul() {
    aendr({ hjulAabent: true });
    requestAnimationFrame(() =>
      hjulRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  }

  function gemSoegeord() {
    if (skrevet.length < 2) return;
    const findes = ind.soegeord.some(
      (s) => s.toLowerCase() === skrevet.toLowerCase(),
    );
    if (!findes) aendr({ soegeord: [...ind.soegeord, skrevet] });
    saetUdkast("");
  }

  const overskrift =
    valgte.size === BUTIKKER.length
      ? `alle ${BUTIKKER.length} butikker`
      : valgte.size === 1
        ? (butik([...valgte][0])?.navn ?? "1 butik")
        : valgte.size === 0
          ? "ingen butikker endnu"
          : `dine ${valgte.size} butikker`;

  const opdateret = !demo && status ? formatOpdateret(status.opdateret) : null;

  // Tallene på knapperne: det aktive filter viser listens antal; det andet lægges sammen
  // for de valgte butikker (kun uden søgeord og afdelingsvalg – ellers kendes tallet ikke).
  const sum = (prButik: Record<string, number> | undefined) =>
    prButik && soegeord.length === 0 && ind.afdelinger.length === 0
      ? [...valgte].reduce((i, s) => i + (prButik[s] ?? 0), 0)
      : null;
  const antalAlle = ind.kunGode ? sum(status?.butikker) : liste.iAlt;
  const antalGode = ind.kunGode ? liste.iAlt : sum(status?.godeButikker);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16">
      <header className="flex items-center justify-between py-4">
        <div className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element -- lille lokalt ikon */}
          <img
            src="/ikon-192.png"
            alt=""
            width={38}
            height={38}
            className="rounded-xl"
          />
          <span className="text-lg font-extrabold tracking-tight">
            Dine Tilbud
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/indkoeb"
            aria-label={`Indkøb, ${kurv.antal} ${kurv.antal === 1 ? "vare" : "varer"}`}
            className="relative flex size-11 items-center justify-center rounded-full bg-flade"
          >
            <ShoppingCart aria-hidden className="size-5" />
            {kurv.antal > 0 && (
              <span className="tal absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-orange px-1 text-xs font-bold text-white">
                {kurv.antal}
              </span>
            )}
          </Link>
          <button
            type="button"
            onClick={() =>
              ind.hjulAabent ? aendr({ hjulAabent: false }) : aabnHjul()
            }
            aria-expanded={ind.hjulAabent}
            aria-controls="butikker"
            className="flex h-11 items-center gap-2 rounded-full bg-blaek px-4 font-semibold text-white"
          >
            <Store aria-hidden className="size-4" />
            Butikker
            <ChevronDown
              aria-hidden
              className={`size-4 transition-transform ${ind.hjulAabent ? "rotate-180" : ""}`}
            />
          </button>
        </div>
      </header>

      <main>
        <h1 className="mt-2 text-[2.1rem] leading-[1.08] tracking-tight sm:text-5xl">
          Tilbud fra
          <br />
          <span className="font-extrabold">{overskrift}</span>
        </h1>
        {opdateret && (
          <p className="mt-2 text-daempet">Opdateret {opdateret}</p>
        )}

        {demo && (
          <p className="mt-4 rounded-2xl bg-creme px-4 py-3 text-[15px]">
            <strong>Det her er eksempler, ikke rigtige tilbud.</strong> De
            rigtige tilbud vises, så snart appen er forbundet til Goma.
          </p>
        )}

        {ind.hjulAabent && (
          <section
            id="butikker"
            ref={hjulRef}
            aria-label="Vælg butikker"
            className="mt-6 scroll-mt-4 rounded-[32px] bg-white p-4 ring-1 ring-linje sm:p-6"
          >
            <Butikshjul
              valgte={valgte}
              antal={status?.butikker ?? null}
              skift={skiftButik}
              vaelgAlle={() => aendr({ butikker: null })}
              vaelgIngen={() => aendr({ butikker: [] })}
            />
            <button
              type="button"
              onClick={() => aendr({ hjulAabent: false })}
              disabled={ingenValgt}
              className="mt-5 h-12 w-full rounded-full bg-orange font-bold text-white disabled:opacity-40"
            >
              Vis tilbud
            </button>
          </section>
        )}

        <Soeger
          tekst={udkast}
          onTekst={saetUdkast}
          onSoeg={() => skrevet.length >= 2 && saetLiveOrd(skrevet)}
          onGem={gemSoegeord}
          soeger={soeger}
          butikker={valgteButikker}
        />

        {ind.soegeord.length > 0 && (
          <ul aria-label="Dine søgeord" className="mt-1 flex flex-wrap gap-1.5">
            {ind.soegeord.map((ord) => (
              <li key={ord}>
                <button
                  type="button"
                  onClick={() =>
                    aendr({ soegeord: ind.soegeord.filter((s) => s !== ord) })
                  }
                  aria-label={`Fjern søgeordet ${ord}`}
                  className="flex h-9 items-center gap-1.5 rounded-full bg-creme pl-3.5 pr-2.5 text-sm font-semibold"
                >
                  {ord}
                  <X aria-hidden className="size-4 text-daempet" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 flex items-center gap-2">
          <Pille
            aktiv={!ind.kunGode}
            antal={antalAlle}
            onClick={() => aendr({ kunGode: false })}
          >
            Alle
          </Pille>
          <Pille
            aktiv={ind.kunGode}
            antal={antalGode}
            onClick={() => aendr({ kunGode: true })}
          >
            Gode tilbud
          </Pille>
        </div>
        {ind.kunGode && (
          <p className="mt-2 text-sm text-daempet">
            Gode tilbud er mindst {GODT_TILBUD_PCT} % under normalprisen.
          </p>
        )}

        <div className="relative mt-3">
          <Rullepile
            venstre={afdelingsRul.venstre}
            hoejre={afdelingsRul.hoejre}
            rul={afdelingsRul.rul}
            hvad="afdelinger"
          />
          <div
            ref={afdelingsRef}
            role="group"
            aria-label="Afdelinger"
            className="uden-rullebjaelke -mx-4 flex gap-1.5 overflow-x-auto px-4 py-1"
          >
            <button
              type="button"
              aria-pressed={ind.afdelinger.length === 0}
              onClick={() => aendr({ afdelinger: [] })}
              className={`h-9 shrink-0 rounded-full px-3.5 text-sm font-semibold ${
                ind.afdelinger.length === 0
                  ? "bg-blaek text-white"
                  : "bg-white ring-1 ring-linje"
              }`}
            >
              Alle afdelinger
            </button>
            {AFDELINGER.map((a) => {
              const til = ind.afdelinger.includes(a.slug);
              return (
                <button
                  key={a.slug}
                  type="button"
                  aria-pressed={til}
                  onClick={() => skiftAfdeling(a.slug)}
                  className={`h-9 shrink-0 rounded-full px-3.5 text-sm font-semibold ${
                    til ? "bg-blaek text-white" : "bg-white ring-1 ring-linje"
                  }`}
                >
                  {a.navn}
                </button>
              );
            })}
          </div>
        </div>

        {viserBue && bedst.tilbud.length >= 3 && (
          <section aria-labelledby="gode-overskrift" className="mt-8">
            <Banner />
            <h2
              id="gode-overskrift"
              className="mt-5 text-xl font-extrabold tracking-tight"
            >
              Det bedste tilbud i hver afdeling
            </h2>
            <GodeBue
              tilbud={bedst.tilbud}
              demo={bedst.demo}
              onVaelg={saetValgt}
              iKurv={kurv.ider}
            />
          </section>
        )}

        <section aria-labelledby="liste-overskrift" className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <h2
              id="liste-overskrift"
              className="text-xl font-extrabold tracking-tight"
              aria-live="polite"
            >
              {ingenValgt
                ? "Ingen butikker valgt"
                : liste.indlaeser
                  ? "Henter tilbud …"
                  : `${liste.iAlt ?? 0} ${ind.kunGode ? "gode tilbud" : "tilbud"}${
                      soegeord.length
                        ? ` med ${soegeord.map((s) => `“${s}”`).join(" eller ")}`
                        : ""
                    }`}
            </h2>
            <label className="relative shrink-0">
              <span className="sr-only">Sortering</span>
              <select
                value={ind.sortering}
                onChange={(e) =>
                  aendr({ sortering: e.target.value as Sortering })
                }
                className="h-10 appearance-none rounded-full bg-white pl-4 pr-9 text-sm font-semibold ring-1 ring-linje"
              >
                {SORTERING.map((s) => (
                  <option key={s.vaerdi} value={s.vaerdi}>
                    {s.navn}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden
                className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2"
              />
            </label>
          </div>

          {ingenValgt ? (
            <div className="mt-4 rounded-[26px] bg-flade p-6">
              <p>Vælg mindst én butik for at se tilbud.</p>
              <button
                type="button"
                onClick={aabnHjul}
                className="mt-4 h-11 rounded-full bg-blaek px-5 font-semibold text-white"
              >
                Vælg butikker
              </button>
            </div>
          ) : liste.fejl && liste.tilbud.length === 0 ? (
            <div role="alert" className="mt-4 rounded-[26px] bg-flade p-6">
              <p>{liste.fejl}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-4 h-11 rounded-full bg-blaek px-5 font-semibold text-white"
              >
                Prøv igen
              </button>
            </div>
          ) : liste.indlaeser ? (
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }, (_, i) => (
                <KortSkelet key={i} />
              ))}
            </div>
          ) : liste.tilbud.length === 0 ? (
            <div className="mt-4 rounded-[26px] bg-flade p-6">
              <p>
                {soegeord.length
                  ? "Ingen af dine butikker har tilbud på det lige nu."
                  : ind.afdelinger.length
                    ? "Der er ingen tilbud i de valgte afdelinger lige nu."
                    : ind.kunGode
                      ? `Ingen tilbud er mindst ${GODT_TILBUD_PCT} % under normalprisen lige nu.`
                      : "Der er ingen tilbud i de valgte butikker lige nu."}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {skrevet && (
                  <button
                    type="button"
                    onClick={() => saetUdkast("")}
                    className="h-11 rounded-full bg-blaek px-5 font-semibold text-white"
                  >
                    Ryd søgningen
                  </button>
                )}
                {ind.afdelinger.length > 0 && (
                  <button
                    type="button"
                    onClick={() => aendr({ afdelinger: [] })}
                    className="h-11 rounded-full bg-blaek px-5 font-semibold text-white"
                  >
                    Vis alle afdelinger
                  </button>
                )}
                {ind.kunGode && (
                  <button
                    type="button"
                    onClick={() => aendr({ kunGode: false })}
                    className="h-11 rounded-full bg-white px-5 font-semibold ring-1 ring-linje"
                  >
                    Vis alle tilbud
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Ved en søgning kommer resultaterne ind fra dybden; nøglen får dem til at gøre det for hver ny søgning. */}
              <ul
                key={soegeord.join("|")}
                className={`mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 ${soegeord.length ? "fra-dybden" : ""}`}
              >
                {liste.tilbud.map((t, i) => (
                  <li key={t.id} style={{ "--i": i } as CSSProperties}>
                    <Tilbudskort
                      tilbud={t}
                      demo={liste.demo}
                      onVaelg={saetValgt}
                      iKurv={kurv.ider.has(t.id)}
                    />
                  </li>
                ))}
              </ul>
              {liste.fejl && (
                <p role="alert" className="mt-4 font-semibold text-orange">
                  {liste.fejl}
                </p>
              )}
              {liste.kanHenteFlere && (
                <button
                  type="button"
                  onClick={liste.hentFlere}
                  disabled={liste.henterFlere}
                  className="mx-auto mt-6 block h-12 rounded-full bg-blaek px-6 font-semibold text-white disabled:opacity-60"
                >
                  {liste.henterFlere ? "Henter …" : "Vis flere tilbud"}
                </button>
              )}
            </>
          )}
        </section>
      </main>

      <Tilbudsark tilbud={valgt} onLuk={() => saetValgt(null)} />

      <footer className="mt-14 border-t border-linje pt-5 text-sm text-daempet">
        <p>
          Priser og tilbud hentes fra{" "}
          <a
            href="https://goma.gg"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4"
          >
            Goma
          </a>
          . Tjek altid prisen i butikken. Dine valg gemmes kun på din egen
          enhed.
        </p>
      </footer>
    </div>
  );
}
