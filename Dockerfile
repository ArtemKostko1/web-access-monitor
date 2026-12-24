# syntax=docker/dockerfile:1
ARG NODE_IMAGE=node:24.24.0-bookworm-slim

FROM ${NODE_IMAGE} AS workspace
WORKDIR /workspace
ENV PNPM_HOME=/pnpm
ENV PATH="/pnpm:$PATH"
RUN npm install --global pnpm@10.28.2 \
    && apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/prisma.config.ts apps/backend/
COPY apps/backend/prisma/ apps/backend/prisma/
COPY apps/backend/src/config/environment.ts apps/backend/src/config/
COPY apps/frontend/package.json apps/frontend/
RUN --mount=type=cache,id=web-access-monitor-pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile

COPY . .

FROM workspace AS backend-dev
CMD ["pnpm", "--filter", "backend", "dev"]

FROM workspace AS frontend-dev
CMD ["pnpm", "--filter", "frontend", "dev"]

FROM workspace AS backend-build
RUN --mount=type=cache,id=web-access-monitor-pnpm,target=/pnpm/store \
    pnpm exec turbo run build --filter=backend \
    && pnpm --filter backend --prod deploy --legacy /deploy/backend

FROM workspace AS frontend-build
RUN pnpm exec turbo run build --filter=frontend

FROM ${NODE_IMAGE} AS backend-production
WORKDIR /app/apps/backend
ENV NODE_ENV=production
COPY --from=backend-build --chown=node:node /deploy/backend/ ./
USER node
CMD ["node", "dist/main.js"]

FROM nginx:1.30-alpine AS frontend-production
COPY apps/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=frontend-build /workspace/apps/frontend/dist/ /usr/share/nginx/html/
