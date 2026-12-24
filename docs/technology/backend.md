# Backend guide

NestJS runs the REST API under the `/api` prefix. Put feature modules in `src/modules/` and register their dependencies through NestJS. Keep transport validation at the API boundary and business rules in services.

Prisma uses the PostgreSQL adapter through `DatabaseService`. Inject this service where database access is needed. Edit `prisma/schema.prisma` and regenerate the client with `pnpm --filter backend db:generate` from the repository root. Generated files live under `src/generated/prisma/` and are ignored by Git.

Backend scripts are defined in `apps/backend/package.json`. Database schema changes follow the [migration rules](../rules/migration.md).
