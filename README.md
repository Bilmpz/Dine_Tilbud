# Dine Tilbud

Version 1.1 · 6. december 2026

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

Et tilbud er godt, når prisen er mindst 30 % under normalprisen.
Reglen står ét sted: `src/lib/godt-tilbud.ts`.

## Opsætning

1. Miljøvariabler: se `.env.example`.
2. Database: `supabase/migrations/20261206220000_grundlag.sql`.
3. Åbn `/opsaetning`, skriv opsætningsnøglen, og tryk **Forbind Goma**.
   Nøglen er gemt som "sensitive" i Vercel og kan ikke læses dér – kun skiftes.

## Udestående

- [ ] Goma-adapteren (`src/lib/goma/adapter.ts`) skrives, når Gomas værktøjsliste er hentet
      (sker automatisk ved første login).
- [ ] Natlig opdatering (Vercel Schedules), når adapteren virker.

## Udvikling

```bash
npm install
npm run dev
```

Skrifttypen er Schibsted Grotesk (SIL Open Font License, se `src/app/fonts/`).
