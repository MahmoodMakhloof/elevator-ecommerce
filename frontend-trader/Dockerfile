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

EXPOSE 3000

CMD ["npm", "run", "dev"]

FROM node:22.23.3-alpine3.24 AS builder
WORKDIR /app

ARG NEXT_PUBLIC_API_URL

ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
# Error reporting (lib/monitoring.ts): inlined at build time like every
# NEXT_PUBLIC_* value; empty leaves it off. See docs/MONITORING.md.
ARG NEXT_PUBLIC_SENTRY_DSN=""
ARG NEXT_PUBLIC_SENTRY_ENVIRONMENT=""
ARG NEXT_PUBLIC_SENTRY_RELEASE=""
ENV NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN
ENV NEXT_PUBLIC_SENTRY_ENVIRONMENT=$NEXT_PUBLIC_SENTRY_ENVIRONMENT
ENV NEXT_PUBLIC_SENTRY_RELEASE=$NEXT_PUBLIC_SENTRY_RELEASE

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

FROM node:22.23.3-alpine3.24 AS runner
WORKDIR /app

ENV NODE_ENV=production
LABEL frontend.type="trader" frontend.name="Supplier/Trader Portal"

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

CMD ["node", "server.js"]
