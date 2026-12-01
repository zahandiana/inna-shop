# INNA SHOP

Rescrierea magazinului [innashop.ro](https://innashop.ro) din WordPress/WooCommerce în
**Next.js 16 + React 19 + TypeScript**, cu bază de date proprie **PostgreSQL** (Drizzle ORM).
WordPress e folosit doar ca **sursă de date** pentru migrare; după lansare se oprește.

## Stack

| Zonă         | Tehnologie                                                      |
| ------------ | --------------------------------------------------------------- |
| Frontend     | Next.js 16 (App Router, Cache Components), React 19, Tailwind 4 |
| Limbaj       | TypeScript (strict)                                             |
| Bază de date | PostgreSQL 17 + Drizzle ORM (migrări SQL în `drizzle/`)         |
| Migrare WP   | Scripturi `tsx` care citesc WooCommerce REST v3 + WP REST v2    |
| CI           | GitHub Actions: format, lint, typecheck, migrări, build         |

## Pornire rapidă

Ai nevoie de **Node.js ≥ 20.9** și **Docker** (pentru Postgres).

```bash
npm install
cp .env.example .env          # completează valorile (vezi mai jos)
npm run db:up                 # pornește Postgres în Docker
npm run db:migrate            # creează tabelele
npm run dev                   # http://localhost:3000
```

## Migrarea din WordPress

### 1. Generează cheile (doar citire) și pune-le în `.env`

- **WooCommerce → Setări → Avansat → REST API → Adaugă cheie** — permisiune **Citire**.
  Copiază `ck_…` în `WC_CONSUMER_KEY` și `cs_…` în `WC_CONSUMER_SECRET`.
- **Utilizatori → Profil → Application Passwords** — nume „migrare”. Pune utilizatorul în
  `WP_USERNAME` și parola generată în `WP_APP_PASSWORD` (pentru ciorne, media, plugin-uri).

> `.env` nu intră niciodată în git. Nu trimite cheile pe chat/email. După lansare, revocă-le.

### 2. Rulează

```bash
npm run migrate:audit                 # inventar: câte produse, comenzi, plugin-uri → migration-report.json
npm run migrate -- all --limit=20     # test rapid: 20 de înregistrări per pas
npm run migrate                       # migrarea completă
npm run migrate -- media --download-media   # descarcă imaginile în public/uploads
```

Pașii (în ordine): `settings → taxonomies → products → reviews → customers → orders → coupons →
content → media → redirects`. Poți rula oricare separat: `npm run migrate -- products orders`.
Fiecare pas e **idempotent** — re-rularea actualizează datele, nu le dublează. Istoricul
rulărilor e în tabela `migration_runs`.

| Ce se migrează                                             | Note                                                                   |
| ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| Categorii (cu ierarhie), etichete, branduri, atribute      | WooCommerce Brands inclus                                              |
| Produse simple / variabile + variații, imagini             | toate statusurile; ciornele nu apar pe site                            |
| Recenzii                                                   |                                                                        |
| Clienți                                                    | **parolele nu se pot exporta** — clienții vor folosi „Am uitat parola” |
| Comenzi + produse din comandă (+ notițe cu `--with-notes`) | meta SmartBill / AWB păstrate în `orders.meta`                         |
| Cupoane                                                    |                                                                        |
| Pagini și articole                                         | HTML-ul randat (Elementor inclus), cu linkuri și imagini rescrise      |
| Setări: livrare, taxe, metode de plată                     | fără chei API (sunt filtrate)                                          |
| Redirect-uri 301                                           | servite de `src/proxy.ts`                                              |

Câmpurile nemodelate explicit sunt păstrate în coloanele `wp_raw` (JSON), ca să nu se piardă nimic.

## SEO — URL-uri identice cu WordPress

| Tip       | URL                              |
| --------- | -------------------------------- |
| Produs    | `/shop/<categorie>/<produs>/`    |
| Categorie | `/product-category/<categorie>/` |
| Pagină    | `/<cale>/` (ex. `/despre-noi/`)  |

`trailingSlash: true` păstrează slash-ul final. Orice URL vechi diferit ajunge în tabela
`redirects` și e redirecționat 301.

## Design — „laborator natural”

| Token       | Valoare   | Rol                                                     |
| ----------- | --------- | ------------------------------------------------------- |
| `mineral`   | `#e8ede7` | fundalul paginii                                        |
| `porcelain` | `#fafbf8` | „plăcile” pe care stau produsele (pozele au fundal alb) |
| `ink`       | `#0e2a21` | text, butoane principale                                |
| `moss`      | `#4d6a5e` | text secundar                                           |
| `lichen`    | `#c5d2c8` | contururi fine                                          |
| `glow`      | `#2fe0b5` | accentul „viu”: în stoc, coș, focus — doar atât         |

Font: **Geologica** (variabil, inclus local). Titlul principal „intră în focus” la încărcare
prin axa `SHRP` a fontului — singura animație automată a paginii.
Cele 22 de categorii sunt grupate în 4 lumi (Cămară, Sănătate, Îngrijire, Casă) în
`src/lib/worlds.ts`. Tokenurile sunt în `src/app/globals.css`.

## Conformitate (de completat înainte de lansare)

- **Datele firmei** în footer: completează `NEXT_PUBLIC_COMPANY_*` în `.env` (denumire, CUI,
  Reg. Com., adresă, e-mail, telefon).
- **Pictograma ANPC SAL** (250×50 px, link către reclamatiisal.anpc.ro): acum e un
  substitut text în `src/components/site-footer.tsx` — înlocuiește-l cu imaginea oficială de pe anpc.ro.
- **Prețul de referință la reduceri**: prețul tăiat trebuie să fie cel mai mic preț din ultimele
  30 de zile. Acum se afișează prețul „regular” din WooCommerce — urmează un istoric de prețuri.
- **Butonul de retragere** (OUG 18/2026): se implementează odată cu contul de client / comenzile.
- Prețul unitar (RON/kg, RON/l, RON/capsulă) e calculat din numele produsului
  (`src/lib/product-facts.ts`).

## Imagini

Implicit, imaginile se servesc de pe vechiul site (cât e online). După
`npm run migrate -- media --download-media`, setează `NEXT_PUBLIC_MEDIA_SOURCE=local`
ca să fie servite din `public/uploads`. Pentru producție recomand un storage de obiecte (S3 / R2).

## Administrare (`/admin`)

```bash
npm run db:migrate                                   # aplică tabelele noi
npm run admin:create -- diana@innashop.ro "Diana" owner   # creează contul (parola se cere ascuns)
```

Apoi intră pe `/admin/login/`. Roluri: `owner` (tot), `editor` (produse), `orders` (comenzi).
Rulează din nou comanda pentru același e-mail ca să resetezi parola (toate sesiunile se închid).

- **Produse:** listă cu căutare și filtre, adăugare/editare, imagini (convertite automat în WebP,
  max. 1600 px, salvate în `UPLOAD_DIR` și servite la `/media/…`), specificații, SEO.
- **Istoric prețuri:** fiecare schimbare de preț se salvează (`price_history`) — baza pentru
  „cel mai mic preț din ultimele 30 de zile” la reduceri.
- **Coexistența cu WordPress:** un produs salvat o dată în admin nu mai e suprascris de
  `npm run migrate` (raportat ca `skippedEditedInAdmin`). Produsele neatinse se actualizează în continuare.
- Securitate: parole scrypt, sesiuni în baza de date (cookie httpOnly, 14 zile), limitare a
  încercărilor de autentificare, HTML din descrieri curățat (fără scripturi).

## Comenzi utile

```bash
npm run typecheck     # next typegen + tsc
npm run lint
npm run format
npm run db:generate   # după ce modifici src/db/schema.ts → creează migrarea SQL
npm run db:studio     # interfață vizuală pentru baza de date
```

## Structură

```
src/
  app/                 rute Next.js (acasă, /shop, /product-category, pagini catch-all)
  components/          componente React
  db/schema.ts         schema bazei de date (sursa adevărului)
  lib/                 interogări, formatare, URL-uri
  proxy.ts             redirect-uri 301
scripts/migrate/       migrarea din WordPress (un fișier per pas în steps/)
drizzle/               migrări SQL generate
```

## Ce urmează (roadmap)

1. Checkout (coșul există deja, în browser): ramburs + plată cu cardul prin NETOPIA
2. Cont client: autentificare, istoric comenzi, resetare parolă
3. Integrări: **SmartBill** (facturare) și **Colete Online** (AWB / curierat)
4. Admin: produse, comenzi, stocuri
5. Căutare, filtre, sitemap.xml, e-mailuri tranzacționale
6. Lansare: migrare finală, schimbare DNS, revocare chei WordPress

## Facturare (SmartBill)

Facturarea e pregătită complet și pornește singură când completezi în `.env`
`SMARTBILL_EMAIL`, `SMARTBILL_TOKEN`, `SMARTBILL_CIF` și `SMARTBILL_SERIES`.
Până atunci comenzile merg normal, iar în admin apare că facturarea nu e conectată.

- **Când se emite:** plata cu cardul → la confirmarea NETOPIA (`INVOICE_AUTO_CARD=paid`);
  ramburs → când comanda trece în „Finalizată” (`INVOICE_AUTO_COD=completed`, sau `placed` / `off`).
  Se poate emite și manual din pagina comenzii.
- **Ce conține:** produsele cu prețuri cu TVA inclus, transportul ca serviciu, firma cu CUI și
  Reg. Com. dacă clientul a cerut factură pe firmă, mențiunea „Comanda online nr. …” și,
  la card, încasarea. Cotele de TVA vin din clasa de taxă a produsului (`INVOICE_VAT_RATES`;
  numele cotelor trebuie să fie identice cu cele din contul SmartBill).
- **Clientul** primește factura PDF pe e-mail și o poate descărca din pagina comenzii.
- **Erori:** dacă SmartBill refuză (ex. date lipsă), factura apare la „Facturi cu probleme”
  și se poate reîncerca; ruta `/api/cron/facturi/` reîncearcă automat (cron la 15 minute, cu
  `Authorization: Bearer <CRON_SECRET>`). Dacă SmartBill nu răspunde, factura e marcată
  „de verificat” și nu se reemite automat (ca să nu apară dubluri): în admin se caută în
  SmartBill și se leagă sau se marchează ca inexistentă.
- **Stornare** din admin, cu confirmare; după stornare comanda poate primi o factură nouă.
- Comenzile importate din WordPress nu se refacturează (au fost facturate de vechiul plugin).
- Toate apelurile către SmartBill sunt în `src/lib/invoicing/smartbill.ts`. La activare,
  emite o primă factură de test pe o serie de test și verific-o în SmartBill.

## Livrare (AWB)

În pagina comenzii din admin, secțiunea „Livrare (AWB)”: alegi curierul, scrii AWB-ul și,
opțional, linkul de urmărire. Clientul primește e-mail cu AWB-ul (și suma de plată la
ramburs) și vede coletul în pagina comenzii. AWB-urile greșite se pot anula.

Generarea automată prin **Colete Online** se adaugă la conectarea contului
(`COLETE_ONLINE_CLIENT_ID` / `COLETE_ONLINE_CLIENT_SECRET`): AWB-urile create
automat folosesc aceeași secțiune, cu `provider = "coleteonline"`.
