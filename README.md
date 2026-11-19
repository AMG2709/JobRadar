# JobRadar · Stage 2

The complete, runnable UI foundation for the private Ahmed/Fatma career workspace.

## Run this stage

This version uses no credentials and contains no actual CV, account or job data. Do not enter private information yet. Authentication and live data are connected in subsequent stages.

Requirements: Node.js 22 or newer. GitHub Codespaces needs no laptop installation.

```bash
npm ci
npx next telemetry disable
npm run dev -- --hostname 0.0.0.0
```

Open port 3000 in the Codespaces **Ports** panel and keep its visibility **Private**. For production-mode checks:

```bash
npm run typecheck
npm run lint
npm run build
npm run test:http
npm run start -- --hostname 0.0.0.0
```

## Stage 2 features

- App Router route group with a responsive dashboard and five supporting screens.
- Dark/light/system preference stored locally, with Geist Sans and Mono fonts.
- Collapsible desktop navigation; mobile bottom navigation and Ask AI button.
- Ctrl/Cmd+K command palette, native modal focus handling and responsive bottom sheet.
- Jobs list/board layout, reversible filtering, empty/error/loading states.
- PWA manifest, raster and SVG icons, privacy-safe offline fallback.
- Nonce-based CSP, noindex/robots, no caching of workspace pages or private content.

## Files

- `app/layout.tsx`: document metadata, font and theme providers.
- `app/(workspace)/layout.tsx`: workspace layout boundary for the next authentication stage.
- `app/(workspace)/...`: dashboard, jobs, CV/ATS, assistant, suggested jobs and settings.
- `app/globals.css`: reusable design tokens, light/dark/mobile styling.
- `components/`: interactive shell, command palette, providers and screens.
- `lib/navigation.ts`: central navigation definitions.
- `proxy.ts`: per-request CSP and private/no-store cache policy.
- `next.config.ts`: security headers.
- `public/`: privacy-safe service worker and install icons.
- `.env.example`: names of required variables for the eventual connected app; no credentials included.
- `supabase/migrations/001_jobradar_schema.sql` and `supabase/tests/002_jobradar_security_tests.sql`: previously installed Stage 1 scripts, included for reproducibility. Do not rerun the migration on your configured project.
- `scripts/test-http.mjs`: production HTTP and CSP regression test.

## Important security boundary

Preview mode is not authentication. Do not deploy this stage as a real data-connected service. No secrets are needed or included. Stage 3 adds server session checks, allowlist verification and magic-link login. Stage 1's schema must already be installed before those features use the database.
