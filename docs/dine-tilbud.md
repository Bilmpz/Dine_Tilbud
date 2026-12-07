# Dine Tilbud – sådan virker appen

Version 1.5 · 7. december 2026

Tilbud fra de danske supermarkeder, du selv vælger – med søgeord, afdelinger, "gode tilbud"
og en indkøbsliste. Bygget til telefonen. Ingen login, ingen brugerdata på serveren.

## Sådan hænger det sammen

```
Browser ──► Vercel (Next.js) ──► Supabase (Postgres)
                  │
                  └──► Goma (MCP, login én gang)
```

- **Goma** har ingen API-nøgle. Appen logger ind én gang med ejerens Goma-konto fra
  `/opsaetning`, og serveren henter derefter tilbud og gemmer dem i databasen.
- **Besøgende** ser kun de gemte tilbud.
- **Eksempeldata** vises kun, hvis databasen er tom – tydeligt markeret.

## Det huskes på enheden

Valg af butikker, søgeord, afdelinger, filter, sortering og indkøbslisten gemmes i browserens
localStorage (`src/lib/lager.ts`). De huskes fra gang til gang på samme enhed og browser.
En anden enhed eller browser har sine egne valg, fordi der ikke er noget login.

## Søgeren

- Skriv en vare, fx "Pepsi Max". Mens du skriver, vises det, der allerede er gemt. Efter en kort
  pause (eller Enter) slås ordet op hos Goma i alle kæder, og resultaterne opdateres.
- **Gem** gør ordet til et fast søgeord, som forsiden viser hver gang.
- Loft mod Goma: hvert ord højst hver tredje time, 30 nye ord i timen pr. besøgende og 80 for
  hele appen.
- Effekterne (`src/components/soeger.tsx` og `globals.css`): feltet folder sig ud, en strøm løber
  fra de valgte butikker ned i feltet, mens der søges, og resultaterne kommer ind fra dybden.
- Rækkerne med afdelinger og "bedst i hver afdeling" har pile (`src/components/rullepile.tsx`).

## Tryk på et tilbud

Et tryk åbner et ark med tre valg (`src/components/tilbudsark.tsx`):

1. **Tilføj til indkøb** – lægger varen på indkøbslisten (`/indkoeb`).
2. **Gå til Goma** – varens side på goma.gg.
3. **Gå til avisen** – kædens aktuelle tilbudsaviser på eTilbudsavis
   (stierne står i `src/lib/butikker.ts` og er tjekket 7/12-2026).

## Sådan hentes tilbuddene

Goma giver højst 20 tilbud pr. kald og kan ikke bladre. Derfor:

- **Hver nat kl. ca. 05.17** (Vercel Schedules, `vercel.json`) hentes de 20 bedste tilbud
  for hver kæde i hver afdeling: 16 kæder × 13 afdelinger = 208 kald.
- Goma afviser kald, hvis de kommer for hurtigt (målt: ca. 200 kald på 9 sekunder). Synk
  kører derfor ét kald ad gangen med 650 ms imellem og tager 3-4 minutter.
- **Gemte søgeord** slås op direkte hos Goma, første gang de bruges, og derefter højst
  hver tredje time. Loft: 80 nye ord i timen for hele appen.
- Tilbud, der ikke er set hos Goma i 36 timer, fjernes.
- Koden ligger i `src/lib/goma/adapter.ts`.

## Sortering og "Gode tilbud"

- **Bedst fra hver butik** (standard): det bedste tilbud fra hver butik først, så det næstbedste
  osv. Uden den fylder én butiks største rabatter (fx vin) hele toppen af listen.
- **Størst rabat**, **Laveste pris**, **Slutter snart**.
- Et tilbud er **godt**, når prisen er mindst 50 % under den normalpris, butikken selv oplyser.
  Reglen står ét sted: `src/lib/godt-tilbud.ts`. Kæder, der ikke oplyser normalpris, får derfor
  få eller ingen gode tilbud.

## Sikkerhed

| Hvad | Hvordan |
|---|---|
| Databasen | Alle tabeller ligger i skemaet `privat`, som ikke er udstillet. Kun funktionerne `srv_*` kan kaldes, og hver kræver en servernøgle. Kun nøglens SHA-256 ligger i databasen. |
| Goma-forbindelsen | Krypteres med AES-256-GCM, før den gemmes. Nøglen ligger kun i Vercel. |
| Opsætningssiden | Kræver `OPSAETNINGSNOEGLE`. Højst 5 forsøg pr. kvarter. Sessionen er en signeret cookie på 30 min. |
| API'et | Input valideres (zod). Rate limit pr. anonym besøgende (HMAC af IP + dato – IP gemmes aldrig). Svar caches i Vercels CDN. |
| Browseren | CSP, HSTS, `frame-ancestors 'none'`, ingen hemmeligheder med `NEXT_PUBLIC_`. |
| Søgemaskiner | Siden er `noindex`. |

## Opsætning

1. Miljøvariabler: se `.env.example`.
2. Database: migrationerne i `supabase/migrations/` (kørt i rækkefølge).
3. Åbn `/opsaetning`, skriv opsætningsnøglen, og tryk **Forbind Goma**.
   Nøglen er gemt som "sensitive" i Vercel og kan ikke læses dér – kun skiftes.

## Udestående

- [x] Goma-adapter, natlig opdatering, roligt tempo mod Goma – v1.2-1.3
- [x] Afdelinger, "bedst fra hver butik", tryk-ark med tre valg, indkøbsliste – v1.4
- [x] Søgning direkte hos Goma mens man skriver, effekter på søgeren, pile på rækkerne – v1.5
- [ ] Kommende tilbud (næste uges aviser) – Goma leverer dem, appen viser dem ikke endnu.
- [ ] Samme valg og indkøbsliste på flere enheder (kræver en personlig kode eller login).

## Udvikling

```bash
npm install
npm run dev
```

Skrifttypen er Schibsted Grotesk (SIL Open Font License, se `src/app/fonts/`).
