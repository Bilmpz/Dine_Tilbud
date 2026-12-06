# Dine Tilbud

Version 1.3 · 6. december 2026

Tilbud fra de danske supermarkeder, du selv vælger – med søgeord og "gode tilbud".
Bygget til telefonen. Ingen login, ingen brugerdata.

## Sådan hænger det sammen

```
Browser ──► Vercel (Next.js) ──► Supabase (Postgres)
                  │
                  └──► Goma (MCP, login én gang)
```

- **Goma** har ingen API-nøgle. Appen logger ind én gang med ejerens Goma-konto fra
  `/opsaetning`, og serveren henter derefter tilbud og gemmer dem i databasen.
- **Besøgende** ser kun de gemte tilbud. Valg af butikker og søgeord gemmes i browseren
  på deres egen enhed (localStorage).
- **Eksempeldata** vises, indtil der er hentet rigtige tilbud – tydeligt markeret.

## Sådan hentes tilbuddene

Goma giver højst 20 tilbud pr. kald og kan ikke bladre. Derfor:

- **Hver nat kl. ca. 05.17** (Vercel Schedules, `vercel.json`) hentes de 20 bedste tilbud
  for hver kæde i hver afdeling: 16 kæder × 13 afdelinger = 208 kald.
- Goma afviser kald, hvis de kommer for hurtigt (målt: ca. 200 kald på 9 sekunder). Synk
  kører derfor ét kald ad gangen med 650 ms imellem og tager godt to minutter.
- **Gemte søgeord** slås op direkte hos Goma, første gang de bruges, og derefter højst
  hver tredje time. Loft: 80 nye ord i timen for hele appen.
- Tilbud, der ikke er set hos Goma i 36 timer, fjernes.
- Koden ligger i `src/lib/goma/adapter.ts`. Kortene linker til varens side på goma.gg.

## Sikkerhed

| Hvad | Hvordan |
|---|---|
| Databasen | Alle tabeller ligger i skemaet `privat`, som ikke er udstillet. Kun funktionerne `srv_*` kan kaldes, og hver kræver en servernøgle. Kun nøglens SHA-256 ligger i databasen. |
| Goma-forbindelsen | Krypteres med AES-256-GCM, før den gemmes. Nøglen ligger kun i Vercel. |
| Opsætningssiden | Kræver `OPSAETNINGSNOEGLE`. Højst 5 forsøg pr. kvarter. Sessionen er en signeret cookie på 30 min. |
| API'et | Input valideres (zod). Rate limit pr. anonym besøgende (HMAC af IP + dato – IP gemmes aldrig). Svar caches i Vercels CDN. |
| Browseren | CSP, HSTS, `frame-ancestors 'none'`, ingen hemmeligheder med `NEXT_PUBLIC_`. |
| Søgemaskiner | Siden er `noindex`. |

## "Gode tilbud"

Et tilbud er godt, når prisen er mindst 50 % under den normalpris, butikken selv oplyser
(altså halv pris eller bedre). Reglen står ét sted: `src/lib/godt-tilbud.ts`.

Kæder, der ikke oplyser normalpris (fx mange tilbud i Lidl og Coop-butikkerne), får derfor
få eller ingen gode tilbud – rabatten kan ikke beregnes.

## Opsætning

1. Miljøvariabler: se `.env.example`.
2. Database: migrationerne i `supabase/migrations/` (kørt i rækkefølge).
3. Åbn `/opsaetning`, skriv opsætningsnøglen, og tryk **Forbind Goma**.
   Nøglen er gemt som "sensitive" i Vercel og kan ikke læses dér – kun skiftes.

## Udestående

- [x] Goma-adapteren (`search_offers`) – v1.2
- [x] Natlig opdatering (Vercel Schedules) – v1.2
- [x] Roligt tempo mod Goma, "bedst i hver butik", halv pris-reglen – v1.3
- [ ] Kommende tilbud (næste uges aviser) – Goma leverer dem, appen viser dem ikke endnu.
- [ ] Filter på afdeling – afdelingen gemmes allerede pr. tilbud.

## Udvikling

```bash
npm install
npm run dev
```

Skrifttypen er Schibsted Grotesk (SIL Open Font License, se `src/app/fonts/`).
