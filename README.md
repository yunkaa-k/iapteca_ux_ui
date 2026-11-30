# iApteca

## Тестовый аккаунт с шестью статусами заказов

В `compose.truenas.yml` создание аккаунта уже встроено прямо в YAML: `mongo` → `seed` (каталог и аптечки) → `seed-account` (аккаунт и шесть заказов) → `app`. Отдельный JS-файл для `seed-account` не требуется. После применения YAML войдите как `statuses@iapteca.test` с тестовым паролем `TestPassword123!`. Эти значения находятся в environment сервиса `seed-account`. Успешный job имеет статус `Exited (0)`; изменённые пользователем статусы и пароль повторный запуск не сбрасывает. Если вы меняете пароль в YAML после создания аккаунта, старый пароль в базе сохраняется.

Отдельный скрипт `scripts/seed-status-account.mjs` создаёт покупателя и шесть заказов: «В обробці», «Підтверджено», «Готове до видачі», «Передано кур’єру», «Отримано», «Скасовано». Для локального запуска в PowerShell:

```powershell
$env:SEED_ACCOUNT_EMAIL = 'statuses@iapteca.test'
$env:SEED_ACCOUNT_PASSWORD = 'TestPassword123!'
node scripts/seed-status-account.mjs
node scripts/seed-status-account.mjs --apply
Remove-Item Env:SEED_ACCOUNT_EMAIL, Env:SEED_ACCOUNT_PASSWORD
```

Пароль выше — только пример для тестового аккаунта. Первая команда Node показывает план без подключения к базе, `--apply` записывает данные. Используйте адрес с окончанием `.test` и пароль от 8 символов до 72 байтов. Вход на сайте — по переданным email и паролю, раздел «Мої замовлення».

Для Docker/TrueNAS сначала пересоберите и опубликуйте образ с новым скриптом, затем обновите его тег у app и seed. Запуск на сервере из каталога с Compose:

```bash
docker compose -f compose.truenas.yml run --rm --no-deps -e SEED_ACCOUNT_EMAIL=statuses@iapteca.test -e SEED_ACCOUNT_PASSWORD=TestPassword123! seed node scripts/seed-status-account.mjs --docker --apply
```

В TrueNAS UI достаточно применить актуальный YAML со встроенным сервисом `seed-account`. Для явного повтора через CLI: `docker compose -f compose.truenas.yml run --rm seed-account`.

Отдельный скрипт остаётся альтернативой для локального/ручного запуска. В TrueNAS ту же логику автоматически выполняет inline-код `seed-account`. Повторный запуск сохраняет пароль и уже изменённые статусы, не создаёт дубликатов; существующий чужой аккаунт с этим email не изменяется. Заказы используют отдельный скрытый склад, поэтому отмена не меняет остатки настоящего каталога. Тестовые записи распознаются по внутреннему `fixtureKey`, без надписей `[ДЕМО]` в карточках. Все записи создаются одной транзакцией. Реальный аккаунт или данные производства использовать для этого сценария не нужно.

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

Compose автоматически выполняет одноразовый сервис `seed` после готовности MongoDB и до запуска сайта: добавляет отсутствующие препараты, категории и аптечки, сохраняя существующие записи и остатки. `Exited (0)` у `seed` — нормальное завершение.

Для TrueNAS SCALE 24.10+ вставьте [compose.truenas.yml](compose.truenas.yml) в Apps → Install via YAML. Сначала соберите и опубликуйте **новый образ с seed-скриптами**, заменив логин Docker Hub:

```powershell
docker build -t YOUR_DOCKERHUB_LOGIN/iapteca:1.0.1 .
docker push YOUR_DOCKERHUB_LOGIN/iapteca:1.0.1
```

Замените `x-app-image` в YAML на этот же тег: `app` и `seed` должны использовать один образ. Старый образ без скриптов не подойдёт. На пустой базе добавятся 12 препаратов с категориями и характеристиками, 5 аптечек и 11 служебных складских позиций их состава. Пользователи и тестовые заказы не создаются. При повторном выполнении существующие записи, цены, остатки и soft-delete сохраняются. Если seed завершится ошибкой, app не запустится; проверьте логи seed и повторите без удаления volumes. Каталог и аптечки заполняются последовательно, отдельными транзакциями: если второй этап упадёт, первый сохранится, а повторный запуск продолжит заполнение.

В режиме `--docker` скрипты работают только с `mongo:27017/iapteca`, `rs0`, `authSource=iapteca` и `directConnection=true`, без чтения `.env.local`. Без этого флага сохраняется ограничение localhost. Seed запускается как отдельный Compose job, а не при каждом старте Next.js; после перезагрузки уже заполненные volumes сохраняются. Для явного повтора на сервере: `docker compose -f compose.truenas.yml run --rm seed`.

TrueNAS YAML использует отдельные именованные volumes и простые тестовые пароли прямо в файле. MongoDB доступна на порту NAS 27017 для тестирования: не открывайте его в интернет. Сайт — `http://IP_NAS:30080`; для production cookies авторизации нужен HTTPS reverse proxy. Перед публичным запуском замените пароли. Изменение паролей в YAML не обновляет уже созданных пользователей MongoDB. При установке поверх существующих volumes сначала проверьте их назначение и сохраните нужные данные; не удаляйте хранилища ради повторного seed.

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
