# Deploy JobRadar on Render (free)

This deployment uses the existing Supabase project, existing Gemini/Jooble credentials, and the existing GitHub Actions job-discovery schedule. No database migration is required for Stage 10 itself. Render's free web service can sleep after fifteen idle minutes; a new request wakes it. The free service has limited memory and CPU, so test real CV uploads and PDF editing before relying on it with multiple users.

## 1. Push the latest source to GitHub

Extract the Stage 10 archive into the root of your existing JobRadar repository. Review `git status --short`, then commit the app source, Dockerfile and deployment documentation. Never commit `.env.local`, keys, access tokens, or CVs. The archive contains no environment credentials.

## 2. Create the Render service

1. Sign in at https://dashboard.render.com with GitHub.
2. Choose New > Web Service, connect the private JobRadar repository, and select branch `main`.
3. Service name `jobradar` (or choose an available name), runtime Docker, Dockerfile path `./Dockerfile`, instance plan Free. Leave the Docker command empty. The image starts its own production server on port 10000.
4. Set the health check path to `/api/health` and enable deployment on commits.
5. Add environment variables from the existing `.env.local` using the Environment section. Copy the values directly; never paste the secrets into a chat, commit, or screenshot.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Existing Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Existing Supabase publishable key |
| `SUPABASE_SECRET_KEY` | Current Supabase server secret (or `SUPABASE_SERVICE_ROLE_KEY` if using the legacy key) |
| `GEMINI_API_KEY` | Current Gemini API key |
| `GEMINI_MODEL` | Existing model |
| `GEMINI_FALLBACK_MODEL` | Optional existing fallback model |
| `JOOBLE_EG_API_KEY` | Existing Egypt key |
| `JOOBLE_AE_API_KEY`, `JOOBLE_SA_API_KEY`, `JOOBLE_DE_API_KEY`, `JOOBLE_UK_API_KEY` | Only the regions you have already configured |

Do not copy the old `APP_URL` pointing to Codespaces. Render supplies its permanent `RENDER_EXTERNAL_URL` automatically; JobRadar uses that value as its canonical HTTPS origin. For a future custom domain, set `APP_URL` explicitly to that domain. Do not set `PDF_PYTHON` from your local `.venv-pdf` path: the Docker image installs its own PDF runtime. `NODE_OPTIONS`, `PORT`, and `HOSTNAME` already have suitable defaults in the image.

The two publishable Supabase values are passed to the build; the secret keys are never referenced by the Dockerfile build steps. Start the deployment and copy the exact external HTTPS URL that Render assigns. The example `https://jobradar.onrender.com` is not guaranteed to be available.

## 3. Update Supabase authentication

Open your existing Supabase project > Authentication > URL Configuration. Set Site URL to the actual Render HTTPS URL and add the exact `https://YOUR-SERVICE.onrender.com/auth/confirm` Redirect URL. You can retain your existing Codespaces redirect temporarily for development. Do not change your already-working magic-link email template.

## 4. Verify the real deployment

- `/api/health` returns `{"ok":true}`.
- Unauthenticated access shows the login page; magic link works on desktop and iPhone.
- Existing CVs, saved jobs and chat threads appear.
- New job searches return real listings; Gemini answers general questions; PDF upload and PDF editing work.
- GitHub Actions still runs `job-discovery.yml`. It accesses Supabase directly and does not depend on waking Render.
- Safari: Share > Add to Home Screen to install the existing PWA.

Render Free and Supabase Free have availability limits. Supabase may pause inactive free projects, and Gemini/Jooble may have provider quotas or outages. A permanent URL is not an uptime guarantee.

## Local production regression test

`JOBRADAR_STANDALONE=1 npm run test:all` runs the database, CV, job, discovery, chat, SSR, production HTTP and Python PDF tests using synthetic data. The standalone server and static assets are tested locally. The Docker build additionally tests the installed Python engine. Actual cloud deployment and sign-in require the owner's configured accounts and keys.
