<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# INNA SHOP — reguli de proiect

- Limba UI-ului și a comentariilor: română. Monedă: RON (`formatPrice` din `src/lib/format.ts`).
- Schema bazei de date: `src/db/schema.ts`. După orice modificare rulează `npm run db:generate` și comite fișierele din `drizzle/` (CI verifică).
- Sume de bani: `numeric(12,2)` (string în TS) — niciodată `float`.
- URL-urile trebuie să rămână identice cu WordPress (vezi `src/lib/urls.ts`); folosește mereu helper-ele de acolo.
- `cacheComponents` e activ: citirile din DB stau în componente din `<Suspense>` (cu `await connection()` unde nu există params/searchParams) sau în funcții cu `"use cache"`. Build-ul trebuie să treacă fără bază de date.
- Pașii de migrare din `scripts/migrate/steps/` trebuie să fie idempotenți (upsert pe `wpId`).
- Nu pune niciodată chei / parole în cod sau în git; doar în `.env` (vezi `.env.example`).
- Verificare înainte de commit: `npm run format:check && npm run lint && npm run typecheck && npm run build`.
