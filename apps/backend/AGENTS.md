# Backend instructions

Scope implementation changes to `apps/backend/`. Read [architecture](../../docs/architecture.md) and [backend guide](../../docs/technology/backend.md) when changing module boundaries or database access. For schema changes, follow [migration rules](../../docs/rules/migration.md).

- Organize feature modules under `src/modules/` and register them through NestJS modules.
- Inject `DatabaseService` for database access. Keep generated Prisma files out of source control.
- Read scripts from `package.json` for the available component commands. Report any checks that could not run.
