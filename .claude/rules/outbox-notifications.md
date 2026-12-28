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
