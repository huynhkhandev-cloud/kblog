# Test and release plan

This plan specifies future evidence for [the MVP scenarios](01-product-requirements.md#mvp-stories-and-functional-acceptance). The repository currently has the sample tests described in [current state](02-architecture.md#current-state).

## Test layers

| Layer | Harness and fixtures | Required checks |
| --- | --- | --- |
| API unit | Vitest, colocated `*.spec.ts`, Nest Test module and `vi.fn()`, controlled clock | Full transition table, role and owner predicates, grant eligibility, slug generation, Markdown allowlist, expiry boundaries, cursor bindings, 0/1 count deltas |
| Integration | Proposed separate Vitest configuration for `api/test/**/*.integration-spec.ts`, real isolated MongoDB replica set and Redis | Index uniqueness, query plans, transaction retry and rollback, leases, export, expiry without TTL sweep, cross-replica rate budgets |
| API e2e | `api/test/*.e2e-spec.ts`, Supertest and production HTTP setup with local adapters | Each [OpenAPI operation](openapi.yaml) exercises its success response, malformed inputs, allowed roles, relevant denial codes, cookies, projections and headers |
| Client components | Proposed Vitest and React Testing Library in both clients, deterministic fetch fixtures | Keyboard flows, accessible labels, initial loading, no results, stale data, rollback, abort races, reauth and role changes |
| SSR and XML | Node renderer with fixed public fixtures, HTTP fetch with scripts disabled, XML parser | Status before streaming, canonical and social tags, escaped JSON-LD, no private data, hydration parity, sitemap split boundary and RSS order |
| Browser journeys | Proposed Playwright tests with separate app and staff origins and independent users | Chromium, Firefox and WebKit on desktop plus a mobile viewport. Role locators, real cookies, history, focus and partial failures |
| Provider checks | Synthetic staging bucket, gateway test tenant and mail capture | Signed form size enforcement, version pinning, hostile content rejection, MFA assertion binding, link expiry and resend after delivery failure |

Use a single-node replica set with transactions enabled for CI and a multi-member staging set for failover. Allocate a random database and rate-key prefix per test worker. Require test-only credentials and a test namespace before any setup or cleanup. Await primary election, apply production validators and indexes, then seed fixed users and timestamps. Tear down only the worker’s namespace, close Nest, clients and connections even on failure. Use isolated virtual time for link tests. Never depend on TTL deletion timing.

## Regression matrix

| Stories | Required evidence |
| --- | --- |
| US-001, US-002, US-003, US-010 | Duplicate registration, delivery failure, expired and double-use links, two-tab renewal, stale cookie after reset, revocation after enrollment and cross-host denial |
| US-004, US-005, US-024 | Equal timestamp cursor traversal, combined facets, changed cursor scope, common terms, blank results and a hidden article absent from all fresh surfaces including its cover |
| US-006, US-007, US-008 | 50 concurrent identical adds then removes at the service layer. Test the separate per-user HTTP quota through the public ingress. One membership per tuple, no negative counts, no duplicate followed article and inaccessible bookmarks across accounts |
| US-009, US-016, US-017, US-018 | Concurrent identical reports within quota yield one 201 and remaining 200 responses with identical receipts, one activity event and one open row. Verify a new 201 after closure, a three-link pending comment, hide and clear, self-review refusal, target deletion, audit insert failure and two moderators closing one case |
| US-011, US-012, US-013, US-014, US-015 | Two tabs, simultaneous title collision, hostile Markdown test corpus, staging key reuse, image metadata removal, timeout and retry, withdrawal and stable slug after deletion |
| US-019, US-020, US-021, US-022, US-023 | Concurrent demotions, retired term lookup, stale settings write, midnight UTC totals, filtered audit access and immediate rejection of revoked staff |

Exercise all four [PATCH contracts](04-api-spec.md#partial-updates) with one-field and multi-field edits. Verify omitted values persist, explicit false is honored, clearing tags and optional IDs works, and the version advances once. Reject empty changes, unknown keys, missing version, missing admin reason and unsupported nulls. Race two writes at the same version and require one 200 and one 409. Verify invalid data or audit failure rolls back all changes, including session revocations. Repeat follow, like and bookmark POSTs and assert one membership and one applicable count or event change.

Gate on all scenario outcomes. Collect V8 coverage over all production source files including unimported files. Exclude generated types, declarations and test fixtures. Require API lines, statements and functions ≥85%, branches ≥80%. Require identity, moderation and publication policy branches ≥95%. Require each client lines, statements and functions ≥80%, branches ≥75%. Report per package and fail on a missing report.

## Release dataset

Use 10,000 synthetic accounts, 100,000 posts (70% published), 500,000 comments, 1 million interaction edges, 100,000 follows, 100 categories and 2,000 tags. Include same-millisecond releases, one tag covering 30% of publications, a high-activity article, 100,000-character drafts and redaction markers. Include 100 valid images at varied supported sizes plus invalid fixtures.

Warm up for five minutes. Run 30 minutes at 50 reads/s (40% lists, 30% detail, 20% search, 10% community) and 5 ordinary writes/s, using distributed test principals within quotas. Report request rates, p50/p95/p99 by operation, 429s, 5xx and storage job percentiles separately. Fail unexpected throttling. Record examined documents, index plans, blocking sorts and timeout rate. Reject collection scans on hot unfiltered and single-facet feed paths. Evaluate search against [NFR-01](01-product-requirements.md#non-functional-release-requirements) with representative common words.

### Cache and shared-network checks

1. Warm a canonical article and both cover sizes from two edge locations. Within 30 seconds for HTML and 300 seconds for covers, verify repeated anonymous reads bypass Node, MongoDB and S3. Confirm downstream no-store and removal of the CDN header. After expiry require a new origin check. Verify authenticated requests, query variants, errors, JSON, RSS, sitemap, private previews and console routes bypass storage.
2. Hold purge delivery, race a slow origin fill against a staff hide and request all three URLs immediately after commit. Require 404 across both locations, even when the old fill completes. Repeat for archive, deletion and cover replacement. The latter must serve the new article and reject both old cover sizes. Test an origin outage with a stale entry, a control timeout, rollback and recovery. A stale release must never be returned.
3. Simulate 100 browsers behind one trusted IP in a minute. Each makes six anonymous API reads including one search and 12 uncached cover reads. Expect zero 429s. Separately exhaust each budget with a paced load, require 429 and Retry-After on the next origin request, then confirm recovery when its window expires. Verify cache hits spend no origin budget and untrusted forwarding headers cannot change the key.

Measure five cold and five warm runs each for home, article and search under a fixed mobile network and CPU profile. Gate median lab LCP ≤2.5 s, CLS ≤0.1 and scripted interaction latency ≤200 ms. Report real field INP separately once sufficient samples exist. Test every page template with keyboard and a screen reader, 320 CSS pixels, 200% zoom, contrast, reduced motion, focus return and automated accessibility checks. Save failure traces with synthetic identities only.

## CI pipeline

1. **Checkout and reproducibility.** Use a proposed GitHub Actions matrix over api, app and console with a pinned Node 24 patch. Check lock agreement and run `npm ci` in each project after T01 adds client lockfiles. Cache npm downloads by lock digest. Restrict PR jobs to synthetic secrets.
2. **Static gates.** Run `npm run lint` and `npm run build` per project. In api also run a read-only Prettier check of src and test. `api/package.json` defines a writing format script. Use the check mode in CI. Build the additional SSR and worker entries after their introduction.
3. **Contract gates.** Validate OpenAPI 3.1 and component schemas, examples, parameter bindings, unique operation IDs, security and route parity. Check snake_case fields, operation names and type filename stems. Generate clients in CI and fail on drift. Check local Markdown links and parse and render all Mermaid blocks.
4. **Fast tests.** Use `npm test` and `npm run test:cov` in api per `api/vitest.config.ts`. Add client test and coverage commands during T01. Run independent suites in parallel with per-package gates.
5. **Service tests.** Start isolated dependencies and run the proposed integration suite plus `npm run test:e2e` as defined in `api/vitest.config.e2e.ts`. Test with real guards and request validation. Run browser smoke on PRs and the full matrix before release.
6. **Artifact promotion.** Record immutable image and static build digests, contract version, dependency report and migration checksums. Block unresolved high or critical production dependency risks. Promote the exact reviewed artifacts to staging, then require the release owner’s approval after the full matrix, restore drill and load report.

## Deployment and rollback

| Stage | Owner and action | Continue when |
| --- | --- | --- |
| Prepare | Operator confirms point-in-time recovery, snapshots object versions, captures previous artifact digests and tests the previous build on additive schema changes | Backup markers and recovery credentials verified |
| Expand | Migration identity claims lease, applies compatible indexes, seeds and resumable backfill | Counts, duplicate checks and plans pass. Stop on lease or checksum mismatch |
| Canary | Release engineer deploys compatible API and worker, then SSR and clients at 5% for 15 minutes | At least 500 synthetic or real reads, working login, publish and hide probes, no security or integrity failure |
| Ramp | Advance to 25% for 15 minutes then 100%. Keep prior assets and monitor for 24 h | p95 within NFRs and 5xx below 0.5%. Verify activity, transfer and audit processing |
| Contract | After seven days and explicit review, remove obsolete fields in a separate change | Old clients and workers have drained and an independent restore succeeded |

Abort immediately on private data exposure, incorrect permissions, lost writes or missing audit records. Also roll back for 5xx ≥1% or p95 above twice target for five consecutive minutes with at least 100 requests. Pause ramp for smaller breaches. Route clients and SSR to previous compatible assets, drain new worker leases, then revert API and worker. Leave additive fields in place. Keep unsafe renderer versions blocked. For partial migrations resume from the verified checkpoint or use a reviewed forward fix.

For data corruption freeze writes, restore a point before the incident to an isolated cluster, reconcile later valid changes and referenced media versions, invalidate all restored sessions and outstanding links, reapply privacy removals and verify counts and permissions. Switch only after operator and data-owner review. Record actual data loss and service interruption against RPO 15 minutes and RTO two hours. Repeat quarterly.

## Monitoring and logging

| Signal | Trigger | First response |
| --- | --- | --- |
| One-minute public HTML, API and login probes | Three consecutive failures or monthly availability below 99.9% | On-call checks ingress, readiness and primary health by release |
| CDN hit rate, origin reads, bypass state and purge lag | Any withdrawn-content hit, unresolved bypass for five minutes or elevated 429s in the shared-IP probe | Disable affected caching on stale delivery, inspect generations and retry purge. Compare origin and edge traffic before changing quotas |
| HTTP duration and errors by route template | Canary limits above or sustained p95 breach for 10 minutes | Inspect traces, connection pool and query plans. Roll back a correlated regression |
| Session reuse, failed logins and 429 rates | Five reuse events in five minutes or triple previous seven-day time-of-day baseline for 10 minutes | Security reviews keyed aggregates, validates limits and checks for client renewal loops |
| Media queue, cleanup and counter drift | Oldest queued item >60 s for five minutes, unfinished job at five minutes or repair age >24 h | Inspect leases and worker health, reprocess from pinned input and rerun reconciliation |
| Moderation and audit | Oldest open report >20 h, export lag >15 minutes or any unexplained audit gap | Notify moderation lead or security owner. Stop affected privileged writes on integrity loss |
| Backup, database and field quality | Recovery point older than 15 min, replication lag >30 s for five minutes, or field metric exceeds target over a qualified window | Page operations for durability. Assign performance investigation to frontend owner |

Emit JSON logs with time, release, service, request_id, trace_id, route template, status, elapsed milliseconds and error code. Propagate trace context through SSR, API and jobs. Keep user IDs and variable paths out of metric labels. Sample successful traces at 5% and retain redacted error traces under a volume cap. Apply [retention controls](05-auth-and-security.md#privacy-and-retention) and confirm secrets are absent with test markers.
