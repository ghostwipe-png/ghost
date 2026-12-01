# Ghost

Ghost is an edge-native developer project discovery platform and Creator Studio built on **Cloudflare Workers**, **Hono**, **D1 (SQLite)**, **KV**, and **Tailwind CSS**. Creators can publish and manage projects, connect and sync GitHub repositories, import or batch-publish repos, manage API keys, and interact with projects through likes, bookmarks, reviews, and moderation tools.

## Tech Stack

- **Runtime & Edge:** Cloudflare Workers
- **Web Framework:** Hono (JSX SSR pages + REST API under `/api/v1`)
- **Database & Storage:** Cloudflare D1 (SQLite + FTS) and Cloudflare KV
- **Styling & UI:** Tailwind CSS + HTMX
- **Tooling:** TypeScript, `pnpm`, Wrangler

## Key Features

- **Public Explore & Project Pages:** Browse projects (`/` and `/projects`), search via FTS, filter by category/tag/sort, view Markdown-rendered project details, and interact via likes, bookmarks, ratings/reviews, and reports.
- **Creator Studio (`/studio`, `/studio/new`):** Create, edit, publish, soft-delete, and restore projects with version tracking (`project_versions`) and rank score calculation.
- **GitHub Repository Sync & Import:** Connect GitHub accounts, fetch/refresh repositories with KV caching and fallback resilience, preview repository metadata, and import single or batch repositories (`/api/v1/projects/import-github` and `/api/v1/projects/import-github/batch`).
- **Authentication & Security:** Session-based auth (HTTP-only cookies with `No-Store` logout cleanup and BFCache protection), email verification and password reset flows (`/login`, `/signup`, `/reset-password`), optional Google OAuth, API keys (`/settings/keys`), rate limiting, and CSRF/Turnstile protections.
- **Automation & Integrations:** OpenAPI 3.1 spec (`/api/v1/openapi.json`), sitemap (`/sitemap.xml`), and optional webhook event delivery.

## Project Structure

```text
src/
├── auth/               # Session management, password hashing, tokens, API keys
├── config/             # Constants and feature flags
├── db/                 # D1 client, SQL queries (users, sessions, projects, etc.)
├── lib/                # Crypto, errors, IP hashing, slugify, time, URLs, validators
├── middleware/         # Auth, rate limiting, Turnstile, etc.
├── routes/
│   ├── api/v1/         # REST API routes (auth, projects, github-repos, keys, etc.)
│   └── pages/          # SSR HTML routes (explore, studio, auth pages, etc.)
├── services/           # Markdown, ranking, GitHub import, email, webhooks
├── types/              # Shared TypeScript interfaces and DTOs
└── ui/components/      # Layout, modals, toasts, and UI components
public/                 # Compiled CSS (styles.css) and client scripts (app.js)

Local Development & Commands
Run commands from the project root (C:\dev\ghost / repository root) using pnpm and wrangler:

# Install dependencies
pnpm install

# Typecheck
pnpm run typecheck

# Build Tailwind CSS
pnpm run css:build

# Run D1 database migrations (local)
npx wrangler d1 migrations apply DB

# Run D1 database migrations (remote)
npx wrangler d1 migrations apply DB --remote

# Deploy to Cloudflare Workers
npx wrangler deploy

# Tail live Worker logs
npx wrangler tail --format pretty

Environment & Cloudflare Bindings
Configure your bindings and secrets in wrangler.toml / Cloudflare dashboard:

D1 Binding: DB

KV Binding: KV (used for caching, rate limits, GitHub repo/connection state, etc.)

Secrets / Vars: GITHUB_TOKEN, IP_HASH_SALT, ENVIRONMENT, and any OAuth / Turnstile / email / queue bindings required by your environment config.

CI / CD
GitHub Actions workflows under .github/workflows/ can run pnpm run typecheck and pnpm run css:build on pushes/PRs and deploy via Wrangler on main using CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID repository secrets.

License
Check the repository license file for distribution and usage terms.

```
