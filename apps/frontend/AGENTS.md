# Frontend instructions

Scope implementation changes to `apps/frontend/`. Before implementing or reviewing frontend code or tests, follow the file structure and test placement in the [frontend guide](../../docs/technology/frontend.md). Consult [architecture](../../docs/architecture.md) for component boundaries.

- Use TypeScript, Mantine and the existing Redux store. Add server endpoints through RTK Query.
- Keep server business rules on the backend. Use typed hooks from `src/store/hooks.ts`.
- Read scripts from `package.json` for the available component commands. Report any checks that could not run.

## Theming

- Support both light and dark color schemes when creating new components and pages. Do not hardcode hex or plain white colors for backgrounds, text or borders in CSS modules or inline styles; use Mantine CSS variables and, where needed, `[data-mantine-color-scheme='dark']` or `light-dark()`. Check new UI in both themes.

## API contracts

- Before integrating API calls, consult the [OpenAPI JSON](../../docs/swagger/openapi.json) and [YAML](../../docs/swagger/openapi.yaml). The running backend also exposes [Swagger UI](http://127.0.0.1:3000/api/swagger) and [OpenAPI JSON](http://127.0.0.1:3000/api/swagger-json).
- Report contract discrepancies to the backend owner. Keep authorization and business rules on the server.

## Routing and layout

- Add protected pages below `RequireAuth` and `AppLayout` in `src/routes/AppRouter.tsx`. Keep paths in `routes/paths.ts` and navigation entries in `routes/navigation.ts`.
- Use `CenteredContent` for short pages that need centering in the available main area. Keep page content in `pages/` and reusable shell components in `components/layout/`.
- Preserve session restoration, inactivity, server-error and logout behavior when changing routes. Base future permission checks on a backend contract and enforce access on the backend.
- Cover routing and session interactions in `test/integration/` and place component unit tests alongside components.
