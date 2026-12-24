# Workspace and deployment

The root `package.json` defines workspace commands, `pnpm-workspace.yaml` defines packages and `turbo.json` defines task dependencies. Shared TypeScript and ESLint settings live at the root. Keep component settings in the component directory.

Docker targets are defined in `Dockerfile`. `compose.yaml` defines the production services and `compose.dev.yaml` provides development configuration. Follow the [README](../../README.md) for environment variables and startup commands. Keep real secrets in the ignored `.env` file.

GitHub Actions runs the checks defined in `.github/workflows/ci.yml`. Changes to the required check name also require updating the GitHub protection settings for `main`.
