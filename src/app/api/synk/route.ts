import { handleSchedule } from "@vercel/schedules";
import { env } from "@/lib/env";
import { koerSynk } from "@/lib/goma/opgaver";

// Natlig opdatering. Funktionen er privat: den har ingen offentlig adresse og kan kun
// startes af Vercels planlægger (se "schedules" i vercel.json) – derfor ingen hemmelighed.
export const POST = handleSchedule(async (koersel) => {
  if (!env.harDatabase()) return;
  console.log(`[synk] ${koersel.name} ${koersel.executionId}`);
  await koerSynk();
});
