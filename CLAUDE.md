# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# CareBnB

Help informal caregivers quickly find a reliable local service alternative and coordinate backup support when their normal care arrangements are disrupted.

## Stack & Architecture

- **Frontend:** React + Tailwind CSS (`frontend/`).
- **Backend:** two independently deployable Spring Boot / Maven applications:
  - `care-platform-api/` — **Care Platform API**: core care workflows, the authoritative system of record (caregivers, care recipients, organisations, support services, support requests). Owns the PostgreSQL database.
  - `support-assistant-service/` — **Support Assistant Service**: AI-assisted plain-language service navigation. Calls the Care Platform API for verified data; never touches its database.
- Each backend component uses a layered architecture internally: `controller` → `service` → `repository` (+ `dto`, `entity`, `security`, `integration`/`config` for cross-cutting/infra concerns). Keep controllers thin; business rules live in the service layer.
- **Database:** PostgreSQL, owned exclusively by the Care Platform API.
- **Communication:** REST over HTTPS — frontend ↔ both backends, and Support Assistant Service → Care Platform API.

## Asynchronous Notifications (no message broker)

Notifications to a caregiver's backup contact when a support request is created or cancelled, and closure alerts to caregivers who follow a service (US32), use a **transactional outbox** pattern instead of a message broker:
- An outbox row is written in the Care Platform API's database in the *same transaction* as the support request, status update or cancellation it belongs to.
- A background process polls/consumes pending outbox rows and performs the actual delivery.
- Retries are bounded (not indefinite) on delivery failure.
- Delivery is idempotent — retries or redeliveries must never produce duplicate notifications.
- Closure alerts (`kind = SERVICE_CLOSURE`) have no `support_request_id`; they reference a service and caregiver and never change any support request state.

See `.claude/rules/outbox-notifications.md` for implementation rules. The current `NotificationDeliveryGateway` implementation only writes to an internal idempotency ledger; no real SMS/email/push is sent yet.

## How the Code Fits Together

- **Request routing:** the frontend uses a single API origin. `/api/v1/ai/*` goes to the Support Assistant Service and every other `/api/*` path to the Care Platform API. This split is defined twice, in `frontend/vite.config.js` (dev) and `frontend/nginx.conf` (Docker); change both together.
- **Authorization (Care Platform API):** stateless JWT. `SecurityConfig` makes only login and `GET /api/v1/services/**` public (plus health/metrics). Roles (`CAREGIVER`, `PROVIDER`, `SUPPORT_MEMBER`, `VOLUNTEER`, `PLATFORM_ADMIN`) are checked with `@PreAuthorize` on controllers, and ownership in services through queries scoped to the authenticated email (e.g. `findByIdAndCaregiver_User_EmailIgnoreCase`). Care profiles are the exception: `CareProfileAccessService` also admits family members with an access grant, checked on every request. Those grants do not cover support requests, which only the owner and, for contact requests, the support member they were sent to, or for volunteer requests the volunteer who accepted them, can see. Because of the public `GET` wildcard, any non-public `GET` under `/api/v1/services/` needs its own `@PreAuthorize`, as `/provider/me` has.
- **Support request lifecycle (Care Platform API):** a request goes either to an emergency contact or to the volunteers of a district (`audience`). It is open while `CREATED`, `OPEN` (volunteer requests), `NOTIFIED` or `NOTIFICATION_FAILED`, and then becomes `ACCEPTED`, `DECLINED`, `CANCELLED` or `EXPIRED`. Only `ACCEPTED` can still change (to `CANCELLED`). A contact request is assigned to the `SUPPORT_MEMBER` account whose email matches the chosen emergency contact's; there is no foreign key between them. `SupportRequestExpiryScheduler` expires open requests past `neededAt`, and `SupportRequestAnswerService` also checks the time itself because that job runs late. `recipientContact` is null for volunteer requests and for deleted contacts, so check `audience` to tell them apart. Any eligible volunteer who sees a request in their inbox can accept it (`VolunteerAcceptanceService`, first one wins); the caregiver's and volunteer's names and phones must not be returned before that.
- **Service information (Care Platform API):** every service response is built by `ServiceResponseMapper`, which computes expiry (provider-set `validUntil`, or a default period after the last update) and attaches recent community reports. Reports never change the official status or `lastUpdated`, and the assistant does not receive them (`CareServiceDto` has no such field). Provider changes to a service must be recorded through `ServiceAuditRecorder` in the same transaction; it fails if none is active.
- **Assistant pipeline (`AiNavigatorService.navigate`):** safety classifier (refuses before any lookup or LLM call) → keyword query parser → `VerifiedServiceGrounding` (verified organisations only, projected to the `GroundedService` allowlist) → deterministic answer → optional Gemini rewording → `GroundedAnswerValidator`. If Gemini is disabled, fails, or fails validation, the deterministic answer is returned with `isFallback: true`. `GroundedAnswerGenerator` applies a stricter allowlist to what the LLM sees (no IDs or phone numbers).
- **Assistant auth today:** the Support Assistant Service has no Spring Security and calls only the public service search, anonymously. No user token is forwarded.
- **External data sync:** `ExternalServiceSyncService` upserts dados.gov.pt (CKAN) records under one dedicated, unverified organisation, never a real provider's. It does nothing until `EXTERNAL_DATA_RESOURCE_ID` is set.
- **Frontend:** nearly all UI and state is in `frontend/src/App.jsx`, with hash-based views (`TOOL_ROUTES`) and no router library; HTTP calls are in `frontend/src/api.js`.
- User-facing text, including backend error messages and assistant answers, is in Portuguese (pt-PT). The frontend reads a `detail` field from error bodies, but the Care Platform API's default error JSON has none (only rejected validity periods do, through `ValidityPeriodExceptionHandler`), so users see the generic fallback text; branch on the HTTP status, not the message.

## Gotchas

- **`mvn verify` does not test migrations.** Integration tests use the `test` profile: H2 with a Hibernate-generated schema and Flyway disabled. At runtime it is PostgreSQL with Flyway and `ddl-auto: validate`, so an entity change also needs a new `V<n>__*.sql` migration, which only starting against PostgreSQL (e.g. the Compose smoke test) checks.
- **Integration tests share one in-memory H2 database** (`careplatform`) across Spring contexts, so data left by one class can break another. Give a new `@SpringBootTest` class its own `spring.datasource.url`, as `ServiceAuditApiIntegrationTest` does. The scheduled workers are off in the `test` profile; call their services directly.
- **Migration numbers collide between branches.** Two branches can add the same `V<n>` without a Git conflict, and Flyway then refuses to start. Before adding or merging one, check the numbers on `origin/main` and in open PRs. Renumbering a migration that a local database has already applied means resetting that database (`docker compose down -v` deletes its data).
- **The Care Platform API rejects unknown JSON fields** with `400` (`fail-on-unknown-properties`), so add a request field to the DTO before the frontend sends it.
- **Actuator is on separate ports:** 9090 (Care Platform API) and 9091 (Support Assistant Service), not 8080/8081. CI fails if metrics are reachable on the public ports. Compose also runs Prometheus on 9092.
- **Logs must stay JSON** (`logback-spring.xml`); CI parses every backend log line.
- **Compose passes only the variables listed in `docker-compose.yml`.** `JWT_SECRET`, `EXTERNAL_DATA_*` and `SUPPORT_REQUEST_EXPIRY_*` are not listed, so setting them in `.env` has no effect on the containers.
- **Assistant timeouts:** the browser and nginx give up after 8 s, but `LLM_TIMEOUT_MS` defaults to 20000, so a slow Gemini call shows an error instead of the deterministic fallback.

## Inviolable Rules

- Authentication & authorization are enforced on the **backend** (Spring Security) — never trust the frontend as the source of truth for access control.
- **No PHI.** Care needs are expressed only as coarse, non-sensitive tags; no medical documents or clinical records are stored anywhere.
- The **frontend never calls the LLM provider directly** — all AI traffic is mediated by the Support Assistant Service.
- The **Support Assistant Service never accesses the Care Platform API's database directly** — only through its published REST API, and only data the authenticated caller is authorized to see.
- Only **Tier 3** (non-sensitive, public/operational) data may reach the external LLM. Tier 1 (restricted) and Tier 2 (PII) data must never leave the system boundary.
- **No availability guarantees** — every service result must state that availability should be confirmed directly with the institution.
- Every service result and AI recommendation includes a prominent **"Call / Contact"** action.
- The AI must refuse medical/emergency requests and redirect to human/institutional contacts.

## Process Conventions

- Branches: `feature/<short-descriptive-name>` (no issue tracker in use — pick a short, descriptive name).
- Commits: prefixed `feat:`, `fix:`, `chore:`, `docs:` + short description.
- Every change goes through a pull request with at least 1 reviewer.
- New code: ≥80% test coverage.
- Definition of Done: code reviewed and merged with no conflicts, tests passing, CI green, docs updated.

## Build & Test Commands

- Care Platform API: `mvn -f care-platform-api/pom.xml verify`
- Support Assistant Service: `mvn -f support-assistant-service/pom.xml verify`
- Frontend: `cd frontend && npm ci && npm test && npm run build`
- Single backend test: `mvn -f care-platform-api/pom.xml test -Dtest=NotificationOutboxProcessorTest` (or `-Dtest='Class#method'`; same for the other module). Use `test`, not `verify`, or the coverage gate fails.
- Single frontend test: `cd frontend && npx vitest run src/api.test.js` (add `-t "<name>"` for one case; `npm run test:watch` to watch).
- Browser tests: `cd frontend && npm run test:e2e` (Playwright, `frontend/e2e/`). CI does not run them.
- Toolchain: JDK 21, Maven 3.9+, Node 20 (CI version). No linter is configured.
- Full stack locally: `docker compose up --build` (see `README.md` for ports and local-dev instructions without Docker).
- Coverage reports: `care-platform-api/target/site/jacoco/index.html`, `support-assistant-service/target/site/jacoco/index.html`.
- CI runs the same build+test commands for all three components plus a Docker Compose smoke test: `.github/workflows/ci.yml`.

For Claude Code sessions, the equivalent repeatable actions are available as skills:
`run-app` (start/stop the stack), `run-tests` (run all three test suites), and `verify-app`
(end-to-end smoke check mirroring the CI job) — see `.claude/skills/`.

## Where to Look in docs/geral.md

| Topic | Section(s) |
|---|---|
| Component boundaries & internal layering | ADR-003, ADR-004, §8.2 |
| Auth & RBAC | ADR-007, Security and Privacy Assessment §3 |
| AI integration, scope & guardrails | ADR-008, ADR-009, Responsible AI Opportunity Assessment |
| Privacy, data tiers, retention | ADR-010, Security and Privacy Assessment §2, §5 |
| Failure handling & resilience | ADR-011 |
| External data source integration | ADR-013, `docs/US39-external-data-source-spike.md` |
| Non-functional requirements | Non-Functional Requirements (FURPS+) |
| Personas & user journeys | Personas, User Journeys |
| Backlog, epics, release plan | Product Backlog, Epics, Release Plan |

## TODO — Not Yet Defined

- CI (`.github/workflows/ci.yml`) builds, tests, and runs a Docker Compose smoke test for all three components. Both Maven modules already fail `mvn verify` below 80% line coverage (JaCoCo `check`, bound to the `verify` phase); the frontend has no equivalent coverage gate yet.
- Definition of Done is a written agreement, not fully enforced by tooling yet (required checks on the PR, lint, frontend coverage gate).
- Service-to-service authentication between the two backend components — see Open Decisions below.
- Retention/deletion automation (account closure, support-request purge) described in the docs is not yet implemented.

## Open Decisions (do not resolve unilaterally — track via team discussion / a future ADR)

### Service-to-service authentication (Care Platform API ↔ Support Assistant Service)

The assistant must only ever obtain data the authenticated end user is allowed to see; only the Care Platform API uses Spring Security so far. Options to evaluate:

1. **Propagate the end user's JWT** from the frontend, through the Support Assistant Service, to the Care Platform API on every call.
   - *Pros:* simplest; reuses the Care Platform API's existing JWT validation and RBAC checks as-is, so the assistant can never read more than the user could.
   - *Cons:* couples the assistant's call lifetime to the user's token validity/expiry; the token must be forwarded carefully (never logged or persisted).
2. **Service-to-service credentials (OAuth2 client-credentials or a dedicated service JWT) plus the user's identity passed as a separate claim/header.**
   - *Pros:* decouples "is this caller really the Support Assistant Service" from "which user is it acting for"; works even for calls not directly triggered by a live user request.
   - *Cons:* more moving parts — a second credential to issue/rotate, and the Care Platform API must map the forwarded user claim to its normal authorization checks.
3. **Static internal API key / shared secret** between the two services, with user identity passed as a plain claim.
   - *Pros:* least implementation effort.
   - *Cons:* weakest model — a long-lived static secret is hard to rotate and dangerous if leaked; doesn't fit Spring Security's token-based model well; not recommended beyond throwaway prototyping.

**Recommendation:** Option 1 for the current scope — no new trust mechanism is needed, and it directly guarantees the assistant inherits the calling user's authorization. Revisit Option 2 if the assistant ever needs to call the Care Platform API outside of a live user request (e.g. a background job).
