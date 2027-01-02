# Rede de Apoio a Cuidadores Informais

## Requirements

- Docker Engine with Docker Compose v2
- Or, for local development: JDK 21, Maven 3.9+, Node.js 20+ and PostgreSQL 16

## Run and demo the application with Docker (recommended)

```bash
docker compose up --build
```

Open <http://localhost:3000>.

This is the canonical way to run and demonstrate the system. Each teammate can run it
independently: Docker Compose starts the React frontend, both Spring Boot services and
PostgreSQL together. No public hosting, shared database or GitHub Pages configuration is needed
for a full local demo. The frontend container uses `frontend/nginx.conf` to route `/api/v1/ai/*`
to the Support Assistant Service and other `/api/*` calls to the Care Platform API.

Replace the path if the project is in a different directory.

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

The frontend uses separate hash URLs for each tool, so links can be bookmarked and opened
directly without server-side route rewrites:

| Tool | URL |
|---|---|
| Caregiver quick-access dashboard | `http://localhost:5173/#/inicio` |
| Service directory | `http://localhost:5173/#/servicos` |
| Plain-language assistant | `http://localhost:5173/#/assistente` |
| Caregiver network and support requests | `http://localhost:5173/#/rede` |
| Assisted care profile setup (in the caregiver's session) | `http://localhost:5173/#/configuracao-acompanhada` |
| Requests received by a support member | `http://localhost:5173/#/pedidos` |
| Provider service management | `http://localhost:5173/#/prestador` |
| Organisation administration | `http://localhost:5173/#/administracao` |
| Sign in | `http://localhost:5173/#/login` |

The dashboard, assisted setup, network, requests, provider and administration pages require the matching signed-in role. These
links only control navigation; the backend remains authoritative for authentication and access.
On screens narrower than 768 px, use **Menu** to open navigation; selecting a page closes it.
The menu can also be closed with Escape while navigating with a keyboard.

## Standard service search (US05)

The Care Platform API provides the caregiver's standard search and filter fallback:

```bash
curl 'http://localhost:8080/api/v1/services?type=PHARMACY&coarseLocation=Boavista'
```

Both `type` and `coarseLocation` are optional. Results are ordered by service name within
the selected filters and include the service `source`, verification state, location, status,
and `lastUpdated` timestamp. The frontend displays these trust signals and a phone contact
action for each result.

On mobile, use **Filtros de pesquisa** to expand the service type, status and accessibility
filters. The panel closes after searching while retaining the selected values. Results remain
in a single column with a direct phone action when available and a reminder to confirm availability.

### Filter by accessibility needs (US18)

Repeat `accessibilityTags` to filter by accessibility. A service must declare **every** selected tag:

```bash
curl 'http://localhost:8080/api/v1/services?accessibilityTags=wheelchair_accessible&accessibilityTags=mobility_assistance'
```

Supported tags: `wheelchair_accessible`, `hearing_assistance`, `visual_assistance`,
`mobility_assistance` and `cognitive_assistance`; any other value returns `400`. Services that have
not declared accessibility information only appear when no accessibility filter is active.
Providers of verified organisations declare the tags in their service form, through the optional
`accessibilityTags` field of `PATCH /api/v1/services/{id}/provider-status` (omit it to keep the
current tags, send `[]` to clear them).

### Filter by open or closed status (US19)

```bash
curl 'http://localhost:8080/api/v1/services?status=OPEN'
```

`status` accepts `OPEN` or `CLOSED`; any other value returns `400`. `CLOSED` also includes
temporarily closed services. Services whose status is unknown match neither value and are shown as
"Estado desconhecido". The filter uses the last status recorded for each service, not real-time
availability, so every result still asks the caregiver to confirm by phone.

### Expired information (US20)

Service information is valid until the date its provider set (US23) or, when the provider has not set
one, for a default period after its last update. Service responses include
`validUntil` and `expired`. While `expired` is `true`, the search results, the service detail and the
assistant warn that the information may be outdated and mark its status as "por confirmar".

| Variable | Default | Purpose |
| --- | --- | --- |
| `SERVICE_INFO_VALIDITY` | `30d` | Default validity period after the last update, for information without a provider-set date (e.g. `12h`, `30d`). |

### Set the validity period of an update (US23)

Every provider update must say until when the information is valid. The provider form has a required
"Informação válida até" field, sent as `validUntil` (ISO 8601):

```bash
curl -X PATCH "http://localhost:8080/api/v1/services/$SERVICE_ID/provider-status" \
  -H "Authorization: Bearer $PROVIDER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"OPEN","validUntil":"2027-06-30T18:00:00Z"}'
```

A missing, malformed or past `validUntil` returns `400` with the reason in `detail`, and nothing is
saved. A service of another organisation returns `403`. When the period ends, the information is
shown as expired without any further action.

### Correct or remove published information (US24)

A verified provider corrects its services with the same `PATCH .../provider-status` request. It also
accepts an optional `contactPhone`; a service can never be left without a telephone. To withdraw
information, name the fields to remove:

```bash
curl -X DELETE "http://localhost:8080/api/v1/services/$SERVICE_ID/provider-information?fields=OPERATING_HOURS&fields=OFFICIAL_NOTICE" \
  -H "Authorization: Bearer $PROVIDER_TOKEN"
```

- `fields` accepts `STATUS`, `OPERATING_HOURS`, `OFFICIAL_NOTICE` and `ACCESSIBILITY_TAGS`. A missing or
  unknown field returns `400`; a service of another organisation returns `403`.
- A removed status becomes unknown, so the service no longer matches the open or closed filters.
  Removed hours are shown as "Horário não indicado — confirme por telefone".
- Removing a field does not renew what stays published: it keeps the validity period it already had.
- Removals and corrections are recorded in the audit history (US25). Removing something that is not
  published changes and records nothing.

## Report a problem with a service (US28)

Signed-in caregivers can warn others from the service details page, for example that a service is
closed today:

```bash
curl -X POST "http://localhost:8080/api/v1/services/$SERVICE_ID/community-reports" \
  -H "Authorization: Bearer $CAREGIVER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"category":"CLOSED"}'
```

- `category` accepts `CLOSED`, `DIFFERENT_HOURS`, `NO_ANSWER` and `NO_CAPACITY`. There is no free text, so
  no health or personal details can be sent.
- Each caregiver has one report per service; a new one replaces it.
- Service responses list recent reports in `communityReports`, as a count and last date per category.
  They never identify who reported, and never change the official status or its last update.
- The assistant does not use these reports, because its answers come only from verified data.

| Variable | Default | Purpose |
| --- | --- | --- |
| `COMMUNITY_REPORT_VALIDITY` | `24h` | How long a report is shown (e.g. `12h`, `2d`). |

### Official information and community reports (US29)

The search results and service details show provider information and caregiver reports in separate,
titled sections. Reports are marked "Não oficial". The label next to the status says "Estado Oficial"
for verified organisations and "Fonte não verificada" for the others.

## Plain-language service navigation (US06)

The Support Assistant Service accepts a caregiver's question in plain language and translates it
into a service search over the Care Platform directory. The parser recognises Portuguese and
English service keywords, accent-insensitive locations, and open/closed intent.

```bash
curl -X POST http://localhost:8081/api/v1/ai/navigate \
  -H "Content-Type: application/json" \
  -d '{"query":"farmácias abertas perto da Boavista"}'
```

The response contains a readable `answer`, the matching `services`, a `limitations` list and an
`isFallback` flag. Only services published by verified organisations are returned; services from
unverified organisations are excluded. For example:

```json
{
  "answer": "Encontrei 1 resultado para farmácias com estado aberto perto de Boavista. Farmácia da Boavista (Boavista; estado: aberto; horário: 08:00 - 22:00; telefone: +351220000001). Confirme sempre a disponibilidade por telefone antes de se deslocar.",
  "services": [
    {
      "type": "PHARMACY",
      "coarseLocation": "Boavista",
      "currentStatus": "OPEN"
    }
  ],
  "isFallback": true,
  "limitations": [
    "A disponibilidade em tempo real não é garantida. Confirme sempre diretamente com a instituição."
  ]
}
```

The keyword answer is always available as a fallback. When a Gemini API key is configured (see
US08 below), Gemini may produce the wording instead; otherwise the endpoint runs entirely without
AI credentials. If the Care Platform API is unavailable, the endpoint returns `503` with a
`fallbackUrl` pointing to the standard service search. If the assistant is unavailable, returns an
invalid response, or takes longer than eight seconds, the frontend shows an error and links to the
standard search; it does not display a previous answer as a new result.

## Assistant and provider views on mobile (US44)

Below 768px wide, the assistant's question box and button stay fixed at the bottom of the screen while the assistant
view is open, and a new answer is scrolled into view. Each service in an answer keeps its "Ligar agora" (call) button.
The provider view fits the screen width without horizontal scrolling. From 768px up the layout is unchanged.

## Forms and dashboard on mobile (US43)

Below 768px wide, the login, care profile (own, shared and assisted setup), emergency contact and support request forms
show one full-width field per row with its label above. Their submit button stays at the bottom of the screen while the
form is in view, above the on-screen keyboard. The quick-access search shortcuts use two columns, or one below 360px.
From 768px up the layout is unchanged.

## Contact a service (US11)

Each service result, including results from the assistant, provides a telephone link when a contact
number is available. The link opens the device's calling application, and the notice beside it
reminds caregivers to confirm availability directly. If no number is available, no call link is shown.

## Quick-access dashboard (US17)

Caregivers land on `#/inicio` after signing in. One tap on a shortcut searches for that service type
in the zone saved in their profile (or in all zones if there is no profile) and moves focus to the
results. Their emergency contacts are shown on the same page as call links. If a search finds
nothing or fails, the results area shows those contacts again; an empty zone search also offers the
same search in all zones.

## Assisted care profile setup (US27)

A family member can help a caregiver set up their profile and initial emergency contacts **inside the
caregiver's own signed-in session**, at `#/configuracao-acompanhada` (linked from the caregiver
dashboard and from `A minha rede`). This is assisted onboarding, not cross-account delegation (US26).

The guided flow has three steps, all using the existing caregiver-only endpoints:

1. **Perfil básico:** display name, phone number and coarse location (neighbourhood/parish, never an exact
   address). Saving requires ticking the caregiver consent checkbox and calls `POST /api/v1/caregivers`
   (or `PATCH /api/v1/caregivers/{id}` when a profile already exists; `409` on create falls back to
   reloading `/me` and updating). Once saved, the wizard never overwrites later edits with stale loads.
2. **Contactos de emergência:** add or remove emergency contacts (`displayName` and `phoneNumber`
   required; `relationship` and `email` optional). Each change is persisted immediately via
   `POST`/`DELETE /api/v1/caregivers/{id}/emergency-contacts[/{contactId}]`. Saving an `email` matching a
   `SUPPORT_MEMBER` account lets that person answer support requests later (US21). At least one saved
   contact is required before continuing to review. Each contact shows a `Ligar` (`tel:`) link.
3. **Rever e concluir:** summary of the data already saved and a reminder to confirm with the caregiver
   before handing over the session on a shared device. Finishing returns to `#/inicio` with the updated
   location and contacts ready for support requests.

No backend endpoint, role or schema changes were needed: the backend keeps enforcing `CAREGIVER` role
(`403` for other roles) and ownership of the profile and emergency contacts (`403` for another
caregiver's id), and `401` without a token. Anonymous or non-caregiver visitors to the URL only see the
access prompt, and API errors are shown in Portuguese without discarding entered fields.

## Create a support request (US12)

Signed-in caregivers can select one of their emergency contacts, choose a predefined practical
non-medical task, enter a neighbourhood or parish and specify when help is needed. The frontend
sends only those fields to `POST /api/v1/support-requests`; the Care Platform API checks that the
selected contact belongs to the authenticated caregiver and creates the request with its
notification outbox entry in the same transaction. The confirmation distinguishes a created
request from a pending or delivered notification. Do not enter medical details or an exact address.

## Give a family member access to a care profile (US26)

In **A minha rede**, a caregiver can let a family member help with their profile. The family member
signs in with their own caregiver account and opens it from **Perfis partilhados consigo**; they do
not need a care profile themselves.

| The family member can | Only the caregiver can |
| --- | --- |
| View and edit the profile, care recipients and emergency contacts | Grant and revoke access |
| | See and create support requests |

```bash
curl -X POST "http://localhost:8080/api/v1/caregivers/$CAREGIVER_ID/access-grants" \
  -H "Authorization: Bearer $CAREGIVER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"email":"family@example.com"}'
```

- `GET` and `DELETE /api/v1/caregivers/{id}/access-grants[/{grantId}]` list and revoke access.
  Access is checked on every request, so revoking takes effect immediately.
- `GET /api/v1/caregivers/shared-with-me` lists the profiles shared with the signed-in user, and
  `GET /api/v1/caregivers/{id}` opens one.
- The response is the same whether or not an account with that email exists. The caregiver's own email
  returns `400` and a repeated one `409`.

## Verify provider organisations (US15)

Only a `PLATFORM_ADMIN` can change an organisation's verification status. To create the initial
administrator, set both `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD` in the untracked local
`.env` file or deployment secret store, then start the Care Platform API. The bootstrap creates the
account only if that email is absent; if it already belongs to a non-admin, startup fails instead
of changing its role. Once created, remove the bootstrap values from the environment. This is a
bootstrap mechanism, not a public admin-registration endpoint.

After signing in as an administrator, the frontend shows a **Verificação de organizações** panel
for all registered organisations. Admins can update an organisation's
public email, telephone number, website and coarse location there. These details are returned in
public service responses and shown to all users only while the organisation is verified. Revoking
verification immediately hides them from public responses; administrators can still review and edit
them through an admin-only endpoint. Exact street addresses are not stored; opening hours and
service-specific contact numbers remain on each service. The verify/revoke and edit operations call
the Care Platform API, which remains the authoritative authorization check:

The admin panel reads organisation details from the protected
`GET /api/v1/admin/organisations` endpoint. Public service responses return organisation contact
fields as `null` until the organisation is verified.

```bash
curl -X PUT http://localhost:8080/api/v1/admin/organisations/<organisation-id>/verification \
  -H "Authorization: Bearer <platform-admin-token>" \
  -H "Content-Type: application/json" \
  -d '{"verified":true}'
```

Set `verified` to `false` to revoke verification. The response includes the organisation's
verification state and `verifiedAt` timestamp (null after revocation). Repeating the same request
does not change that timestamp. Update the public details with an admin-only `PATCH` request:

```bash
curl -X PATCH http://localhost:8080/api/v1/admin/organisations/<organisation-id> \
  -H "Authorization: Bearer <platform-admin-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "officialEmail":"contact@example.org",
    "officialPhone":"+351 220 000 000",
    "website":"https://example.org",
    "coarseLocation":"Boavista"
  }'
```

Omitted or `null` fields are unchanged; an empty string clears an optional field. Public service
results expose the verification state and the organisation's public contact details. The
provider-to-organisation assignment and status-publishing workflow are outside US15.

## Audit history of service information (US25)

Every provider save on a service writes audit entries in the same database transaction, so a change
cannot be committed without its history, or the reverse. There is one entry per changed field, with
the actor, the action (`UPDATE`, `REMOVE` when a value was cleared, `CONFIRM` when the provider saved
without changing anything) and the timestamp. Only a `PLATFORM_ADMIN` can read it, in the
**Histórico de alterações** panel or through the API, newest first:

```bash
curl http://localhost:8080/api/v1/admin/services/<service-id>/audit \
  -H "Authorization: Bearer <platform-admin-token>"
```

- Entries are append-only: the API has no write endpoint and PostgreSQL triggers reject `UPDATE`,
  `DELETE` and `TRUNCATE` on `service_audit_entries`.
- The actor is shown by account reference, role and organisation, never by email. The text of an
  official notice is not copied; the entry only says that it was updated or removed.
- The external data sync (US40) is not a provider action and is not audited.

## Answer grounding in verified data (US07)

Before any answer text is produced, the navigator runs a grounding step over the application
records:

1. `VerifiedServiceGrounding` reads matching records from the Care Platform API and keeps only
   records from verified organisations with a recognised service type. Unsupported service types
   and unverified organisations are dropped.
2. Each remaining record is projected onto `GroundedService`, an explicit allowlist of fields:
   `id`, `name`, `type`, `coarseLocation`, `operatingHours`, `currentStatus`, `contactPhone`,
   `verified`, `lastUpdated` and `source`. Internal fields such as `organisationId` never leave
   the grounding layer.
3. The readable answer and the returned `services` are built only from those projected records.
   Unknown statuses are labelled `desconhecido`; no availability is claimed beyond the stored
   `currentStatus`, and the answer always asks the caregiver to confirm by phone.

Every response includes `sourceContext` with the provenance, retrieval time, allowlisted fields
and number of grounded records:

```json
{
  "sourceContext": {
    "source": "Diretório de serviços verificado da plataforma",
    "retrievedAt": "2026-11-17T10:00:00Z",
    "allowedFields": ["id", "name", "type", "coarseLocation", "operatingHours", "currentStatus", "contactPhone", "verified", "lastUpdated", "source", "expired"],
    "recordCount": 1
  }
}
```

The UI shows this source line and each result's last-update date.

## AI guardrails and Gemini integration (US08)

The Support Assistant Service now has both an **input guardrail** and an **output guardrail** around
the model call. Medical diagnoses, prescriptions, treatment advice and emergencies are refused
before any directory lookup or model request is made:

```bash
curl -X POST http://localhost:8081/api/v1/ai/navigate \
  -H "Content-Type: application/json" \
  -d '{"query":"tenho dor no peito, preciso de uma ambulância"}'
```

The response has no service results and contains a `refusal` object with the category and the
human contacts to call (`112` and SNS 24 `808 24 24 24`). The UI renders those as `tel:` links and
keeps the same source context and limitation notices as a normal answer.

For other questions, Gemini is used only when a key is present:

| Variable | Default | Purpose |
| --- | --- | --- |
| `LLM_ENABLED` | `true` | Master switch for model calls. |
| `LLM_API_KEY` | empty | Google AI Studio API key. Empty key disables Gemini. |
| `LLM_MODEL` | `gemini-3.1-flash-lite` | Model name passed to `generateContent`. |
| `LLM_BASE_URL` | `https://generativelanguage.googleapis.com` | API origin. |
| `LLM_TIMEOUT_MS` | `20000` | Read timeout for the provider call. |

Put the key in `LLM_API_KEY` (for example in a `.env` file used by `docker compose`) — it is sent in
the `x-goog-api-key` header and is never logged or returned to the frontend.

The model receives only public, operational service facts: name, type, coarse location, opening
hours, stored status, whether it has expired and last-updated timestamp. Service IDs, telephone numbers, care-profile
data and any other personal fields never leave the system boundary. The generated text is then
validated: it must mention a grounded service, must not contain a telephone number or medical
advice, and must not invent its own source line. If validation fails, the provider is unavailable,
or no key is configured, the deterministic grounded answer is returned with `isFallback: true`.
Every response still includes `sourceContext`, `limitations` and a Call/Contact action.

### Secrets and local API key setup

Nothing secret is committed. `.env` is gitignored; `.env.example` is the template. To use Gemini
locally:

1. Create an API key at <https://aistudio.google.com/apikey> (Google AI Studio).
2. Edit the local `.env` file and set `LLM_API_KEY=AIza...`.
3. Restart the assistant: `docker compose up -d --build` (or
   `docker compose restart support-assistant-service` if the container already exists).
4. Check the grounded answer with the `/api/v1/ai/navigate` curl above. `isFallback: false` means
   Gemini produced the wording; `true` means the deterministic fallback was used.

Leaving `LLM_API_KEY` empty is fine: the assistant then serves only grounded deterministic answers,
which is what CI does. For GitHub, store `LLM_API_KEY` under **Settings > Secrets and variables >
Actions** (or in the `staging`/`production` environments) if a deployed instance should use
Gemini. Do the same for `POSTGRES_PASSWORD` and any other deployment credential; the passwords in
`docker-compose.yml` and `.env.example` are local-development defaults only. If a key is ever
exposed, revoke and rotate it in Google AI Studio immediately.

## Accept or decline a support request (US21)

People in a caregiver's support network answer with their own `SUPPORT_MEMBER` account. A request is
assigned to the account whose email matches the optional `email` the caregiver saved on the contact.
Without a matching email, the contact is still notified but cannot answer in the platform.

- `GET /api/v1/support-requests/assigned` lists the requests assigned to the signed-in support
  member. It exposes only the caregiver's display name, the task, the coarse zone and the time.
- `PATCH /api/v1/support-requests/{id}/status` with `{"status":"ACCEPTED"}` or
  `{"status":"DECLINED"}` records the answer, who gave it and when. Any other signed-in user gets
  `403`. An answer is final: repeating it is harmless, changing it returns `409`.

There is no sign-up yet, for any role. For local demos, the migrations create `rui@example.com` as a
support member, with the same demo password as the other demo accounts.

After a contact declines a request, the caregiver can choose **"Pedir a outro contacto"** on the
dashboard. This creates a separate request with the same task, zone and time, while keeping the
declined request in the history. The contact who declined is excluded from that choice.

## Cancel and expire support requests (US50)

Caregivers can cancel requests from the dashboard (`#/inicio`, **"Os meus pedidos de apoio" → "Cancelar pedido"**)
or via the API. New request statuses `CANCELLED` and `EXPIRED` appear as `Cancelado` and `Expirado` on the
dashboard. In the acceptance criteria, **OPEN** means a request nobody has accepted yet — `CREATED`,
`NOTIFIED`, `NOTIFICATION_FAILED` or, for volunteer requests (US46), `OPEN` in `SupportRequestStatus`.

- `PATCH /api/v1/support-requests/{id}/cancel` — `CAREGIVER` role only (`401` unauthenticated, `403` other
  roles). The backend checks ownership by the authenticated caregiver's email: another caregiver's
  request or an unknown id returns `404`.
  - From `CREATED`, `OPEN`, `NOTIFIED`, `NOTIFICATION_FAILED` or `ACCEPTED`, the status becomes `CANCELLED` and
    returns `200` (`SupportRequestResponse`). Repeating the cancellation is idempotent: it still returns
    `200`/`CANCELLED` and never enqueues a duplicate cancellation notification.
  - `DECLINED` or `EXPIRED` requests cannot be cancelled (`409`).
- **Cancellation notification (transactional outbox):** the `CANCELLED` status change and a
  `notification_outbox` row with `kind = REQUEST_CANCELLED` are saved in the **same transaction**. The
  notification is addressed to the request's recipient contact (the assigned volunteer's contact when
  the request had been accepted) with coarse, non-sensitive details. Any initial `REQUEST_CREATED` outbox
  row still `PENDING` is marked `CANCELLED` so an undelivered request is not sent after cancellation.
  The existing outbox processor delivers the cancellation with bounded retries and the unique
  `delivery_key` (derived deterministically from the request id), and never changes the request's status
  to `NOTIFIED`/`NOTIFICATION_FAILED` for a cancellation notification. In `SupportRequestResponse`, the
  `notification` field continues to report the initial (`REQUEST_CREATED`) outbox.
- **Scheduled expiry:** `SupportRequestExpiryScheduler` runs `SupportRequestExpiryService` on a fixed
  delay and uses the injected `Clock` to set `neededAt <= now` `OPEN` requests to `EXPIRED`, also
  suppressing their still-`PENDING` initial notifications. `ACCEPTED` requests (and `DECLINED`/
  `CANCELLED`/`EXPIRED`) are never expired.
- **Inboxes and late answers:** `GET /api/v1/support-requests/assigned` excludes `CANCELLED`, `EXPIRED`,
  and past-due unanswered requests (the latter already disappear even before the scheduled job runs).
  Answering a cancelled, expired or past-due unanswered request via `PATCH /{id}/status` returns `409`,
  and late outbox delivery results never overwrite `CANCELLED` or `EXPIRED`.

Flyway migration `V24__support_request_cancel_expire.sql` adds `notification_outbox.kind`
(`VARCHAR(30) NOT NULL DEFAULT 'REQUEST_CREATED'`) plus supporting indexes; status columns are already
`VARCHAR`, so `CANCELLED`/`EXPIRED` need no column type change.

| Variable | Default | Purpose |
| --- | --- | --- |
| `SUPPORT_REQUEST_EXPIRY_WORKER_ENABLED` | `true` | Enables the scheduled request-expiry job. |
| `SUPPORT_REQUEST_EXPIRY_POLL_MS` | `60000` | Delay between expiry checks (milliseconds). |

## Service closure notifications (US32)

Caregivers can mark the services they rely on (`GET`/`PUT`/`DELETE /api/v1/caregivers/me/relied-services[/{serviceId}]`)
and receive an alert when one of them closes:

- All endpoints require the `CAREGIVER` role (`401` unauthenticated, `403` other roles or a user without a
  caregiver profile). Following a service is idempotent and returns the service with only public/operational
  fields (`serviceId`, `name`, `type`, `coarseLocation`, `currentStatus`, `contactPhone`, `verified`,
  `officialNotice`, `lastUpdated`, `validUntil`, `expired`, `reliedSince`); unknown services return `404`.
- Unfollowing is idempotent and returns `204`. It also cancels any still-`PENDING` closure alerts for that
  caregiver and service; already delivered or permanently failed alerts stay in the history.
- When a provider updates a service from a non-closed state to `CLOSED` or `TEMPORARILY_CLOSED`, the same
  transaction enqueues one `SERVICE_CLOSURE` row per relying caregiver — after the audit record, so a failed
  audit update rolls back the alerts too. Repeating the same closed state does not notify again, while reopening
  and closing again starts a new episode with a new deterministic `delivery_key`. The outbox processor delivers
  with the existing bounded retries and idempotency; these rows have no `support_request_id` and never touch any
  support request's state.
- `GET /api/v1/caregivers/me/closure-notifications` lists the caregiver's closure alerts (`SERVICE_CLOSURE`, not
  cancelled), newest first, including the notification delivery status. The alert message is pt-PT and contains
  only the service name, coarse location and closed/temporarily closed wording; it never exposes caregiver names,
  phone numbers or emails.
- Dashboard (`#/inicio`) sections **"Alertas de fecho"** and **"Serviços que acompanho"** show alerts and
  followed services, with **"Procurar alternativa"** (opens the public search filtered by the service type and
  coarse location, status `OPEN`), **"Ver detalhes"**, **"Ligar"** and **"Deixar de acompanhar"**. Service
  details offer **"Avisar-me se este serviço fechar"** / **"Deixar de acompanhar"**.

Flyway migration `V26__service_closure_notifications.sql` makes `notification_outbox.support_request_id`
nullable, adds `service_id`/`caregiver_id` and the recipient check constraint, and creates
`caregiver_relied_services` with its unique `(caregiver_id, service_id)` link.

A request without a recipient contact (a volunteer request, or one whose contact was removed) is
cancelled without a cancellation notification.

## Volunteer profile registration (US45)

Users with the `VOLUNTEER` role can manage their own volunteer profile:

- `POST /api/v1/volunteers` creates the signed-in volunteer's profile (`201 Created`, `409 Conflict` if one already exists).
- `GET /api/v1/volunteers/me` returns the signed-in volunteer's profile (`404 Not Found` if not yet created).
- `GET /api/v1/volunteers/{id}` and `PATCH /api/v1/volunteers/{id}` return or update the profile only for its owner (`403 Forbidden` for any other volunteer or role, `401 Unauthorized` when unauthenticated).
- `district` must come from the closed list of Portugal's 18 districts + 2 autonomous regions (`District` enum), `supportTypes` from coarse non-medical tags (`VolunteerSupportType` enum: `COMPANIONSHIP`, `TRANSPORT`, `SHOPPING`, `PHARMACY_PICKUP`, `MEAL_PREPARATION`, `OTHER_NON_MEDICAL`), and `notificationsEnabled` toggles eligibility for new requests.
- `vettingStatus` defaults to `PENDING` (see draft **ADR-014** in `docs/geral.md`) and cannot be supplied by the client. Volunteers are eligible for requests only when `vettingStatus == APPROVED` and `notificationsEnabled == true`.
- Migration `V23__volunteer_profile.sql` follows `V22__removable_emergency_contacts.sql` and seeds demo account `ines@example.com` (`VOLUNTEER`, same demo password as the other demo accounts). Flyway migration `V24__support_request_cancel_expire.sql` adds the US50 outbox kind and expiry indexes; `V25__volunteer_support_requests.sql` adds volunteer request support; `V26__service_closure_notifications.sql` adds the US32 relied-services table and closure outbox columns; `V27__community_reports.sql` adds the US28 community reports table; `V28__support_request_batches.sql` groups requests sent to multiple contacts.

## Request support from volunteers (US46)

When their usual network fails, a caregiver can ask the volunteers of a district for help, with the
**"Pedir apoio a voluntários"** form on `#/rede`, next to the request to a contact.

- `POST /api/v1/support-requests/volunteers` — `CAREGIVER` role only (`401` unauthenticated, `403`
  other roles). Body: `district` (`District`), `supportType` (`VolunteerSupportType`), `neededAt` and an
  optional `note`. It returns `201` with a request in the `OPEN` state and `audience: "VOLUNTEERS"`.
- Unknown or missing values, a `neededAt` that is not in the future, a note over 200 characters (after
  trimming) or any other field give `400`. There is no document upload. The form asks not to write health
  or personal data in the note and shows "Em caso de emergência ligue 112".
- A caregiver can have at most 3 volunteer requests `OPEN` and not yet past due; a fourth gets `409`.
  Cancelled, expired and past-due requests, and requests to contacts, do not count. The caregiver row is
  locked while counting, so simultaneous requests cannot exceed the limit.
- Each request creates a `VOLUNTEER_REQUEST` outbox row in the same transaction for every approved
  volunteer with notifications enabled whose district and support type match. The notification is
  addressed to the volunteer's registered email; its message contains only the support category, district
  and requested time, never the caregiver's identity or the optional note. A stable key derived from the
  request and volunteer makes redelivery idempotent, and retries use the existing bounded outbox policy.
  The creation response includes `volunteerNotificationsQueued`; when it is `0`, the form offers the
  standard service directory as an alternative. The current delivery gateway records notifications in its
  internal idempotency ledger and does not yet send real email.
- When the first eligible volunteer accepts the request (US49), any broadcast notifications still pending
  are cancelled in the same transaction, so other volunteers are not alerted to a request that is no longer
  available. Already delivered notifications cannot be recalled.
- The request is listed, cancelled and expired like any other (US50). Responses for requests to contacts
  are unchanged; `audience`, `district` and `note` only appear on volunteer requests, whose
  `notification` is `null`.
- Available requests appear in the volunteer inbox (US48, on `#/voluntario`).
- Once a volunteer accepts (US49), the response also has `volunteer`, with their name and phone.

```bash
curl -X POST http://localhost:8080/api/v1/support-requests/volunteers \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <caregiver-token>" \
  -d '{"district":"PORTO","supportType":"SHOPPING","neededAt":"2027-12-01T10:00:00Z"}'
```

Flyway migration `V25__volunteer_support_requests.sql` adds `support_requests.audience` (existing rows
are `CONTACT`), `district` and `note`.

## Volunteer request inbox (US48)

Volunteers open their default `#/voluntario` view to see how many new requests are available and the
list of requests they can help with:

- `GET /api/v1/volunteers/me/inbox` — `VOLUNTEER` role only (`401` unauthenticated, `403` other roles).
  It returns `{ "newRequests": n, "requests": [...] }` where each request has only `id`,
  `supportType`, `district`, `districtLabel`, `neededAt` and `createdAt`. The caregiver's name,
  contact, address and note are never included. Requests are ordered by the soonest `neededAt`.
- Only `OPEN` volunteer requests in the volunteer's district whose support type matches one of the
  profile's support types and whose `neededAt` is still in the future are listed. A request accepted by
  someone else, cancelled, expired or past due is no longer shown.
- Per draft **ADR-014**, the inbox is empty unless the volunteer is eligible for requests
  (`vettingStatus == APPROVED` and `notificationsEnabled == true`). A volunteer without a profile also
  gets an empty inbox (`200`). Saving the profile refreshes the inbox in the UI.
- The list has no caregiver identity or exact address and no document upload; request fields are
  coarse tags only.

```bash
curl http://localhost:8080/api/v1/volunteers/me/inbox \
  -H "Authorization: Bearer <volunteer-token>"
```

No new database migration is needed: the inbox query uses the existing `support_requests` columns
from US46.

## Accept a volunteer request (US49)

On `#/voluntario`, an eligible volunteer can accept a request from the inbox. Only then do the two
sides see each other's contact:

- `PATCH /api/v1/volunteers/me/inbox/{id}/accept` returns the accepted request with the caregiver's name
  and phone and the note. Repeating it is harmless for the volunteer who already has the request.
- The caregiver sees the volunteer's name and phone, with a call link, in "Os meus pedidos de apoio".
- `GET /api/v1/volunteers/me/accepted-requests` lists what the volunteer accepted, until 24 hours after
  the agreed time.
- If the caregiver cancels, both stop seeing the contact, the volunteer sees that the request was
  cancelled, and a cancellation notification for them goes to the outbox.
- Volunteers need a name and phone in their profile (`displayName` and `phoneNumber`, optional when
  saving the profile). The caregiver's form and the volunteer's confirmation say what will be shared.

| Status | When |
| --- | --- |
| `401` / `403` | No session / not a volunteer, or the volunteer is not eligible (not approved, or notifications off) |
| `404` | Unknown request, or one the volunteer could not see in their inbox (other district or support type) |
| `409` | Already accepted by someone else, cancelled, or past its time |
| `422` | The volunteer's profile has no name or phone |

There is still no way to approve volunteers in the application (draft ADR-014). For a local demo, after
creating the volunteer's profile:

```bash
docker compose exec db psql -U careplatform -d careplatform \
  -c "UPDATE volunteer_profiles SET vetting_status = 'APPROVED'"
```

Flyway migration `V29__volunteer_contact_details.sql` adds `volunteer_profiles.display_name` and
`phone_number`.

## Support-request notifications (US14)

Support requests are created with their notification outbox row in the same database transaction:

```bash
curl -X POST http://localhost:8080/api/v1/support-requests \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <caregiver-token>" \
  -d '{"recipientContactId":"<backup-contact-id>","taskCategory":"PHARMACY_PICKUP","coarseLocation":"Boavista","neededAt":"2026-12-01T10:00:00Z"}'
```

`GET /api/v1/support-requests/{id}` returns the request status and its notification status
(`PENDING`, `SENT` or `PERMANENTLY_FAILED`), attempt count, last error and delivery timestamp. Only
the owning caregiver can read a request.

The background poller retries failed deliveries with exponential backoff, stops after the bounded
attempt limit, and records a stable delivery key. The delivery gateway is idempotent for that key, so
a retry or a redelivered outbox row never creates a duplicate notification. Once all attempts are
exhausted, the request is marked `NOTIFICATION_FAILED` and the API explicitly surfaces the
`PERMANENTLY_FAILED` notification status and last error. Messages contain only coarse, non-sensitive
task details; destination and message content are never logged.

For several contacts, `POST /api/v1/support-requests/batch` accepts the same task details and a
`recipientContactIds` array with at least two distinct contacts belonging to the caregiver. It
creates one request and one outbox notification per contact atomically; each response includes their
shared `batchId`. When one contact accepts, every still-open request in that batch is cancelled.
Pending initial notifications are suppressed, and contacts who already received the request get a
cancellation notification through the outbox. A later answer to a cancelled request is rejected.

When a caregiver removes an emergency contact, the requests sent to it stay in the history without
the contact (`recipientContactId` is `null`), and its phone number is erased from the outbox. A
notification that was not sent yet is cancelled and shown as `PERMANENTLY_FAILED`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `NOTIFICATION_WORKER_ENABLED` | `true` | Enables the polling worker. |
| `NOTIFICATION_POLL_MS` | `5000` | Delay between polls. |
| `NOTIFICATION_MAX_ATTEMPTS` | `3` | Bounded delivery attempts. |
| `NOTIFICATION_BACKOFF_MS` | `30000` | Base backoff, doubled after each failed attempt. |

The current gateway is an internal, durable idempotency ledger. It can be replaced by a real
SMS/email/push provider without changing the outbox contract, provided that provider also deduplicates
on the delivery key.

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

Frontend end-to-end tests (Playwright, in `frontend/e2e/`). By default they start the Vite server and mock the API:

```bash
cd frontend
npx playwright install chromium   # first time only
npm run test:e2e
```

`full-stack.spec.js` only runs against a running stack. It writes to its database, so use a disposable one:
`E2E_BASE_URL=http://localhost:3000 npm run test:e2e`.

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
