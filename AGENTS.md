# Repository instructions

## Components

- `apps/backend/` — NestJS API and Prisma database access.
- `apps/frontend/` — React application.

Read the component's `AGENTS.md` before working in it. An implementation agent assigned to one component must keep code changes within that component. For work spanning components or root configuration, identify the affected scopes and coordinate the changes with the task owner.

## Documentation routes

- Single-context layout [domain guide](docs/rules/domain.md).
- Architecture or component boundaries: [architecture](docs/architecture.md).
- Branches, pull requests or CI: [GitHub Flow](docs/rules/github-flow.md). When preparing or creating a pull request, use the [pull request template](.github/pull_request_template.md).
- Issues and specs are tracked in GitHub Issues: [issue tracker guide](docs/rules/issue-tracker.md).
- Use the canonical label names: [triage-labels](docs/rules/triage-labels.md).
- Creating a commit: [commit rules](docs/rules/commit.md).
- Writing or updating code comments: [comment rules](docs/rules/comments.md).
- Database schema changes: [migration rules](docs/rules/migration.md).
- NestJS or Prisma changes: [backend guide](docs/technology/backend.md).
- React, Mantine or Redux changes: [frontend guide](docs/technology/frontend.md).
- Docker, environment or workspace changes: [tooling guide](docs/technology/tooling.md).

Read only the routes relevant to the task. Resolve conflicts between specifications and code with the task owner before changing behavior. Create commits, push or merge only when authorized.
