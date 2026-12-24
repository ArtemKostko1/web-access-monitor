# Database migrations

When changing `apps/backend/prisma/schema.prisma`, create a migration against a development database and review the generated SQL. Preserve existing applied migrations. Commit the schema and migration files together.

Use `prisma migrate dev` for local development and `prisma migrate deploy` when applying committed migrations in a deployed environment. Run commands from `apps/backend/` through pnpm. Document data transformations or destructive changes in the pull request.

The current scaffold has no domain tables or migrations. Generate the Prisma client after schema changes using the backend `db:generate` script.
