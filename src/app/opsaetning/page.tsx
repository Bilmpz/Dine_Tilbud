import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { database } from "@/lib/db";
import { env } from "@/lib/env";
import { ADAPTER_VERSION } from "@/lib/goma/adapter";
import { SESSION_COOKIE, sessionErGyldig } from "@/lib/krypto";
import { fjernGoma, hentVaerktoejer, lukOpsaetning, synkNu } from "./handlinger";
import { NoegleFormular } from "./noegle-formular";

export const metadata: Metadata = { title: "Opsætning" };

const FEJL: Record<string, string> = {
  start: "Goma-login kunne ikke startes. Prøv igen om lidt.",
  afvist: "Goma-login blev afbrudt eller afvist.",
  login: "Goma-login lykkedes ikke. Start forfra.",
  session: "Opsætningen var udløbet, da Goma svarede. Åbn den igen, og forbind på ny.",
};

type Vaerktoejer = { hentet: string; vaerktoejer: { name: string; description: string | null }[] };
type SidsteSynk = { tid: string; resultat: Record<string, unknown> };

function tid(iso: string | null | undefined) {
  if (!iso) return "aldrig";
  return new Intl.DateTimeFormat("da-DK", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Copenhagen",
  }).format(new Date(iso));
}

function Felt({ navn, children }: { navn: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-linje py-3 last:border-0">
      <dt className="text-daempet">{navn}</dt>
      <dd className="text-right font-semibold">{children}</dd>
    </div>
  );
}

const knap =
  "inline-flex h-11 items-center justify-center rounded-full px-5 font-semibold transition-colors";
const sort = `${knap} bg-blaek text-white hover:bg-blaek/85`;
const lys = `${knap} bg-flade text-blaek hover:bg-linje`;

type Soeg = { fejl?: string; forbundet?: string; synk?: string };

async function Indhold({ soeg }: { soeg: Promise<Soeg> }) {
  const [{ fejl, forbundet, synk }, kager] = await Promise.all([soeg, cookies()]);

  if (!env.opsaetningsNoegle() || !env.harDatabase()) {
    return <p className="text-daempet">Opsætningen er ikke slået til på serveren.</p>;
  }

  if (!sessionErGyldig(kager.get(SESSION_COOKIE)?.value)) {
    return <NoegleFormular />;
  }

  const [oversigt, vaerktoejer, sidste] = await Promise.all([
    database.oversigt(),
    database.hentTilstand<Vaerktoejer>("goma_vaerktoejer"),
    database.hentTilstand<SidsteSynk>("sidste_synk"),
  ]);
  const erForbundet = Boolean(oversigt.goma?.forbundet);

  return (
    <div className="space-y-6">
      {forbundet && (
        <p className="rounded-2xl bg-creme px-4 py-3 font-semibold">Goma er forbundet.</p>
      )}
      {synk && (
        <p className="rounded-2xl bg-creme px-4 py-3 font-semibold">
          Tilbuddene hentes nu. Det tager et par minutter – genindlæs siden for at se resultatet.
        </p>
      )}
      {fejl && FEJL[fejl] && (
        <p role="alert" className="rounded-2xl bg-orange/10 px-4 py-3 font-semibold text-orange">
          {FEJL[fejl]}
        </p>
      )}

      <section className="rounded-3xl bg-white p-5 ring-1 ring-linje">
        <h2 className="text-lg font-extrabold">Goma</h2>
        <dl className="mt-2">
          <Felt navn="Forbindelse">{erForbundet ? "Forbundet" : "Ikke forbundet"}</Felt>
          <Felt navn="Sidst ændret">{tid(oversigt.goma?.siden)}</Felt>
          <Felt navn="Værktøjer fundet">
            {vaerktoejer ? `${vaerktoejer.vaerktoejer.length} (${tid(vaerktoejer.hentet)})` : "ikke hentet"}
          </Felt>
          <Felt navn="Adapter">{ADAPTER_VERSION}</Felt>
        </dl>
        {oversigt.goma?.besked && <p className="mt-3 text-daempet">{oversigt.goma.besked}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          {/* Almindeligt link: login hos Goma er en navigation væk fra siden. */}
          <a href="/api/goma/start" className={sort}>
            {erForbundet ? "Forbind Goma igen" : "Forbind Goma"}
          </a>
          {erForbundet && (
            <>
              <form action={hentVaerktoejer}>
                <button className={lys}>Hent værktøjsliste</button>
              </form>
              <form action={fjernGoma}>
                <button className={lys}>Fjern forbindelsen</button>
              </form>
            </>
          )}
        </div>
        {vaerktoejer && vaerktoejer.vaerktoejer.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {vaerktoejer.vaerktoejer.map((v) => (
              <li key={v.name} className="rounded-full bg-flade px-3 py-1 text-sm">
                {v.name}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-3xl bg-white p-5 ring-1 ring-linje">
        <h2 className="text-lg font-extrabold">Tilbud</h2>
        <dl className="mt-2">
          <Felt navn="Aktive tilbud">{oversigt.iAlt}</Felt>
          <Felt navn="Heraf gode tilbud">{oversigt.gode}</Felt>
          <Felt navn="Sidst hentet">{tid(oversigt.opdateret)}</Felt>
          <Felt navn="Seneste synk">{sidste ? tid(sidste.tid) : "aldrig"}</Felt>
        </dl>
        {sidste && (
          <pre className="mt-3 overflow-x-auto rounded-2xl bg-flade p-3 text-sm">
            {JSON.stringify(sidste.resultat, null, 2)}
          </pre>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <form action={synkNu}>
            <button className={sort} disabled={!erForbundet}>
              Hent tilbud nu
            </button>
          </form>
        </div>
      </section>

      <form action={lukOpsaetning}>
        <button className={lys}>Luk opsætningen</button>
      </form>
    </div>
  );
}

export default function Opsaetning({ searchParams }: { searchParams: Promise<Soeg> }) {
  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-16 pt-6">
      <Link href="/" className="text-daempet underline-offset-4 hover:underline">
        Til forsiden
      </Link>
      <h1 className="mb-6 mt-3 text-3xl font-extrabold tracking-tight">Opsætning</h1>
      <Suspense fallback={<p className="text-daempet">Henter status …</p>}>
        <Indhold soeg={searchParams} />
      </Suspense>
    </main>
  );
}
