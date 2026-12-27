# Frontend instructions

Scope implementation changes to `apps/frontend/`. Before implementing or reviewing frontend code or tests, follow the file structure and test placement in the [frontend guide](../../docs/technology/frontend.md). Consult [architecture](../../docs/architecture.md) for component boundaries.

- Use TypeScript, Mantine and the existing Redux store. Add server endpoints through RTK Query.
- Keep server business rules on the backend. Use typed hooks from `src/store/hooks.ts`.
- Read scripts from `package.json` for the available component commands. Report any checks that could not run.

## API contracts

- Before integrating API calls, consult the [OpenAPI JSON](../../docs/swagger/openapi.json) and [YAML](../../docs/swagger/openapi.yaml). The running backend also exposes [Swagger UI](http://127.0.0.1:3000/api/swagger) and [OpenAPI JSON](http://127.0.0.1:3000/api/swagger-json).
- Report contract discrepancies to the backend owner. Keep authorization and business rules on the server.
