# Rede de Apoio a Cuidadores Informais

## Requirements

- Docker Engine with Docker Compose v2
- Or, for local development: JDK 21, Maven 3.9+, Node.js 20+ and PostgreSQL 16

## Run and demo the application with Docker (recommended)

```bash
docker compose up --build
```

Open <http://localhost:3000>.

Application URLs:

- Frontend: <http://localhost:3000>
- Care Platform API: <http://localhost:8080>
- Support Assistant Service: <http://localhost:8081>
- Care Platform health: <http://localhost:9090/actuator/health>
- Support Assistant health: <http://localhost:9091/actuator/health>
- Prometheus dashboard: <http://localhost:9092>

Backend health and Prometheus endpoints run on separate management ports, bound to localhost
for development and not exposed on the public API ports. Prometheus scrapes both backends on the
internal Compose network. Backend logs are emitted as JSON to standard output; do not add
credentials, personal data, care details, or AI prompts/responses to log messages.
In deployed environments, keep management ports restricted to the monitoring network.

Stop the application:

```bash
docker compose down
```

Stop the application and remove local database data:

```bash
docker compose down -v
```

PostgreSQL credentials can be overridden with `POSTGRES_DB`, `POSTGRES_USER` and `POSTGRES_PASSWORD` environment variables.

## Run the application locally

Start PostgreSQL:

```bash
docker compose up -d db
```

Run each component in a separate terminal:

```bash
mvn -f care-platform-api/pom.xml spring-boot:run
mvn -f support-assistant-service/pom.xml spring-boot:run
cd frontend
npm ci
npm run dev
```

The frontend runs at <http://localhost:5173> and proxies `/api/v1/ai` to port 8081 and other `/api` calls to port 8080.

## Failure handling demo (US38)

The system degrades safely rather than failing hard — see ADR-011 in `docs/geral.md` for the
full design. The one scenario wired into CI (`smoke-test` job) and the `verify-app` skill is the
Support Assistant Service going down:

```bash
docker compose stop support-assistant-service

# Core search still works.
curl -fsS "http://localhost:3000/api/v1/services?type=PHARMACY&coarseLocation=Boavista"

# AI navigation fails fast with an explicit 5xx instead of hanging.
curl -i -X POST http://localhost:3000/api/v1/ai/navigate \
  -H "Content-Type: application/json" \
  -d '{"query":"pharmacies near Boavista"}'

docker compose start support-assistant-service
```

## Service information enrichment (US39/US40)

Service listings are enriched from a second, independent source beyond provider-submitted
updates: [dados.gov.pt](https://dados.gov.pt), Portugal's open data portal, via its CKAN API —
see `docs/US39-external-data-source-spike.md` and ADR-013 in `docs/geral.md` for why. The sync
is off by default in practice: it only runs against the live catalogue once
`EXTERNAL_DATA_RESOURCE_ID` is set, the same way an empty `LLM_API_KEY` leaves Gemini disabled.

| Variable | Default | Purpose |
| --- | --- | --- |
| `EXTERNAL_DATA_ENABLED` | `true` | Master switch for the sync job. |
| `EXTERNAL_DATA_BASE_URL` | `https://dados.gov.pt` | CKAN portal origin. |
| `EXTERNAL_DATA_RESOURCE_ID` | empty | CKAN resource id to sync. Empty disables the sync. |
| `EXTERNAL_DATA_ORGANISATION_ID` | seeded "Registo Nacional de Farmácias" organisation | Dedicated, unverified organisation that anchors synced rows — never a real provider's. |
| `EXTERNAL_DATA_SERVICE_TYPE` | `PHARMACY` | `ServiceType` assigned to synced rows. |
| `EXTERNAL_DATA_POLL_MS` | `3600000` (1h) | Sync interval; open-data catalogues don't update in real time. |
| `EXTERNAL_DATA_FIELD_*` | `nome`/`concelho`/`horario`/`telefone`/`_id` | CKAN column → service field mapping; adjust to match the live resource's schema. |

A misconfigured or unreachable source logs and skips the sync run; it never touches existing
provider data or blocks the core search path (ADR-011).

## Run the tests

Backend:

```bash
mvn -f care-platform-api/pom.xml verify
mvn -f support-assistant-service/pom.xml verify
```

Frontend:

```bash
cd frontend
npm ci
npm test
npm run build
```

JaCoCo reports are generated at `care-platform-api/target/site/jacoco/index.html` and `support-assistant-service/target/site/jacoco/index.html`.

## GitHub environments and Pages

> **Important:** GitHub Pages is static-only. It cannot run either Spring Boot service or
> PostgreSQL, and it is **not** the supported way to demo this project. Use the Docker Compose
> stack above instead. A Pages build will show service-loading errors unless `VITE_API_BASE_URL`
> points to a reachable HTTPS reverse proxy that routes `/api/v1/ai/*` to the Support Assistant
> Service and other `/api/*` to the Care Platform API. Never put `LLM_API_KEY` or any other
> secret in a `VITE_*` variable: Vite embeds those values in the public bundle.

The repository includes CI for `main` and `staging`, plus a GitHub Pages workflow that builds
the frontend for whichever branch is pushed.

Configure these repository or environment variables under **Settings > Environments**:

| Environment | Variable | Value |
| --- | --- | --- |
| `staging` | `VITE_API_BASE_URL` | Public base URL of the staging Care Platform API |
| `staging` | `CORS_ALLOWED_ORIGINS` | GitHub Pages origin for staging |
| `production` | `VITE_API_BASE_URL` | Public base URL of the production Care Platform API |
| `production` | `CORS_ALLOWED_ORIGINS` | GitHub Pages origin for production |

Set the frontend API variable to a public HTTPS origin that the browser can reach. With the
current frontend code, all requests use this one origin, including AI requests to
`VITE_API_BASE_URL/api/v1/ai/navigate`. That origin must therefore be a reverse proxy using the
same path split as `frontend/nginx.conf`: `/api/v1/ai/*` goes to the Support Assistant Service
and other `/api/*` calls go to the Care Platform API. A bare Care Platform API URL will not
serve the assistant endpoint.

Before the first Pages deployment, enable **Settings > Pages > Build and deployment > GitHub
Actions**. GitHub Pages provides one site per repository, so pushes to `staging` and `main`
will deploy to the same Pages URL. The GitHub environment records which branch supplied the
deployment, but branch builds cannot have simultaneous URLs in this repository configuration.
