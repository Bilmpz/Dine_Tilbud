"use client";

import { useActionState } from "react";
import { aabnOpsaetning, type LoginTilstand } from "./handlinger";

const START: LoginTilstand = { fejl: null };

export function NoegleFormular() {
  const [tilstand, send, venter] = useActionState(aabnOpsaetning, START);

  return (
    <form action={send} className="rounded-3xl bg-white p-5 ring-1 ring-linje">
      <label htmlFor="noegle" className="block font-semibold">
        Opsætningsnøgle
      </label>
      <p className="mt-1 text-daempet">
        Nøglen fik du, da appen blev sat op. Den kan skiftes i Vercel (OPSAETNINGSNOEGLE).
      </p>
      <input
        id="noegle"
        name="noegle"
        type="password"
        required
        autoComplete="off"
        aria-describedby={tilstand.fejl ? "noegle-fejl" : undefined}
        className="mt-3 h-12 w-full rounded-2xl bg-flade px-4 outline-none ring-blaek focus-visible:ring-2"
      />
      {tilstand.fejl && (
        <p id="noegle-fejl" role="alert" className="mt-2 font-semibold text-orange">
          {tilstand.fejl}
        </p>
      )}
      <button
        disabled={venter}
        className="mt-4 inline-flex h-11 items-center justify-center rounded-full bg-blaek px-5 font-semibold text-white disabled:opacity-60"
      >
        {venter ? "Åbner …" : "Åbn opsætningen"}
      </button>
    </form>
  );
}
