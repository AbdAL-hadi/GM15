# THETIA Admin API

NestJS + MongoDB API for admin authentication and product catalog endpoints. The storefront and admin product editor use this API when the frontend explicitly sets `VITE_CATALOG_SOURCE=api`; otherwise they continue using the local catalog. There is no automatic seed or browser-data import. Orders, inventory and the customer demo account remain in frontend local storage.

## Setup

- Node.js 20.19+ and npm.
- Copy backend/.env.example to backend/.env, and fill MONGODB_URI for the intended development database locally.
- Set SESSION_SECRET to a unique random value of at least 32 characters. No fallback is used with MongoDB.
- FRONTEND_ORIGIN must be the exact frontend origin, initially http://localhost:5173. PORT defaults to 3001; SESSION_TTL_HOURS defaults to 8 (allowed 1–168).
- The frontend reads VITE_ADMIN_API_URL from its root .env if needed; the local default is http://localhost:3001. This contains an API address only. Use the same hostname for frontend and API in local development so SameSite cookies work.

Generate a local secret without printing it:

    $s = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
    (Get-Content .env) -replace '^SESSION_SECRET=.*$', "SESSION_SECRET=$s" | Set-Content .env
    Remove-Variable s

Inside backend/, install and create the first admin in an interactive terminal:

    npm ci
    npm run build
    npm run admin:create

The command requests name, email, password and confirmation; password input is masked. It requires at least 12 characters and refuses duplicate emails regardless of case. No default account, public registration endpoint or customer promotion is created. It creates the admin_users collection and its unique normalized-email index.

## Run

Inside backend/:

    npm run dev

Separately from the project root:

    npm ci
    npm run dev

Production: run npm run build then npm run start:prod in backend/. Development binds to 127.0.0.1. Production binds to all interfaces and needs HTTPS via a trusted reverse proxy, NODE_ENV=production, an HTTPS FRONTEND_ORIGIN, and a secure session secret. The proxy must forward the HTTPS scheme for Secure cookies.

- GET /api/v1/health: 200 even without MongoDB.
- GET /api/v1/ready: MongoDB ping, 200 if connected and 503 otherwise.
- GET /api/v1/auth/csrf: obtains a CSRF token and pre-session cookie.
- POST /api/v1/auth/login: JSON email/password plus X-CSRF-Token; rotates session ID.
- GET /api/v1/auth/me: safe current admin, or 401.
- POST /api/v1/auth/logout: X-CSRF-Token, destroys server session and clears cookie. Repeating after logout returns 401.

The frontend admin requests send credentials: include. CORS accepts only FRONTEND_ORIGIN with credentials. Protected API routes require an active admin session by default unless explicitly marked public. Unsafe methods require a session-bound CSRF token. Session IDs are stored in HttpOnly, SameSite=Lax cookies (Secure under HTTPS production); session documents live in admin_sessions with a TTL index. The server checks current account status and role on protected requests. Login limits are 20 attempts per IP and 8 per normalized email per 15 minutes, in process memory. Multiple server instances need a shared limiter store.

## Product API and reviewed local transfer

- Public: `GET /api/v1/products` and `GET /api/v1/products/:slug`. Only published products appear; the response contains no revision, status or database identifiers. These endpoints do not claim stock availability.
- Admin: `GET/POST /api/v1/admin/products`, `GET/PATCH /api/v1/admin/products/:id`, `POST /api/v1/admin/products/import`, and `POST /api/v1/admin/products/:id/{publish,unpublish,archive,restore}`. They require an active admin session; writes require the existing `X-CSRF-Token` header. Import accepts validated domain fields only, preserves explicit product/option/note IDs, and checks ID, slug and normalized SKU conflicts at write time.
- Lists accept `search`, `kind`, `page` (from 1), `limit` (1–100, default 20) and `sort` (`newest`, `oldest`, `updated`, `nameAr`, `nameEn`). Admin lists also accept `status`. Responses contain `items`, filtered `total`, `page`, `limit`.
- Create always produces a draft. `id` and `slug` can be sent for migration compatibility; otherwise stable identifiers are generated. The existing product slug cannot be patched. PATCH and status actions require the last read integer `revision` in the JSON body. A stale revision returns 409. Publication requires a primary image and an enabled default option. Archive has no deletion; restore returns to draft.
- Prices are integer agorot (`priceMinor`, `compareAtMinor`) in `ILS`; see [PRODUCT_API_MAPPING.md](PRODUCT_API_MAPPING.md) for the frontend conversion and all existing fields. Gallery URLs must be permanent HTTPS or root-relative references; local IndexedDB/blob images need a future upload stage.
- Index creation is **explicit**: after `npm run build`, run `npm run products:indexes` only against the intended database. It first reports conflicting IDs, slugs or nonempty SKUs without changing them, then creates/verifies unique product ID, slug and normalized SKU indexes plus the browse index. It does not drop collections or indexes, seed products, or alter browser data. Run it before concurrent writes. The app itself has `autoIndex: false`.

The frontend transfer tool is inside `/admin/products`. Download the complete local ZIP backup before previewing and explicitly importing. Preview labels each row new, unchanged, conflicting or invalid. A local IndexedDB/blob image cannot become a shared URL: the affected product stays pending, with its original image in the backup/browser. The import endpoint never overwrites an existing product or deletes server-only products. Re-preview after a conflict or uncertain response. Existing Atlas documents created before the normalized `skuKeys` field are checked by the service and preflight; the new index covers documents once they have that field. Review legacy documents before relying on concurrent SKU writes against them.

## Checks and limits

    npm run typecheck
    npm run lint
    npm test
    npm run build

npm test starts an isolated temporary MongoDB and may download a local test binary on first run. It does not clean or write the team's Atlas database. Browser QA: run node scripts/qa-admin-auth.mjs from the project root with the frontend already running; it uses another isolated MongoDB.

Authentication protects admin product routes. In API mode, published products and admin product edits are shared through the configured database; local inventory, orders and customer demo data are still browser-specific. The isolated browser test proves sharing between two contexts against a temporary MongoDB, not across two physical devices or Atlas. Index creation against Atlas was separately verified; no catalog import was run there. Future order and inventory operations need a MongoDB deployment supporting transactions.
