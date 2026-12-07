FROM node:24.23.0-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 TURBO_TELEMETRY_DISABLED=1

FROM base AS workspace
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
RUN npm install --global --no-audit --no-fund "$(node -p 'require("./package.json").packageManager')"
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/tsconfig/package.json packages/tsconfig/package.json

FROM workspace AS build
RUN pnpm install --frozen-lockfile
COPY apps apps
COPY packages packages
COPY turbo.json ./
RUN pnpm build

FROM workspace AS api-deps
RUN pnpm --filter @people-of-pune/api... install --prod --frozen-lockfile

FROM workspace AS web-deps
RUN pnpm --filter @people-of-pune/web... install --prod --frozen-lockfile

FROM base AS api
ENV NODE_ENV=production API_HOST=0.0.0.0 API_PORT=3001
COPY --from=api-deps /app/ ./
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/packages/contracts/dist packages/contracts/dist
COPY packages/contracts/openapi.json packages/contracts/openapi.json
USER node
EXPOSE 3001
CMD ["node", "apps/api/dist/main.js"]

FROM base AS web
ENV NODE_ENV=production PORT=3000
COPY --from=web-deps /app/ ./
COPY --from=build --chown=node:node /app/apps/web/.next apps/web/.next
WORKDIR /app/apps/web
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0"]
