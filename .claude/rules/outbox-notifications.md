---
paths:
  - "care-platform-api/**"
---

# Support Request Notifications — Transactional Outbox

There is no message broker in this project. Asynchronous notifications to a caregiver's backup contact after a support request is created use a **transactional outbox** pattern:

- When a support request is created, write a corresponding outbox row in the *same database transaction* as the support request itself — never notify "fire and forget" outside that transaction.
- A background process polls/consumes pending outbox rows and performs the actual delivery (SMS/email/push).
- Delivery failures are retried a bounded number of times, not indefinitely.
- Consumption/delivery must be idempotent — a retried or redelivered outbox row must never result in a duplicate notification to the recipient (e.g. mark rows as sent/processed atomically with delivery, use a unique delivery key per row).
- Don't introduce a message broker or distributed queue for this flow unless a new, clearly justified requirement arises — this keeps the Care Platform API's failure/retry model self-contained.

Lifecycle notifications (US50 cancellation) also use this outbox, never fire-and-forget:

- A single request can have more than one outbox row: look rows up by `(support_request_id, kind)` (`REQUEST_CREATED` vs `REQUEST_CANCELLED`), never by `support_request_id` alone, and use a stable `delivery_key` so retries/repeats never duplicate a notification.
- Only `REQUEST_CREATED` outbox rows may drive `markNotified()`/`markNotificationFailed()` on the request; terminal request states (`CANCELLED`, `EXPIRED`, `ACCEPTED`, `DECLINED`) must never be overwritten by a late delivery result.

Service-closure alerts (US32) reuse the same outbox with `kind = SERVICE_CLOSURE`, `support_request_id = NULL`, and `service_id` + `caregiver_id` set:

- The alert row is written in the **same transaction** as the provider's service status update (after the audit record so a rollback removes both) and only on a transition from a non-closed state to `CLOSED` or `TEMPORARILY_CLOSED`. Repeating the closed state never notifies again; reopening and closing again is a new episode with a new deterministic `delivery_key` (`service:{id}:caregiver:{id}:episode`). The service row is locked during updates so concurrent closes cannot duplicate an episode.
- A `SERVICE_CLOSURE` row never touches any `SupportRequest` in the processor; it only moves its own outbox status. The message stays Tier 3/public (service name, coarse location, closed/temporarily closed) and is addressed to the relying caregiver's phone number, never including caregiver or contact PII.
- When a caregiver stops relying on a service, any `PENDING` `SERVICE_CLOSURE` rows for that `(service, caregiver)` are marked `CANCELLED` in the same transaction; delivered or permanently failed alerts remain as history in the caregiver's inbox (`GET /api/v1/caregivers/me/closure-notifications` excludes only `CANCELLED`).
