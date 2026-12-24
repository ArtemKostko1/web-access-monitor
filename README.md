# Web Access Monitor

Стартовый монорепозиторий курсового проекта «Разработка аналитического приложения для мониторинга и ограничения доступа персонала компании к сети Интернет на основе заданных правил».

Планируемые возможности включают учёт времени активной вкладки Chrome, блокировки, суточные лимиты и аналитику для администратора. Текущая версия содержит инфраструктуру, пустое React-приложение и NestJS с подключением к PostgreSQL.

## Структура

```text
apps/
  backend/
    prisma/                 # Схема PostgreSQL
    src/
      config/               # Чтение переменных окружения
      modules/database/     # DatabaseModule и DatabaseService
      app.module.ts
      main.ts
  frontend/
    src/
      assets/               # Статические ресурсы
      components/           # Компоненты по отдельным папкам
      config/               # Тема Mantine
      store/                # Redux, типизированные хуки и RTK Query
        api/
      utils/                # Утилиты
      App.tsx
      main.tsx
Dockerfile                   # Стадии dev, build и production для приложений
compose.yaml                 # PostgreSQL и production-сборки приложений
compose.dev.yaml             # Переопределения для разработки в контейнерах
pnpm-workspace.yaml
turbo.json
```

Будущие модули NestJS размещаются в `apps/backend/src/modules/<имя>`. Для доступа к БД импортируйте `DatabaseModule` в модуль и внедрите `DatabaseService` через конструктор провайдера. Сервис предоставляет Prisma Client и проверяет соединение при запуске. Для текущей схемы миграции не требуются.

## Зависимости

- Node.js 24 LTS (от 24.15). Версия для Docker указана в `.node-version`.
- pnpm 10.28.2, как указано в `packageManager`.
- PostgreSQL 17 для локального запуска backend. Базу можно запустить через Compose или использовать доступный экземпляр PostgreSQL.
- Docker Engine и Docker Compose 2.22+ для запуска в контейнерах и режима Watch.

Версии пакетов зафиксированы в `pnpm-lock.yaml`. Требования к среде и интеграциям описаны в документации [NestJS](https://docs.nestjs.com/first-steps), [Prisma 7](https://www.prisma.io/docs/orm/v7/reference/system-requirements), [Vite](https://vite.dev/guide/), [Mantine](https://mantine.dev/guides/vite/), [RTK Query](https://redux.js.org/toolkit/rtk-query/overview), [typescript-eslint](https://typescript-eslint.io/users/dependency-versions/), [Turborepo](https://turborepo.dev/docs/reference/configuration) и [pnpm](https://pnpm.io/workspaces).

## Подготовка окружения

В корне репозитория скопируйте `.env.example` в `.env` командой `Copy-Item .env.example .env` в PowerShell или `cp .env.example .env` в Bash.

- `BACKEND_HOST` и `FRONTEND_HOST` задают адреса локальных серверов. `BACKEND_PORT` и `FRONTEND_PORT` также задают публикуемые порты Compose.
- `POSTGRES_USER`, `POSTGRES_PASSWORD` и `POSTGRES_DB` настраивают учётные данные и имя БД. Compose использует их при первичной инициализации тома.
- `POSTGRES_HOST` и `POSTGRES_PORT` задают адрес БД для локального backend. Compose публикует PostgreSQL на `POSTGRES_PORT` и подключает backend к `postgres:5432` внутри сети.
- `DATABASE_URL` позволяет указать адрес внешней БД для локального backend и Prisma CLI вместо отдельных параметров `POSTGRES_*`.

Backend и Vite читают корневой `.env` при запуске из IDE или терминала. Переменные процесса имеют приоритет. Vite и Nginx проксируют `/api/` на NestJS, поэтому RTK Query использует относительный адрес.

## Локальный запуск

```bash
pnpm install --frozen-lockfile
docker compose up -d --wait postgres
pnpm dev
```

При наличии отдельного экземпляра PostgreSQL заполните `.env` его параметрами и пропустите команду запуска контейнера. Prisma Client генерируется при установке. После изменения схемы выполните `pnpm --filter backend db:generate`.

Frontend доступен по адресу [http://127.0.0.1:5173](http://127.0.0.1:5173). Backend слушает порт `3000` после успешного подключения к БД. Для проверки доступности пустого backend запрос к `http://127.0.0.1:3000/api/` возвращает HTTP 404.

В IDE можно создать две конфигурации запуска с командами `pnpm --filter backend dev` и `pnpm --filter frontend dev` из корня репозитория.

## Docker Compose

```bash
docker compose config --quiet
docker compose up --build --wait
docker compose logs backend
docker compose down
```

Compose собирает отдельные production-образы NestJS и Nginx и сохраняет данные PostgreSQL в именованном томе `postgres-data`. Порты по умолчанию совпадают с локальным запуском.

Для разработки выполните команду ниже. Compose синхронизирует изменения в `src` с контейнерами. После изменений зависимостей или конфигурации перезапустите команду с `--build`.

```bash
docker compose -f compose.yaml -f compose.dev.yaml up --build --watch
```

## Проверки

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm --filter backend db:validate
docker compose config --quiet
docker compose -f compose.yaml -f compose.dev.yaml config --quiet
```

Для форматирования используйте `pnpm format`. Команды `lint`, `typecheck` и `build` запускают задачи приложений через Turborepo. `typecheck` проверяет типы без записи файлов.
