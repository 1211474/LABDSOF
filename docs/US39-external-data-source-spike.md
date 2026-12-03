# US39 — Spike: Choose the External Data Source

**Story:** As the team, we want to decide which external data source to integrate, so that we
can plan the integration.

**Status:** Decided. This is a decision record (spike), not an implementation — see US40 for the
integration itself, and `ADR-013` in `docs/geral.md` for the architectural write-up.

## 1. Problem

Today every `SupportService` row in the Care Platform API comes from exactly one place:
provider-submitted data, entered by a verified organisation's own staff and kept current (or
not) at their discretion. There is no second, independent signal. Epic E6 (Service information)
asks for one: an external data source that enriches what's shown to caregivers beyond whatever
providers have bothered to update.

## 2. Constraints that shape the choice

Pulled from `CLAUDE.md`'s inviolable rules and the existing ADRs — any candidate has to survive
all of these, not just be "useful data":

- **No PHI, coarse tags only.** Whatever we ingest must be non-sensitive, operational facts
  about a service (name, rough location, hours, phone) — never clinical/medical records.
- **Tier 3 only crosses into anything AI-facing.** Not directly relevant to ingestion itself, but
  if the data later reaches the Support Assistant Service's grounding step, it must already be
  Tier 3 (public/operational) — which coarse service-directory data naturally is.
- **No availability guarantees (ADR-011, R-01/R-02).** We can't present an external feed's data
  as confirmed-current. Every result still needs a "confirm by phone" disclaimer regardless of
  provenance.
- **Care Platform API stays the sole DB owner (ADR-004).** Ingestion has to land inside
  `care-platform-api`, through its own repository layer — not as a side-channel the frontend or
  Support Assistant Service reaches around it.
- **Graceful degradation (ADR-011).** A sync failure against the external source must never break
  or block the core search path. Existing provider data must be untouched if the external source
  is slow, wrong, or down.
- **Portugal-relevant.** The product is a Portuguese caregiver-support platform (`coarseLocation`
  values like "Boavista", "Campanhã"); the source should cover Portuguese localities and the
  service types we already model (`PHARMACY`, `DAY_CENTRE`, `ADAPTED_TRANSPORT`, `HEALTH_CENTRE`,
  `HOME_SUPPORT`).
- **No new secrets/cost burden for a class project.** Should be free, not require a paid API key
  or a business-verification process, consistent with how the Gemini integration already treats
  `LLM_API_KEY` as optional (empty key just disables the feature, same expectation here).

## 3. Candidates considered

| Candidate | What it is | Fit |
| --- | --- | --- |
| **dados.gov.pt (Portuguese national open data portal)** | Government-run open data catalogue; publishes datasets from INFARMED, ACSS/SNS and municipalities (pharmacy registries, health-unit directories, etc.) through one consistent **CKAN REST API** (`/api/3/action/datastore_search`). | **Chosen.** Free, no auth for public datasets, covers exactly the service types we need (pharmacies via INFARMED, health centres via ACSS/SNS), and — critically — one client speaks to *many* datasets because CKAN's API shape is the same regardless of which agency published the data. |
| INFARMED's own pharmacy endpoints directly | INFARMED (medicines authority) separately exposes pharmacy and on-duty-roster data through its own site. | Rejected as the *integration point*: it's the ultimate publisher, but calling it directly means a bespoke, undocumented contract that can change without notice. Reaching it indirectly through dados.gov.pt (which already distributes INFARMED's published datasets) is one documented platform, not one per agency, at the cost of a slightly less "always fresh" dataset. |
| Google Places API / similar commercial directory | Generic business listings, worldwide coverage, opening hours, phone numbers. | Rejected: requires a billing-enabled API key (even if a free tier exists), is a generic commercial directory rather than data about *health/support services* specifically, and raises an extra vendor-dependency question the project doesn't need to take on in Release 1. |
| OpenStreetMap / Overpass API | Free, no key required, good coverage of pharmacies and amenities as point data. | Rejected for now: data quality for Portuguese health/support services is inconsistent (crowd-sourced, hours often missing/stale) and there's no verification lineage — "beyond provider updates" works better when the comparison source is an official registry, not another unverified feed. Worth revisiting later for geocoding/map display, which is a different problem than directory enrichment. |
| Municipality open-data portals (e.g. Porto's) directly | Local council open-data sites, sometimes with social/support service listings. | Rejected as the primary source: coverage is per-municipality (doesn't generalise past Porto), and most municipal open-data catalogues are *also* published through dados.gov.pt anyway — so picking the national portal already gives us a path to add a municipal dataset later without a second integration. |

## 4. Decision

**Integrate through dados.gov.pt's CKAN API**, starting with the pharmacy registry dataset
(published by INFARMED) to enrich `ServiceType.PHARMACY` records. Health-centre datasets
(ACSS/SNS, also distributed through the same portal) are an explicit, cheap follow-up once the
pharmacy path is proven — same client, same sync service, different `resourceId` and service
type in config.

### Why this wins over the alternatives

1. **One client, many datasets.** CKAN's `datastore_search` contract is identical no matter which
   government agency published the resource. We're not betting on INFARMED's specific website
   staying stable; we're betting on Portugal's open-data platform, which is the more durable
   dependency.
2. **No credentials, no cost.** Public CKAN resources are queryable with a plain `GET` and no API
   key, so there's nothing to rotate, pay for, or leak — consistent with how `LLM_API_KEY` is
   already allowed to be empty in this project without breaking anything.
3. **Matches existing service types without inventing new ones.** `PHARMACY` and `HEALTH_CENTRE`
   already exist in `ServiceType`; this just gives them a second data feed.
4. **Fits the existing trust model with zero schema surprises.** Organisation-level `verified`
   already exists to gate *contact details*, but service-level fields (`name`, `coarseLocation`,
   `operatingHours`, `contactPhone`) are already shown regardless of verification status. So
   externally sourced rows can be attached to one dedicated, clearly-named, deliberately
   *unverified* `Organisation` ("Registo Nacional de Farmácias — dados.gov.pt"), and they show up
   in search with that name as their visible `source`, automatically distinguishing them from a
   real provider in the UI — no new field or endpoint required. See US40 for the exact mechanism.

### What we're explicitly not deciding here

The exact CKAN `resource_id` and the live resource's column names are **not** pinned down in
this spike. dados.gov.pt's catalogue of resource IDs can change as datasets get re-published, and
verifying the current one requires hitting the live catalogue at integration time, not during a
documentation-only spike. US40's client is therefore built to take the resource id and the
source→field name mapping as configuration, not as a hardcoded contract — so pointing it at the
real, current resource (or swapping to the health-centre dataset later) is a config change, not a
code change. This is a deliberate scope boundary, not an oversight.

## 5. Data mapping (target shape)

External CKAN records (free-form key/value rows) map onto the existing `SupportService` fields:

| `SupportService` field | Mapped from (configurable key) | Notes |
| --- | --- | --- |
| `externalId` (new) | a configured identifier column in the dataset | Upsert key — see US40. |
| `name` | configured "name" column | Required; record skipped if blank. |
| `type` | fixed per sync run (`PHARMACY` for the pilot) | Not read from the dataset; one sync job targets one `ServiceType`. |
| `coarseLocation` | configured "location" column (e.g. município/concelho) | Falls back to a configured default locality if the dataset omits it, never left blank. |
| `operatingHours` | configured "hours" column if present | Falls back to `"Horário não disponível — confirme por telefone"` when the dataset doesn't carry hours, rather than guessing. |
| `currentStatus` | always `UNKNOWN` for this dataset | The pharmacy registry is a directory, not a live open/closed feed — we never fabricate `OPEN`/`CLOSED` from data that doesn't carry it (ADR-011, R-02). |
| `contactPhone` | configured "phone" column | Required for the Call/Contact rule; record skipped if absent. |

Records that fail required-field validation (no name, or no phone) are skipped individually and
logged — one bad row never fails the whole sync.

## 6. Proposed integration shape for US40

- A `care-platform-api` `integration.external` package: a generic CKAN client (treats records as
  a property bag addressed by configured keys, not a hardcoded column list) plus a sync service
  that upserts into `SupportServiceRepository`, scoped to the dedicated external-registry
  `Organisation` so it can never touch a real provider's rows.
- A `@Scheduled` poller, enabled/disabled and timed via config — same shape as
  `NotificationOutboxScheduler`, so the operational story (`*_ENABLED`, `*_POLL_MS` env vars) is
  consistent with the notification worker and the Gemini integration already in this repo.
- If the external source is unreachable or misconfigured, the sync step logs and no-ops; it never
  throws in a way that could affect request-handling threads or existing search results.

## 7. Risks / follow-ups for whoever implements US40

- **Resource ID and field names must be confirmed against the live dados.gov.pt catalogue**
  before pointing this at production; until configured, the sync is a documented no-op (mirrors
  how an empty `LLM_API_KEY` disables Gemini without breaking anything else).
- **Dataset refresh cadence is unknown upfront** — poll interval should be conservative (e.g.
  hours, not seconds) since open-data catalogues are not updated in real time.
- **No live "on duty / open now" signal in this dataset** — `currentStatus` stays `UNKNOWN` for
  externally sourced pharmacy rows until/unless a separate on-duty-roster dataset is integrated
  later; this is a known limitation, not a bug.
- **Health-centre enrichment (ACSS/SNS dataset) is a natural next increment**, reusing the same
  client and sync service with a different `resourceId` and `ServiceType.HEALTH_CENTRE` — not
  scoped into US40 itself.
