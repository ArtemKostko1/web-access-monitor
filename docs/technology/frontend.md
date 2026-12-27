# Frontend guide

The frontend uses React, TypeScript, Vite and Mantine. `src/app/providers.tsx` provides the theme and Redux store. Keep reusable components in `src/components/` and theme configuration in `src/config/`.

Use `src/store/` for the store and typed hooks. Extend the existing RTK Query API in `src/api/` when a backend endpoint exists. Keep API calls and response types consistent with the backend contract.

Frontend scripts are defined in `apps/frontend/package.json`.
