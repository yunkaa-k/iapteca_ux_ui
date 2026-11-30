FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
RUN npm install --global pnpm@12.18.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM dependencies AS builder
ENV NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN pnpm build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/scripts/seed-local-catalog.mjs /app/scripts/seed-local-bundles.mjs /app/scripts/catalog-categories.json /app/scripts/catalog-prescriptions.json ./scripts/
COPY --from=builder --chown=node:node /app/scripts/seed-status-account.mjs ./scripts/
COPY --from=builder --chown=node:node /app/src/lib/data/catalog-facts.json ./src/lib/data/catalog-facts.json
RUN node --check scripts/seed-local-catalog.mjs \
    && node --check scripts/seed-local-bundles.mjs \
    && node --check scripts/seed-status-account.mjs \
    && node -e "require.resolve('mongoose'); require.resolve('bcrypt')"
USER node
EXPOSE 3000
CMD ["node", "server.js"]
