# Open questions and assumptions

Status as of 2026-12-23. The current contract uses the recommended defaults so teams can review one concrete design. The product owner should record each decision, owner and date here, then update the linked stories and contract together. A blocker applies to the work named in its row. Foundation tasks can proceed independently.

## Decisions blocking affected implementation

| ID | Question and owner | Recommended default | Consequence and affected tasks |
| --- | --- | --- | --- |
| Q01 | Who can acquire publishing rights and whose approval is needed? Product and editorial | Verified readers accept terms v1 once, self-enroll as authors and publish directly. An admin must restore a demoted writer. | Mandatory review would introduce an in_review state, reviewer grants, another queue and new transitions. Decide before T08, T15 and T19. |
| Q02 | What does a staff hold mean and who handles abuse and appeals? Editorial lead | Two independent moderators, no self-review, post hold freezes changes, clear to archived, author explicitly republishes. Accept reports for posts and comments. Use a monitored support channel for appeals. | Determines permissions, report outcomes, staff coverage and release criteria for T22 and T27. |
| Q03 | Which identities, domains and providers are approved? Operations and security | Separate app and staff origins, mandatory staff MFA gateway with verified email, site login on both, verified email and reset via a transactional mail provider. Assign a named initial admin. | Confirm issuer, assertion contract, DNS, sender, sign-out and bootstrap ownership before T06–T10 integration. |
| Q04 | Which region, providers and budget can hold user data? Product and infrastructure | One approved region, managed MongoDB replica set with point-in-time recovery, Redis, versioned private Amazon S3, Node SSR, an isolated worker and a managed CDN with consistent cache controls. | Region and provider capability determine storage policy, version pinning, recovery and latency. Verify the CDN bypass barrier and purge behavior before enabling caching. Decide before production-specific parts of T03, T13, T14, T16, T17 and T34. |
| Q05 | Which privacy, content-rights, deletion and analytics terms apply? Product and privacy owner | Explicit publication rights, support-verified removal, minimal retained slugs and audit history, aggregated operational analytics and opt-in field measurements where required. Review the [retention schedule](05-auth-and-security.md#privacy-and-retention). | Confirm permitted data, legal holds, minimum age, consent model, subprocessors and staff access before finalizing T05, T26 and T30 or accepting real data. |

## Product defaults for review

| ID | Open choice | Recommended default and validation |
| --- | --- | --- |
| Q06 | Audience, identity and locale | One publication and one language for UI copy at launch, English initially. Accept Unicode article content and display names, immutable ASCII handles and slugs. Confirm target languages using search fixtures before committing to tokenization. |
| Q07 | URL and editing semantics | Retain the first publication time and stable slug. Save one private working copy and one live snapshot. Allow archive and explicit republish. Soft delete is terminal to users. Verify an old link after title and status changes. |
| Q08 | Content fidelity | Plain Markdown with limited formatting and server preview, one cover with alt text, no arbitrary embeds. Validate sample posts with authors before T19. |
| Q09 | Taxonomy and discovery | One required category, zero to five tags, admin-managed terms, permanent retired links, newest-first OR keyword matching with AND facets. Confirm starter category and labels. |
| Q10 | Community controls | Plain, flat comments. Hold three or more links, allow own withdrawal, one like and bookmark per post, follow only authors and tags with a combined limit of 500. Review false positives after the first two weeks. |
| Q11 | Account and ownership rules | Single cumulative role, suspension revokes all sessions, previously published material remains visible until separately moderated. Block self-management of privileges. Confirm continued attribution and editorial emergency process. |
| Q12 | Console authority | Editors handle cases and view operational totals. Admins alone manage users, terms, settings and audit. Require reasons, individual decisions and explicit case closure. Review against actual staffing. |
| Q13 | Site configuration | Admin controls site name, description, registration and comments. Choose initial brand, contact details, default share image and terms owner before staging. Registration and discussion are open by default. |
| Q14 | Success measurement | UTC daily operating volumes, restricted weekly cohorts and [proposed targets](01-product-requirements.md#outcome-measures). Confirm launch targets and what constitutes a meaningful reader action. |
| Q15 | Roadmap boundary | Launch all 24 stories together. Revisit review workflows, history, replies and richer editing after evidence of demand. Keep commercial, collaborative and multi-tenant products out of the estimate. |

## Engineering and operational assumptions

| ID | Decision to confirm | Default and revisit condition |
| --- | --- | --- |
| Q16 | Naming — confirmed in follow-up | The owner specified `ten_bang`, `ten_cot`, `ten_ham` and the `ten.vai_tro.ts` file pattern (`user.domain.ts`, `users.service.ts`) after the initial brief. Files live in feature folders. Use [snake_case](02-architecture.md#naming-conventions) for project-owned collections, fields and functions. Matching JSON keys, query names and operation IDs are a design choice. Framework callbacks, components, hooks and third-party APIs keep their required spelling. |
| Q17 | Build and hosting | Keep npm per package, Node 24 with a tested patch, Nest Express, Mongoose, React and Vite. Add client locks, typed fetch wrappers and a narrow SSR entry. Verify all builds on the intended host. |
| Q18 | Data volume and cost | Use the [release dataset](09-test-and-release-plan.md#release-dataset) and traffic assumptions. Use built-in text search, keyset pages of 20 up to 50 and twice-daily count repair. Start with 30-second article HTML and 300-second cover TTLs at the managed CDN. Require a successful withdrawal drill before enabling shared caching. Tune against cold and warm measurements. |
| Q19 | Authentication and rate policy | Ten-minute access, 30-day app or eight-hour console absolute refresh, strict reuse detection, 24-hour verification, 15-minute reset and [per-bucket limits](04-api-spec.md#errors-and-limits). Check shared-network behavior and password-hash concurrency before release. |
| Q20 | Upload limits | One still JPEG, PNG or WebP up to 5 MiB and 20 megapixels, 480/1600 px outputs, five-minute ticket, three processing attempts. Confirm quality, accessibility and processing cost on real examples. |
| Q21 | Client support | Modern desktop and mobile browsers, WCAG 2.2 AA, keyboard-accessible Markdown editing and no persistent offline draft storage. Confirm supported browser matrix and author expectations for interrupted work. |
| Q22 | Operations and release ownership | GitHub Actions with isolated test services, a release approver, on-call engineer and security escalation owner. Managed backups with 15-minute RPO, two-hour RTO and monthly 99.9% availability. Verify against provider SLA and restore drill. |
| Q23 | Observability and retention | Redacted logs and OpenTelemetry server traces and metrics. Evaluate Observe after privacy review. Confirm sampling costs, access controls and audit export storage before T30. |
| Q24 | Staffing and delivery | Budget 96 engineer-days plus contingency and external lead time. Confirm team availability, moderation shifts and release owner before assigning calendar dates. |

Changing a default requires checking [requirements](01-product-requirements.md), [state transitions](03-data-model.md), [OpenAPI](openapi.yaml), both client route tables and the [regression matrix](09-test-and-release-plan.md#regression-matrix).
