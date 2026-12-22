# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Docs (read these first)

- **[`docs/CONTEXT.md`](docs/CONTEXT.md)** — Identidade do projeto, stack, constraints, decisões técnicas, regras de operação do Claude, deploy pattern, diagnóstico e lições aprendidas. **Leia antes de propor qualquer mudança.**
- [Pendências](docs/Features_Roadmap.md) e [histórico de versões](docs/CHANGELOG.md).

> **Atualizar esses dois arquivos** ao final de sessions que mudam features ou decisões técnicas — commitar junto com o PR da feature ou num PR separado de docs.

## UI explanations

User preference: whenever an explanation or instruction is needed in the interface, use a small circled `i` (Lucide `Info`) next to the relevant label. Tapping opens a popup with the information. Avoid adding explanatory lines or paragraphs to the main screen. Keep the trigger accessible by keyboard, with an explicit accessible label; the popup must support closing and returning focus. Use `src/InfoHelp.jsx` for the reusable circled-i trigger and `src/InfoDialog.jsx` for its accessible popup. Keep values, active filter scope, empty states and immediate validation/destructive-action warnings visible; move formulas, methodology, source details and general instructions into the popup. Do not nest the info button inside a card-toggle button.

## Cross-device persistence

Redis, scoped to the authenticated user, is the authoritative store for persistent
user preferences and financial data. New features must synchronize across
devices through authenticated API routes, reuse a route with resource dispatch
when possible, and protect writes that could overwrite a newer device edit.
The server session uses an HttpOnly cookie. UI preferences remain device-local. It must not be the
source of truth for preferences or financial inputs. Document remaining legacy
browser-only state and migrate it when changing its owning feature.

## Deploy Pattern

**Merge direto no main** — não usar PR. O usuário não tem como fazer preview funcional antes do merge (constraint iPhone-only). Workflow:

1. Implementar na branch de feature
2. Build verde confirmado (`npm run build`)
3. **Bump de versão em `package.json`** (ver "Versionamento" abaixo) — sempre, todo deploy
4. `git checkout -B main origin/main` → `git merge --no-ff <branch>` → `git push origin main`
5. Vercel rebuilda automaticamente em ~1-2 min

**Não criar PR** a menos que o usuário peça explicitamente. **Exceção observada (jul/2026):** um push direto no `main` não disparou deploy na Vercel (causa não diagnosticada — possível problema pontual da integração Git do projeto); abrir um PR e mergeá-lo pela UI do GitHub disparou o deploy normalmente. Se um push direto não gerar deployment, tentar via PR antes de investigar mais fundo.

### Versionamento (obrigatório em todo deploy)

O app exibe a versão atual no header, ao lado esquerdo do botão "Refresh all" — formato **`v0.0.0`** (semver), lida de `package.json` em build-time via `vite.config.js` (`define: { __APP_VERSION__ }`). É o mecanismo do usuário pra confirmar visualmente, depois de qualquer deploy, que a versão nova de fato está no ar (sem precisar comparar hash de commit).

**Antes de todo merge/deploy:**
1. Bumpar `"version"` em `package.json` — `npm version patch|minor|major --no-git-tag-version` ou editar direto.
   - **patch** (`1.1.0 → 1.1.1`): bugfix, ajuste visual, refactor sem feature nova.
   - **minor** (`1.1.0 → 1.2.0`): feature nova ou lote de features (padrão da maioria das sessions deste projeto).
   - **major** (`1.x.x → 2.0.0`): mudança estrutural grande — raro, só com decisão explícita do usuário.
2. Incluir o bump no mesmo commit/branch da feature (não precisa de commit separado).
3. Conferir no app após o deploy: o número no header deve bater com o `version` do `package.json` que foi mergeado.

## Commands

```bash
# Local dev (Vite only — no API functions)
npm run dev

# Local dev with Vercel serverless functions
npm run vercel-dev        # requires `vercel` CLI linked to a project

# Build
npm run build

# Tests (Node 24 and the production build)
npm test
npx playwright install chromium
npm run test:ui
```

There is no linter configured.

## Architecture

**Stack:** Vite + React 18 SPA (frontend) + Vercel serverless functions (backend). No framework router — view switching is a single `activeView` state in `App.jsx`. Inline styles and `src/portfolio.css`.

### Frontend (`src/`)

- `main.jsx` — Vite entry, mounts `<App />`
- `App.jsx` — Account shell, positions, synchronization and seven views. `lib/useSession.js` manages the session. `lib/apiClient.js` scopes requests and shares ledger reads.
- `Transactions.jsx` — Standalone transactions log view; receives `auth` + `knownTickers` as props.
- `Performance.jsx` — Portfolio value, price return, income and SPY price comparison. `Planning.jsx` manages reconciliation, income targets, maturities and tax review.

**Holding types** (stored in a versioned Redis record, with support for legacy arrays):
- `type: "auto"` — ticker-backed, price fetched from Finnhub/brapi
- `type: "manual"` — user-entered value or qty×price. `manualMode: "value"` | `"qty_price"`. Cash accounts are manual holdings with `assetClass: "Cash"` and are displayed in a separate section.

**BRA Fixed Income (Tesouro Direto):** there is no viable public price source — brapi's Tesouro endpoint requires a paid plan (403), and the official `tesourodireto.com.br` JSON (410) and Tesouro Transparente CKAN datastore APIs (400, disabled) are gone. So these are **manual** holdings. When `assetClass === "BRA Fixed Income"` (value mode), the amount can be entered in **BRL** (`manualCurrency: "BRL"`, e.g. a Nubank balance) and is converted to USD via a live `usdBrlRate`. The rate comes from `GET /api/price?fx=USDBRL` (cascade: Finnhub forex → open.er-api → Frankfurter), is cached in `localStorage`, and refreshes on load and "Refresh all". Tickers matching `tesouro-*` and the `BRA Fixed Income` class are skipped by the Transactions ticker-resolution check (no price source to validate against).

**Session** — `/api/session` returns account metadata, roles, expiry and a tab context. The browser sends an opaque cookie to same-origin requests. Login credentials are transient.

### Backend (`api/`)

Vercel serverless functions (Node.js ESM). Each file exports a default `async function handler(req, res)`.

| Route | Purpose |
|---|---|
| `api/session.js` | Session bootstrap, sign-in and sign-out |
| `api/holdings.js` | GET/PUT positions, preferences and full account backup/restore |
| `api/transactions.js` | GET/PUT ledger, optionally with atomic queue approval |
| `api/price.js` and `api/index-quote.js` | Quotes, FX and benchmark badge |
| `api/perf-history.js` | Price returns, positions, composition and dated FX |
| `api/users.js` | Administration, invites, revocation and separate confirmed deletion |
| `api/contributions-history.js` | Contribution and valuation records, read alerts and planning |
| `api/dividends.js`, `api/events.js`, `api/split-detect.js` | Income, calendar and split data |
| `api/fidelity-pending.js` | Feed owner sync, staging, review and status |

### Shared libraries (`lib/`)

- `lib/auth.js` — Google ID token verification through `jose`, password fallback and revocable Redis sessions. See [current account boundaries](docs/CONTEXT.md).
- `lib/redis.js` — Singleton `ioredis` client from `REDIS_URL` env.

### Redis key scheme

```
portfolio:email:<sha256(email)[0:16]>:holdings              — holdings JSON
portfolio:email:<sha256(email)[0:16]>:transactions          — transactions JSON
portfolio:email:<sha256(email)[0:16]>:perf-history:vN       — perf cache
portfolio:email:<sha256(email)[0:16]>:contributions-history — contribution capacity snapshots JSON
portfolio:pwd:<sha256(password)[0:16]>:holdings             — password-auth variant
portfolio:allowlist                                         — SET of allowed emails
```

**Cache versioning:** `perf-history` cache includes a version suffix. Bump the version whenever the response shape changes — old cached responses will be ignored automatically.

### Performance algorithm (`api/perf-history.js`)

`computePerformance({ transactions, candles, spyCandles, firstDate, todayDate })` is a pure function (exportable, tested directly). It:
1. Filters transactions to `INCLUDED_CLASSES = { Stocks, BRA Stocks, Alternative, Real Estate }`.
2. Replays transactions day-by-day to track positions.
3. Computes Time-Weighted Return (TWR): daily return = `Σ(prevQty × todayPrice) / Σ(prevQty × yesterdayPrice)`, chained multiplicatively. New buys on day N don't inflate that day's return — only subsequent price appreciation counts.
4. Returns parallel arrays: `dates[]`, `portfolio[]` (TWR % from inception, base=0), `portfolioUSD[]` (absolute USD value), `spy[]` (SPY TWR %).

Price sources for history:
- **US tickers:** Twelve Data primary (`TWELVEDATA_API_KEY` env), Yahoo Finance fallback (no key needed, low concurrency).
- **BRA tickers (B3):** brapi.dev (`BRAPI_API_KEY` env). Pattern: 4 letters + 1–2 digits (e.g. `BBSE3`).
- **FX (BRL→USD):** Frankfurter API.
- **SPY:** Yahoo Finance.
- Portfolio caches include the input digest and market day. See `lib/portfolio-cache.js`.

Price sources for real-time quotes (`api/price.js`):
- **US stocks:** Finnhub (`FINNHUB_API_KEY` env) — quote + company profile.
- **BRA stocks:** brapi.dev — BRL price + USD/BRL FX for conversion.

### Required environment variables

```
REDIS_URL              — Upstash Redis (or any ioredis-compatible URL)
FINNHUB_API_KEY        — real-time US quotes
TWELVEDATA_API_KEY     — historical US price series
BRAPI_API_KEY          — Brazilian B3 prices
GOOGLE_CLIENT_ID       — Google OAuth client ID (server verification)
VITE_GOOGLE_CLIENT_ID  — same public client ID for the browser build
SIMPLEFIN_ACCESS_URL   — optional feed connection
SIMPLEFIN_OWNER_EMAIL  — administrator who owns the connection
POLYGON_API_KEY        — optional dividend data
APP_PASSWORD           — fallback password auth
ALLOWED_EMAILS         — comma-separated list of allowed Google emails
ADMIN_EMAILS           — comma-separated list of admin emails
```

### Design tokens

All components share the same dark-theme palette defined locally as `const T = { bg, card, cardElev, border, … }` and the same font variables `FONT_DISPLAY` (Fraunces), `FONT_BODY` (Manrope), `FONT_MONO` (JetBrains Mono). These are duplicated across files by design — no shared theme file.
