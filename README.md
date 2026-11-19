# JobRadar · Stage 7

## Stage 7: reviewed PDF tailoring (Codespaces / Python-enabled server)

Install the private local PDF engine with `python3 -m venv .venv-pdf`, then `.venv-pdf/bin/pip install -r requirements-pdf.txt`. Start with `PDF_PYTHON="$PWD/.venv-pdf/bin/python" NODE_OPTIONS=--dns-result-order=ipv4first npm run dev`.
No SQL migration or new API keys. Run ATS review or Analyze fit and Create application kit, select individual edits, confirm accuracy, generate a preview and download a separate PDF. The original stays unchanged. The PDF engine never sends the original file to an AI provider; only the existing approved excerpt is used for AI suggestions. The engine rejects ambiguous lines, unsupported fonts, overflow, text-order changes and visual changes outside the selected area. Some PDFs or edits cannot be edited safely; use the editable source document for those. This engine needs Python on the server and is not yet configured for serverless hosting. `python scripts/test-tailor-pdf.py` checks a synthetic document.

## Stage 6: live job discovery

1. Extract the patch into your existing Codespace; keep .env.local private and unchanged.
2. Run supabase/migrations/006_jobradar_discovery.sql in Supabase SQL Editor.
3. Put your regional Jooble API key in .env.local as JOOBLE_EG_API_KEY. Other regional keys are optional (AE, SA, DE, UK). Each country requires its own key.
4. Restart dev; open Suggested jobs and click Search Now. Search uses your saved target titles and ranks actual provider results against target title and approved CV keywords locally. Jooble returns snippets, not verified complete postings. Open the employer listing before applying.
5. To enable the 12-hour schedule, push .github/workflows/job-discovery.yml and the Stage 6 files to the private GitHub repo's default branch. Under Settings > Secrets and variables > Actions, configure NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, and JOOBLE_EG_API_KEY as repository secrets. Optionally add the other regional keys. Never paste secrets into source code or logs. Run the workflow manually once from Actions, then the schedule runs even if Codespaces is stopped. GitHub scheduling can be delayed.
6. Search attempts are limited to once per member per six hours; up to six role queries per configured market per run. Results stay private, upsert by owner and canonical URL, and show recent provider updates. Saving to the shared job pool is an explicit action. No automatic applications or email guesses.

Tests: npm run test:discovery, npm run typecheck, npm run lint, npm run test:db.

## Upgrade from Stage 4

1. Stop the running dev server (Ctrl+C); extract Stage 5 into the existing Codespace. Never overwrite `.env.local`, and never share screenshots of it.
2. Run `npm ci`.
3. Run only `supabase/migrations/005_jobradar_jobs.sql` in the Supabase SQL Editor; then run `supabase/tests/005_jobradar_jobs_tests.sql` in a separate query. Test rows roll back automatically. Do not rerun earlier migrations.
4. `npm run dev`. Open Jobs, Add job, paste a public job posting; optionally extract details with Gemini. Review exact fields, especially emails and salaries, before saving. You can save manually without AI. Supported public job sites are fetched best-effort without credentials, redirects, or private network access; paste text if unavailable. Crop screenshots to the posting and approve sharing only non-private content with Google's free tier. Images are resized and never stored.
5. On a saved job select Analyze fit, then Create application kit. Approve non-identifying CV lines beforehand. Identical analysis/kit inputs are cached; changing CV or preferences creates a new version. Only voluntary recommendation badges and application statuses are shared. Notes, analysis, and email drafts are private. Never send a draft without reviewing it.
6. Mark applied, verify the date, then Undo (clears the applied date). Test the shared status from the other account and verify private notes/analysis are absent. Try list/board and filters on mobile.

Run `npm run test:jobs`, `npm run test:db`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:http`. No paid services are required. Local tests use synthetic CV and job data. Real Gemini API and Storage testing requires your configured accounts. Link extraction and AI estimates are best-effort; Stage 6 adds scheduled job discovery. The shared pool is capped at 500 jobs to bound free-tier storage and listing payloads.

Private Ahmed/Fatma career workspace with magic-link authentication, onboarding, private CV upload and an evidence-based ATS review.

## Upgrade from Stage 3

1. Extract Stage 4 into the existing Codespace. Do not overwrite the private .env.local file.
2. Run `npm ci`.
3. In Supabase SQL Editor run only `supabase/migrations/004_jobradar_cv.sql` in a new query. Run `supabase/tests/004_jobradar_cv_tests.sql` in a separate query; all synthetic fixtures roll back. Do not rerun earlier migrations.
4. Create a free-tier Gemini API key in Google AI Studio. Keep billing disabled. Add it after GEMINI_API_KEY= in the existing .env.local. Set GEMINI_MODEL=gemini-3.5-flash-lite. Never show or commit the key.
5. Run `npm run dev`, sign in and open CV & ATS. Upload a selectable-text PDF (5 MiB max, 30 pages max; scans/password-protected PDFs are not supported). Your original stays unchanged in private Supabase Storage.
6. Review extracted text, select only non-identifying professional lines and explicitly approve. The free Gemini tier may use submitted content to improve Google products. Never select personal or confidential information. The original PDF and unapproved text are never sent to Google.
7. Run ATS review. Scores are estimates based only on approved lines and target preferences. Previously completed unchanged reviews are cached. Rate-limited reviews queue durably; retry when the timer ends. No background scheduler or paid worker is required.

### Stage 4 tests

```bash
npm run typecheck
npm run lint
npm run test:cv
npm run test:db
npm run build
npm run test:http
```

Database tests use ephemeral local PostgreSQL with simulated Supabase Auth/Storage metadata; real Storage HTTP and real Gemini API are verified by the owner's live smoke test. The CV screen provides original download, line selection/approval, revocation, review caching, and confirmed per-CV deletion. Do not rerun Stage 1's older grant assertions against Stage 4: the newer migration intentionally tightens write grants.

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
