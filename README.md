# Web Access Monitor

Стартовый монорепозиторий курсового проекта «Разработка аналитического приложения для мониторинга и ограничения доступа персонала компании к сети Интернет на основе заданных правил».

Планируемые возможности включают учёт времени активной вкладки Chrome, блокировки, суточные лимиты и аналитику для администратора. Текущая версия содержит инфраструктуру, пустое React-приложение и NestJS с подключением к PostgreSQL.

Будущие модули NestJS размещаются в `apps/backend/src/modules/<имя>`. Для доступа к БД импортируйте `DatabaseModule` в модуль и внедрите `DatabaseService` через конструктор провайдера. Сервис предоставляет Prisma Client и проверяет соединение при запуске.

## Зависимости

- Node.js 24 LTS (от 24.15). Версия для Docker указана в `Dockerfile`.
- pnpm 10.28.2, как указано в `packageManager`.
- PostgreSQL 17 для локального запуска backend. Базу можно запустить через Compose или использовать доступный экземпляр PostgreSQL.
- Docker Engine и Docker Compose 2.22+ для запуска в контейнерах.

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
pnpm --filter backend exec prisma migrate deploy
pnpm --filter backend exec prisma db execute --file prisma/seeds/admin.sql
pnpm dev
```

При наличии отдельного экземпляра PostgreSQL заполните `.env` его параметрами и пропустите команду запуска контейнера. Prisma Client генерируется при установке. После изменения схемы выполните `pnpm --filter backend db:generate`.

Frontend доступен по адресу [http://127.0.0.1:5173](http://127.0.0.1:5173). Backend слушает порт `3000` после успешного подключения к БД. Для проверки доступности пустого backend запрос к `http://127.0.0.1:3000/api/` возвращает HTTP 404.

В IDE можно создать две конфигурации запуска с командами `pnpm --filter backend dev` и `pnpm --filter frontend dev` из корня репозитория.

## Docker Compose

```bash
docker compose config --quiet
docker compose up -d --wait postgres
pnpm --filter backend exec prisma migrate deploy
pnpm --filter backend exec prisma db execute --file prisma/seeds/admin.sql
docker compose up --build --wait
docker compose logs backend
docker compose down
```

Compose собирает отдельные production-образы NestJS и Nginx и сохраняет данные PostgreSQL в именованном томе `postgres-data`. Порты по умолчанию совпадают с локальным запуском.

Для разработки приложений локально используйте `pnpm dev`, оставив PostgreSQL в контейнере.

## Проверки

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm --filter backend db:validate
docker compose config --quiet
```

Для форматирования используйте `pnpm format`. Команды `lint`, `typecheck` и `build` запускают задачи приложений через Turborepo. `typecheck` проверяет типы без записи файлов.

## Авторизация и OpenAPI

Перед запуском задайте в `.env` случайный `JWT_SECRET`. Например, в PowerShell можно получить значение командой `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Не публикуйте секрет.

Примените миграции из корня репозитория:

```bash
pnpm --filter backend exec prisma migrate deploy
pnpm --filter backend exec prisma db execute --file prisma/seeds/admin.sql
```

SQL создаёт администратора `ArtemKV` с паролем `admin111`, если username отсутствует. Это учебные начальные учётные данные. Для реального развёртывания замените пароль и не используйте этот seed в открытой среде.

Вход выполняется через `POST /api/auth/login` с полями `username` и `password`. Ответ содержит access token со сроком 15 минут; refresh token устанавливается в постоянную HttpOnly cookie со сроком 24 часа. `POST /api/auth/refresh` принимает cookie и возвращает access token и обновлённую cookie; прежний refresh token становится недействительным. `POST /api/auth/logout` отзывает сессию и удаляет cookie. Уже выданный access token действует до истечения срока, если пользователь не заблокирован.

Для запросов авторизации обязателен заголовок `X-Requested-With: XMLHttpRequest`; браузерные запросы выполняются с того же источника, на котором доступно приложение. Cookie ограничена путём `/api/auth` и имеет атрибут `SameSite=Strict`. При `NODE_ENV=production` устанавливается атрибут `Secure`, поэтому production-развёртывание должно использовать HTTPS (для локальной разработки без HTTPS запускайте сервер без `NODE_ENV=production`).

Администратор управляет учётными записями через `/api/users`. При создании сервер устанавливает стандартный временный пароль `Temp1234`. До реализации обязательной смены пароля вход в созданную учётную запись недоступен. Для защищённых запросов передавайте `Authorization: Bearer <accessToken>`.

Swagger UI доступен по адресу [http://127.0.0.1:3000/api/swagger](http://127.0.0.1:3000/api/swagger), JSON — по адресу [http://127.0.0.1:3000/api/swagger-json](http://127.0.0.1:3000/api/swagger-json). Версии для чтения человеком и агентом находятся в [docs/swagger](docs/swagger/). После изменения API выполните `pnpm --filter backend swagger:generate`.
