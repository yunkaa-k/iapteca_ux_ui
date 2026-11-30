# iApteca

iApteca — учебный проект интернет-аптеки на Next.js, React, TypeScript и MongoDB. Для разработки приложение запускается в Windows, MongoDB — в Docker. Docker Compose также поддерживает запуск собранного приложения вместе с базой.

## Требования

- Windows и Docker Desktop с Linux containers.
- Node.js 22 и pnpm.
- MongoDB Database Tools на Windows — только для создания backup.

## Локальный запуск

**Первичная настройка:** шаг 2 выполняется только один раз. Если `.env.local`, keyFile и volume уже существуют, сохраните их и начинайте с шага 3.

1. Запустите Docker Desktop и убедитесь, что у проекта ещё нет MongoDB volume. Скрипт настройки остановится, если найдёт существующий volume, чтобы не затронуть его данные.
2. В PowerShell из корня проекта выполните `./scripts/setup-local.ps1`. Скрипт создаст `.env.local` и локальный Replica Set key file, не показывая их значения.
3. Проверьте Compose без вывода переменных: `docker compose --env-file .env.local config --quiet`.
4. Запустите MongoDB: `docker compose --env-file .env.local up -d mongo`.
5. Дождитесь статуса `healthy`: `docker compose --env-file .env.local ps`.
6. Запустите приложение: `pnpm dev` и откройте <http://localhost:3000>.

Подробная инструкция, Replica Set, транзакции, остановка и backup описаны в [`docs/local-development.md`](docs/local-development.md).

### Приложение и MongoDB в Docker

С существующими `.env.local` и `.local/mongo-keyfile`:

```powershell
docker compose --env-file .env.local config --quiet
docker compose --env-file .env.local up -d --build
```

Откройте <http://localhost:3000>. Если `pnpm dev` уже занимает этот порт, сначала остановите его либо задайте `$env:APP_PORT = '3001'` и откройте <http://localhost:3001>.

Образ содержит production-сборку; после изменения кода повторите команду с `--build`. Приложение ожидает `healthy` MongoDB и использует существующий volume `iapteca_ux_ui_mongo_data`. Для остановки без удаления данных: `docker compose --env-file .env.local stop`.

Это локальный контейнерный запуск. Для публичного сервера потребуется HTTPS; production cookies используют `Secure`. Подробности подключения и ограничений — в [инструкции](docs/local-development.md#приложение-в-docker).

Для закрытого тестирования на **TrueNAS SCALE 24.10+** используйте отдельный `compose.truenas.yml` с образом из Docker Hub, именованными volumes и тестовыми переменными прямо в YAML. Установка через Apps и ограничения описаны в [docs/truenas-deployment.md](docs/truenas-deployment.md).

Мобильные макеты, объём адаптации и проверка на компьютере/телефоне описаны в [`docs/mobile-development.md`](docs/mobile-development.md).

## Проверки

Вход: `/login`, регистрация: `/register`; оба сценария работают только по email. Для существующей локальной БД перед первым созданием email-аккаунтов выполните `node scripts/prepare-email-auth.mjs`. Подробности сессий и ограничений отправки писем: [docs/authentication.md](docs/authentication.md).

```powershell
pnpm test:run
pnpm exec tsc --noEmit
pnpm lint
```

Проверить MongoDB, `rs0` и транзакцию с последующим abort можно командой `pnpm exec node scripts/test-mongo-transactions.mjs` после запуска MongoDB.

## Структура

- `src/app/` — страницы Next.js App Router и API Routes.
- `src/components/` — интерфейсные компоненты.
- `src/lib/` — Mongoose-модели, подключение и состояние Zustand.
- `scripts/` — локальная настройка MongoDB, проверка транзакций, подготовка email-индексов и демонстрационного каталога.
- `docs/architecture.md` — актуальная архитектура и границы учебного проекта.

Для заполнения собственного локального каталога: `pnpm seed:local`. Не запускайте первоначальную настройку повторно для существующей базы.

Готовые аптечки: `/kits`. Для заполнения пяти демонстрационных наборов выполните `node scripts/seed-local-bundles.mjs`: скрипт работает только с локальной `iapteca`/`rs0`, сохраняет существующие данные и не пополняет остатки при повторном запуске. Составы и склад описаны в [docs/bundles.md](docs/bundles.md).

После запуска приложения интеграционная проверка аптечек: `node scripts/test-local-bundle-orders.mjs`. Она создаёт уникальные временные записи, проверяет покупки/отмену/параллельные запросы и удаляет только собственные тестовые данные.

При ограниченной памяти тесты можно запускать последовательно: `pnpm test:run --maxWorkers=1`.

Не добавляйте локальные credentials, key files, базу данных или backup в Git.
