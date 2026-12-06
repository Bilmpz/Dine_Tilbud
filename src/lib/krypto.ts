import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "./env";

function noegle(): Buffer {
  const k = Buffer.from(env.krypteringsNoegle(), "base64");
  if (k.length !== 32) throw new Error("KRYPTERINGSNOEGLE skal være 32 bytes (base64)");
  return k;
}

export type Krypteret = { v: 1; iv: string; data: string; tag: string };

/** AES-256-GCM. Bruges til Goma-forbindelsen, så databasen kun rummer krypteret tekst. */
export function krypter(vaerdi: unknown): Krypteret {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", noegle(), iv);
  const data = Buffer.concat([c.update(JSON.stringify(vaerdi), "utf8"), c.final()]);
  return {
    v: 1,
    iv: iv.toString("base64"),
    data: data.toString("base64"),
    tag: c.getAuthTag().toString("base64"),
  };
}

export function dekrypter<T>(k: Krypteret): T {
  const d = createDecipheriv("aes-256-gcm", noegle(), Buffer.from(k.iv, "base64"));
  d.setAuthTag(Buffer.from(k.tag, "base64"));
  const tekst = Buffer.concat([d.update(Buffer.from(k.data, "base64")), d.final()]).toString("utf8");
  return JSON.parse(tekst) as T;
}

function hmac(tekst: string): string {
  return createHmac("sha256", noegle()).update(tekst).digest("base64url");
}

/** Sammenlign to tekster uden at afsløre, hvor de afviger. */
export function ens(a: string, b: string): boolean {
  const ha = createHmac("sha256", "sammenlign").update(a).digest();
  const hb = createHmac("sha256", "sammenlign").update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Anonym nøgle til rate limit: en HMAC af IP-adressen, saltet med dagens dato.
 * IP-adressen gemmes aldrig, og nøglen kan ikke følges fra dag til dag.
 */
export function anonymSpand(h: Headers): string {
  const ip =
    h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    "ukendt";
  const dag = new Date().toISOString().slice(0, 10);
  return hmac(`ip:${dag}:${ip}`).slice(0, 32);
}

// --- Opsætnings-session (en signeret, kortlivet cookie – ikke et login-system) ---

export const SESSION_COOKIE = "dt_opsaetning";
export const SESSION_SEKUNDER = 30 * 60;

export function lavSession(): string {
  const udloeber = Math.floor(Date.now() / 1000) + SESSION_SEKUNDER;
  return `${udloeber}.${hmac(`session:${udloeber}`)}`;
}

export function sessionErGyldig(cookie: string | undefined): boolean {
  if (!cookie) return false;
  const [udloeber, signatur] = cookie.split(".");
  if (!udloeber || !signatur || !/^\d+$/.test(udloeber)) return false;
  if (Number(udloeber) < Date.now() / 1000) return false;
  return ens(signatur, hmac(`session:${udloeber}`));
}

export function tilfaeldig(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}
