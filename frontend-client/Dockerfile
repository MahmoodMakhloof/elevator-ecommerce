FROM node:22.23.3-alpine3.24 AS deps
WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

FROM node:22.23.3-alpine3.24 AS development
WORKDIR /app

ENV NODE_ENV=development

COPY package*.json ./
RUN npm ci

COPY . .

EXPOSE 3004

CMD ["npm", "run", "dev"]

FROM node:22.23.3-alpine3.24 AS builder
WORKDIR /app

ARG NEXT_PUBLIC_API_URL
# Analytics / verification ids are inlined at build time, so they must be
# build args — setting them on the running container does nothing. All are
# optional; empty values leave analytics off (see lib/analytics/config.ts).
ARG NEXT_PUBLIC_GA4_MEASUREMENT_ID=""
ARG NEXT_PUBLIC_GTM_ID=""
ARG NEXT_PUBLIC_CLARITY_PROJECT_ID=""
ARG NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=""
ARG NEXT_PUBLIC_BING_SITE_VERIFICATION=""
ARG NEXT_PUBLIC_META_PIXEL_ID=""

ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
# Error reporting (lib/monitoring.ts): inlined at build time like every
# NEXT_PUBLIC_* value; empty leaves it off. See docs/MONITORING.md.
ARG NEXT_PUBLIC_SENTRY_DSN=""
ARG NEXT_PUBLIC_SENTRY_ENVIRONMENT=""
ARG NEXT_PUBLIC_SENTRY_RELEASE=""
ENV NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN
ENV NEXT_PUBLIC_SENTRY_ENVIRONMENT=$NEXT_PUBLIC_SENTRY_ENVIRONMENT
ENV NEXT_PUBLIC_SENTRY_RELEASE=$NEXT_PUBLIC_SENTRY_RELEASE
ENV NEXT_PUBLIC_GA4_MEASUREMENT_ID=$NEXT_PUBLIC_GA4_MEASUREMENT_ID
ENV NEXT_PUBLIC_META_PIXEL_ID=$NEXT_PUBLIC_META_PIXEL_ID
ENV NEXT_PUBLIC_GTM_ID=$NEXT_PUBLIC_GTM_ID
ENV NEXT_PUBLIC_CLARITY_PROJECT_ID=$NEXT_PUBLIC_CLARITY_PROJECT_ID
ENV NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION=$NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
ENV NEXT_PUBLIC_BING_SITE_VERIFICATION=$NEXT_PUBLIC_BING_SITE_VERIFICATION

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22.23.3-alpine3.24 AS runner
WORKDIR /app

ENV NODE_ENV=production
LABEL frontend.type="client" frontend.name="Customer Shopping Interface"

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# sharp powers next/image optimisation, which the app now has enabled.
# Next loads it dynamically at request time, so file tracing does NOT pull it
# into .next/standalone even when it is an explicit dependency (verified: no
# node_modules/sharp in the standalone output). Without these copies the
# optimiser degrades or fails in production while everything looks fine in a
# local dev run, which is exactly how this would have slipped through.
#
# Copied from the builder rather than re-installed: same node:22 alpine base,
# so the platform-specific binaries in @img/ already match, and it needs no
# network at runtime-stage build.
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/sharp ./node_modules/sharp
COPY --from=builder --chown=nextjs:nodejs /app/node_modules/@img ./node_modules/@img

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
