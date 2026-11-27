# Single-service Render deployment

This repository builds React at the root and runs one NestJS web service from `backend/`. Deployment does **not** seed or delete Atlas data. The Free plan is suitable for a preview or hobby deployment, not a guaranteed production service: Render can spin it down after inactivity and restart it. [Render Free plan](https://render.com/docs/free).

## Render Dashboard settings

| Setting | Value |
| --- | --- |
| Repository / branch | `AbdAL-hadi/GM15` / `main` |
| Service type / plan | Web Service, Node, Free |
| Root Directory | repository root (leave blank) |
| Build Command | `npm ci --include=dev && npm run build && cd backend && npm ci --include=dev && npm run build` |
| Start Command | `cd backend && npm run start:prod` |
| Health Check Path | `/api/v1/health` |
| Node version | `24.14.1` via `NODE_VERSION` and `.node-version` |

The `--include=dev` flags are necessary because Render already sets `NODE_ENV=production` during build, while Vite and TypeScript are dev dependencies. The start command launches only NestJS. NestJS serves the root `dist/` files and returns `index.html` for frontend routes; `/api/v1/**` is reserved for the API and retains API 404s.

| Runtime environment variable | Required value |
| --- | --- |
| `NODE_ENV` | `production` |
| `FRONTEND_ORIGIN` | exact actual HTTPS service origin, e.g. `https://zatia.onrender.com` if that is the final URL; no trailing path |
| `MONGODB_URI` | existing Atlas development/application database URI, set privately in Render |
| `SESSION_SECRET` | existing strong secret (at least 32 characters), set privately in Render |
| `SESSION_TTL_HOURS` | `8` |
| `PORT` | leave to Render; the app reads its assigned value |

Remove `VITE_ADMIN_API_URL` and `VITE_CATALOG_SOURCE` from the Render environment. The production frontend always uses same-origin `/api/v1` and the API catalog. Local Vite development still supports both `VITE_*` settings. No MongoDB or session secret belongs in a `VITE_*` variable.

## Atlas and first login

In Atlas Network Access, allowlist the service's actual outbound CIDR ranges shown under **Render service → Connect → Outbound**. [Render outbound ranges](https://render.com/docs/outbound-ip-addresses). Restrict access to those ranges where possible; review Atlas and Render network settings if `/api/v1/ready` remains 503. `/api/v1/health` checks the process, while `/api/v1/ready` pings Atlas. The health path deliberately does not require Atlas so a temporary database outage does not misreport the process as absent.

Existing `admin_users` and `admin_sessions` stay in Atlas. No default admin account is created on deploy. If the chosen database has no admin, use `cd backend && npm run admin:create` from a trusted interactive environment configured for that **same database**; never put credentials in build commands, code or browser variables. The current sign-in remains Argon2 plus MongoDB-backed sessions, CSRF and secure HttpOnly cookies behind Render's HTTPS proxy.

## Images and data limits

Current product gallery references are HTTPS URLs or root-relative assets committed under `public/`. Vite copies committed `public/` assets into `dist/`, and the single service serves them. The backend does **not** provide a shared image upload service. Photos saved only in a browser's IndexedDB are not available to other devices or Render; keep those products pending until persistent shared image storage is implemented. Do not copy uploads into Render's ephemeral filesystem. Verify that any third-party HTTPS image host permits production use and remains available. Inventory, orders, quiz attempts and the customer demo account remain browser-local; only API products and admin sessions are shared.

## Deploy and rollback

1. Confirm `main` has the desired code and the Render service URL. Adjust `FRONTEND_ORIGIN` to that exact HTTPS origin before deploy. Keep Atlas backup and original local-catalog ZIP separately.
2. Apply the `render.yaml` Blueprint or set the table values on the existing service. Do not create a second web service. Deploy `main`.
3. Check `/api/v1/health` (200), `/api/v1/ready` (200), `/api/v1/auth/me` (401 without a session), `/`, `/admin`, a direct product route and browser refresh. Sign in and check product list, storefront image URLs and a product option. Do not use a write test against shared Atlas unless it is a separately identified test record.
4. For rollback, select the previous successful deployment in Render or redeploy the previous known-good commit. Do not reset Atlas or restore browser-local data automatically. A code rollback cannot undo later database writes; review schema compatibility before rollback.

**Deployment blocker:** no persistent shared upload path exists for browser-local product photos. The current externally hosted/static gallery works only for products whose URLs remain accessible. Atlas connectivity, the real Render URL, cookie behavior behind Render's proxy and 512 MB runtime headroom must be checked on the deployed service; local tests cannot prove them.
