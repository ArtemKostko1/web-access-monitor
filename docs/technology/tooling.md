# Workspace and deployment

The root `package.json` defines workspace commands, `pnpm-workspace.yaml` defines packages and `turbo.json` defines task dependencies. ESLint, Prettier and TypeScript settings live in `packages/`. Component ESLint and TypeScript files forward to those settings so tools can discover them.

Docker targets are defined in `Dockerfile`. The base `compose.yaml` defines the database and application services. Follow the [README](../../README.md) for environment variables and startup commands. Keep real secrets in the ignored `.env` file.

GitHub Actions runs the checks defined in `.github/workflows/ci.yml`. Changes to the required check name also require updating the GitHub protection settings for `main`.
