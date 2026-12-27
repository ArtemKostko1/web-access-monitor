# Backend instructions

Scope implementation changes to `apps/backend/`. Before implementing or reviewing backend code or tests, follow the file structure and test placement in the [backend guide](../../docs/technology/backend.md). Consult [architecture](../../docs/architecture.md) for component boundaries. For schema changes, follow [migration rules](../../docs/rules/migration.md).

- Organize feature modules under `src/modules/` and register them through NestJS modules.
- Inject `DatabaseService` for database access. Keep generated Prisma files out of source control.
- Read scripts from `package.json` for the available component commands. Report any checks that could not run.

## OpenAPI

- Before implementing business logic, inspect the existing [OpenAPI JSON](../../docs/swagger/openapi.json) and [YAML](../../docs/swagger/openapi.yaml). Use the existing API contracts when making implementation decisions.
- When adding or changing endpoints, DTOs, permissions or responses, update Swagger decorators and regenerate both files with `pnpm --filter backend swagger:generate` from the repository root. Review the generated diff.
- The running API exposes [Swagger UI](http://127.0.0.1:3000/api/swagger) and [OpenAPI JSON](http://127.0.0.1:3000/api/swagger-json).
