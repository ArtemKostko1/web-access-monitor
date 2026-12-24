# Frontend instructions

Scope implementation changes to `apps/frontend/`. Read [frontend guide](../../docs/technology/frontend.md) when changing UI, state or API integration. Consult [architecture](../../docs/architecture.md) for component boundaries.

- Use TypeScript, Mantine and the existing Redux store. Add server endpoints through RTK Query.
- Keep server business rules on the backend. Use typed hooks from `src/store/hooks.ts`.
- Read scripts from `package.json` for the available component commands. Report any checks that could not run.
