FROM node:20 AS deps
WORKDIR /app
# Puppeteer's Chromium is provided as an OS package in the runner stage, so skip
# the (large) bundled browser download during dependency install.
ENV PUPPETEER_SKIP_DOWNLOAD=true
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

FROM node:20 AS builder
WORKDIR /app
ENV PUPPETEER_SKIP_DOWNLOAD=true
COPY . .
RUN npm ci && npx prisma generate && npm run build

FROM node:20-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
# Chromium + fonts for server-side PDF rendering (invoices / commission invoices).
# fonts-kacst + fonts-noto-core provide Arabic coverage when the web font is offline.
RUN apt-get update && apt-get install -y \
      openssl wget chromium \
      fonts-liberation fonts-noto-core fonts-kacst \
    && rm -rf /var/lib/apt/lists/*
ENV PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/prisma ./prisma
COPY package.json ./
# Drop root: the backend parses untrusted request bodies and renders PDFs with
# a real browser — a compromise must not yield root in the container. The
# official image's `node` user (uid 1000) owns /app so runtime mkdir (uploads)
# and Prisma engine access keep working. NOTE: a pre-existing uploads volume
# created by an older root-running image may need a one-time
# `chown -R 1000:1000` on the host/volume.
RUN mkdir -p /app/uploads && chown -R node:node /app
USER node
EXPOSE 4422
CMD ["node", "dist/src/main.js"]
