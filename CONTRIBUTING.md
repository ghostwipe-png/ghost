# Contributing to Ghost

Thank you for contributing to **Ghost** (`ghost-platform`), a TypeScript + Hono edge platform on Cloudflare Workers, D1, and KV.

## Local Setup

1. Install dependencies:
   ```bash
   pnpm install --frozen-lockfile

   Build Tailwind CSS and run local D1 migrations:
   ```

Bash
pnpm run css:build
pnpm run db:migrate
Start the local worker:

Bash
pnpm run dev
Verification Checks
Before opening a pull request or pushing changes, ensure all checks pass:

Bash
pnpm run css:build
pnpm run typecheck
pnpm run lint
pnpm run format:check
pnpm run test
