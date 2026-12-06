# Sprint Review – Sprint 1

**Period:** 13/11/2026 – 06/12/2026 · **Scope:** 97 points · **Result:** 97/97 completed on 05/12 (see `BURNDOWN_SPRINT1.md`)

## Attendees
- [ ] [@Filipe Magalhães](#user_mention#105690257)
- [ ] [@Carlos Lopes](#user_mention#246088811)
- [ ] [@gui](#user_mention#105690241)
- [ ] [@Manuel Sá](#user_mention#105690242)

## Summary
Sprint 1 delivers a coherent end-to-end product for the entire planned scope (US01–US16 and US33–US40), with solid test coverage and validated security guardrails. The next logical step is the request-management backlog (US17–US32). Two minor debts (generic error messages in the admin UI, friction in Docker onboarding) do not block acceptance but justify follow-up tickets.

### Scope delivered and verified
User stories **US01–US16** and **US33–US40** are implemented end to end (frontend → Care Platform API → PostgreSQL, and Support Assistant Service → Care Platform API). All of them were exercised in a recorded functional demo, covering happy paths and relevant error cases, not just code review.

*   **Access control (RBAC)** is enforced on the server at every point tested (profile, contacts, support requests, service status, organisation verification). No feature relies on hiding buttons in the frontend as a security mechanism.
*   **Transactional notification outbox** works in practice: the PENDING → SENT transition was confirmed via a direct API call within the polling window (\~6s), validating that the background worker is operational and not just designed in an ADR.
*   **Quality:** `mvn verify` passes in both backend modules, with real coverage of **95%** (Care Platform API) and **98%** (Support Assistant Service), both above the 80% JaCoCo gate. The **27 frontend tests** pass.

### Out of scope this sprint
User stories **US17–US32** (dashboard, accept/decline requests, audit history, multi-recipient requests) have no associated code. This is pure backlog for the next release, with no partial work in progress.

### What worked?
*   Full scope delivered and demonstrated end to end, not only reviewed in code.
*   Server-side RBAC and a working transactional outbox, verified in the running application.
*   Test coverage well above the quality gate in both backend modules.
*   Clear scope boundary: no half-finished work carried over.

### What didn’t work? / Points of attention
1. **Some guarantees are only provable by tests, not in the running app.** The bounded retry of the outbox (US14) and the 403/404 isolation between caregivers depend on mocking the delivery gateway, which cannot be reproduced in the running application. This is correct by design, but confidence in these guarantees depends entirely on keeping those integration tests on the CI critical path.
2. **Backend validation messages do not reach the UI with specific detail.** Editing an organisation’s website with an invalid value was tested: the backend correctly rejects it (400), but the response does not include the custom message (Spring Boot’s default behaviour, which does not expose `message` in error responses). The UI shows only a generic warning, never the exact reason for the rejection. This is an acceptable security posture (no internal details leak), but an administrator cannot tell why the operation failed. It deserves a conscious team decision: keep this behaviour, or expose validation messages in a controlled way.
3. **The Docker Compose development environment has friction on some networks.** The build fails in environments with a corporate proxy/certificate, due to a TLS problem when installing npm packages inside the container. This is not a CareBnB defect, but it can affect onboarding of other team members. The alternative local path (Postgres via Docker + `mvn` / `npm run dev` directly on the host) should be documented as a first-class fallback.

### What changes need to be made?
- [ ] Keep the integration tests for outbox retry (US14) and caregiver 403/404 isolation on the CI critical path — [@Filipe Magalhães](#user_mention#105690257)
- [ ] Decide whether to keep generic validation errors in the UI or expose validation messages in a controlled way; open a ticket if exposed — [@gui](#user_mention#105690241)
- [ ] Document the local development fallback (Postgres via Docker + `mvn` / `npm run dev` on the host) in the README — [@Manuel Sá](#user_mention#105690242)
- [ ] Open follow-up tickets for the two minor debts above (generic admin error messages, Docker onboarding friction) — [@Carlos Lopes](#user_mention#246088811)
- [ ] Plan the next sprint around the request-management backlog (US17–US32)