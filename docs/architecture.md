# Architecture

Web Access Monitor is a pnpm workspace managed by Turborepo. It currently contains two applications under `apps/`.

The React frontend calls the NestJS REST API. The backend owns business rules and accesses PostgreSQL through Prisma. The frontend stores UI state in Redux and uses RTK Query for API data. Browser code does not connect to PostgreSQL directly.

## Source organization

The frontend groups application setup under `src/app/`, RTK Query endpoints under `src/api/`, Redux store and typed hooks under `src/store/`, route-level views under `src/pages/`, and reusable interface components under `src/components/`. A component's styles live alongside it. Configuration and shared API types live in `src/config/` and `src/types/`. Add `components/ui/`, `components/layout/`, `routes/`, `utils/`, `constants/` and `assets/` when they have code to contain. React Router defines public and authenticated routes in `src/routes/`. The authenticated layout provides the header, navigation and page outlet, with responsive navigation for smaller screens.

The backend keeps Prisma's schema and migrations in `prisma/`. Its NestJS database provider lives in `src/modules/prisma/`. Feature modules belong in `src/modules/`, with controllers, services and DTOs kept with their domain. Authentication-specific guards, strategies, pipes and types live inside the auth module. Cross-cutting code belongs in `src/common/`, including configuration; add shared decorators, guards, filters, interceptors, pipes, types and utilities when needed.

Docker Compose runs the applications and database as separate services. Local development commands and environment setup are documented in the [README](../README.md).

The course project also plans a Chrome extension for activity tracking and access restrictions. Its implementation and integration are outside the current scaffold. Record its boundaries when its specification is agreed.

## Test organization

Unit tests live alongside the component, utility or backend module under test. Backend unit tests use `*.unit.test.mjs` and run against the built JavaScript in `dist`. Frontend component tests use Vitest test files alongside their components.

Tests that exercise several application parts live in `apps/frontend/test/integration/` or `apps/backend/test/integration/`. The frontend login test renders the page with Redux and RTK Query and mocks the network; the backend authorization test starts the NestJS application and a disposable PostgreSQL container.

Cross-application browser E2E tests belong in the repository-level `e2e/` directory. No browser E2E runner or scenarios are configured yet. See [e2e/README.md](../e2e/README.md).

## Управление сотрудниками

Бизнес-правила, модель данных, границы API и требования к веб-интерфейсу описаны в [спецификации этапа 3](specs/registration.md). Модуль сотрудников отвечает за управление записями и историю переводов. Модуль авторизации проверяет состояние учётной записи и сессий при защищённых запросах.
