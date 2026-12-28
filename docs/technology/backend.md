# Backend guide

NestJS runs the REST API under the `/api` prefix. Put feature modules in `src/modules/` and register their dependencies through NestJS. Keep transport validation at the API boundary and business rules in services.

Prisma uses the PostgreSQL adapter through `DatabaseService`. Inject this service where database access is needed. Edit `prisma/schema.prisma` and regenerate the client with `pnpm --filter backend db:generate` from the repository root. Generated files live under `src/generated/prisma/` and are ignored by Git.

## File structure

- Keep each feature in `src/modules/<feature>/`, with its NestJS module, controllers and services; put DTOs in that feature's `dto/` directory. Add only the files needed by the feature.
- Keep authentication-specific guards, strategies and types under `src/modules/auth/`. Keep shared decorators, guards, filters, interceptors, pipes, types, utilities and configuration under `src/common/` as needed.
- Keep the Prisma schema and migrations in the root `prisma/` directory and the NestJS database provider in `src/modules/prisma/`.

## Tests and review

- Place unit tests beside the module or service they test, using `*.unit.test.mjs` for the current Node test runner. Place integration tests in `test/integration/` and full frontend-to-backend browser E2E tests in the repository-level `e2e/` directory.
- Apply these placement rules when implementing and reviewing changes. Check the applicable `package.json` test scripts and report checks that could not run.

Backend scripts are defined in `apps/backend/package.json`. Database schema changes follow the [migration rules](../rules/migration.md).

## Account data constraints

`User.username` and `User.passwordHash` are `NOT NULL`, but PostgreSQL permits empty strings. The creation endpoint validates the username and stores only the hash of the server-provided temporary password. Login checks the stored password without imposing a new-password creation rule. Empty usernames and hashes cannot authenticate.

Database checks would also protect writes outside the API. No new check is added for task 07 because existing databases have not been audited and a check could fail during migration. Before introducing one, run this query against the target database and investigate any matching records.

```sql
SELECT count(*) AS invalid_accounts
FROM "User"
WHERE btrim("username") = '' OR btrim("passwordHash") = '';
```

The integration test verifies login with a legacy password hash after migrations. The original password's characters cannot be determined from the hash. Production data has not been audited.
