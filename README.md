# JobRadar · Stage 3

Private Ahmed/Fatma career workspace with real magic-link authentication and onboarding.

## Run this stage

Install only the new migration `supabase/migrations/003_jobradar_auth.sql` in Supabase SQL Editor. Disable public signups and anonymous sign-in, keep email login enabled, configure custom SMTP, and paste `supabase/templates/magic-link.html` into the Magic Link email template. Copy .env.example to .env.local only if it does not exist; configure the Supabase URL, publishable key, server secret key and APP_URL (the private HTTPS Codespaces preview origin). Add APP_URL/auth/confirm to the allowed redirect URLs in Supabase, and set Site URL to APP_URL. Run `npm run provision:users` before requesting sign-in links. Never commit .env.local.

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

Stage 3 enforces server session and live database membership checks. Stage 1's schema must already be installed. CV and AI screens remain feature previews until their respective stages. Keep the Codespaces port private. Run npm run test:http after building; tests deliberately use no live credentials. Verify actual email delivery, onboarding persistence and logout in your own Supabase project.
