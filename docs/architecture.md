# Architecture

Web Access Monitor is a pnpm workspace managed by Turborepo. It currently contains two applications under `apps/`.

The React frontend calls the NestJS REST API. The backend owns business rules and accesses PostgreSQL through Prisma. The frontend stores UI state in Redux and uses RTK Query for API data. Browser code does not connect to PostgreSQL directly.

Docker Compose runs the applications and database as separate services. Local development commands and environment setup are documented in the [README](../README.md).

The course project also plans a Chrome extension for activity tracking and access restrictions. Its implementation and integration are outside the current scaffold. Record its boundaries when its specification is agreed.
