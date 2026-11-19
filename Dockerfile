FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Only publishable values may be used at build time. Server credentials remain runtime-only.
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ENV NEXT_TELEMETRY_DISABLED=1 JOBRADAR_STANDALONE=1
RUN npm run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv ca-certificates && rm -rf /var/lib/apt/lists/*
COPY requirements-pdf.txt ./
RUN python3 -m venv /opt/jobradar-pdf && /opt/jobradar-pdf/bin/pip install --no-cache-dir -r requirements-pdf.txt
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/scripts/tailor_pdf.py /app/scripts/test-tailor-pdf.py ./scripts/
RUN /opt/jobradar-pdf/bin/python scripts/test-tailor-pdf.py && mkdir -p .next/cache && chown -R node:node .next
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=10000 PDF_PYTHON=/opt/jobradar-pdf/bin/python NODE_OPTIONS="--dns-result-order=ipv4first --max-old-space-size=256"
USER node
EXPOSE 10000
CMD ["node","server.js"]
