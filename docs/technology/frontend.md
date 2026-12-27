# Frontend guide

The frontend uses React, TypeScript, Vite and Mantine. `src/app/providers.tsx` provides the theme and Redux store. Keep reusable components in `src/components/` and theme configuration in `src/config/`.

Use `src/store/` for the store and typed hooks. Extend the existing RTK Query API in `src/api/` when a backend endpoint exists. Keep API calls and response types consistent with the backend contract.

## File structure

- Place application composition and providers in `src/app/`, pages in `src/pages/`, and route configuration in `src/routes/` when routing is implemented.
- Give each reusable component its own directory in `src/components/`, with its styles in separate files alongside it. Place shared primitives in `components/ui/` and layout components in `components/layout/` when needed.
- Keep the base RTK Query API and entity-specific endpoints in `src/api/`; keep Redux store, slices, reducers, selectors and typed hooks in `src/store/`.
- Put shared types, utilities, configuration, constants and static assets in their corresponding `src/types/`, `utils/`, `config/`, `constants/` and `assets/` directories. Create directories when needed.

## Tests and review

- Place unit tests beside the component or module they test. Place integration tests that combine application parts in `test/integration/`. Place full frontend-to-backend browser E2E tests in the repository-level `e2e/` directory.
- Apply these placement rules when implementing and reviewing changes. Check the applicable `package.json` test scripts and report checks that could not run.

Frontend scripts are defined in `apps/frontend/package.json`.
