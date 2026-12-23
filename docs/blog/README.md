# Blog platform design

Proposed MVP for a public React publication, a React staff console and one NestJS REST API backed by MongoDB. The design covers 24 user stories, 15 collections and 60 REST operations. The [current state](02-architecture.md#current-state) distinguishes the existing starters from proposed features.

**Start with the [five owner decisions](10-open-questions.md#decisions-blocking-affected-implementation)** for publication rights, moderation, identity, hosting and privacy. For implementation reviews, use the [naming conventions](02-architecture.md#naming-conventions) and [OpenAPI contract](openapi.yaml) together.

## Reading order

| Step | Document | Use it to |
| --- | --- | --- |
| 00 | [Research notes](00-research-notes.md) | Check primary sources, versions, competing options and decision rationale |
| 01 | [Product requirements](01-product-requirements.md) | Review personas, MVP acceptance criteria, non-functional targets and outcomes |
| 02 | [Architecture](02-architecture.md) | Locate existing code, module boundaries, trust boundaries and configuration |
| 03 | [Data model](03-data-model.md) | Review collection definitions, indexes, sample records, lifecycles and migrations |
| 04 | [API guide](04-api-spec.md) and [OpenAPI 3.1.1](openapi.yaml) | Resolve methods, paths, permissions, limits, errors and exact schema names |
| 05 | [Authentication and security](05-auth-and-security.md) | Check the role matrix, sequence diagrams, threat model and retention policy |
| 11 | [Login methods and provider linking](11-login-and-provider-linking.md) | As-built login: Google, Facebook, KAuth, password, mail queue. Overrides 05 where they differ |
| 06 | [Reader and author application](06-frontend-app.md) | Trace discovery, authoring, SEO and accessibility flows |
| 07 | [Administration console](07-frontend-console.md) | Trace moderation, account access, settings, analytics and audit flows |
| 08 | [Implementation plan](08-implementation-plan.md) | Review phases, 34 tasks, dependencies, estimates and folder layouts |
| 09 | [Test and release plan](09-test-and-release-plan.md) | Define evidence for launch, rollback, monitoring and recovery |
| 10 | [Open questions](10-open-questions.md) | Assign decision owners and revise provisional defaults |

The contract owns wire shapes. The data model owns persistence and transition rules. Product acceptance governs behavior. Use `US-xxx` for stories, `NFR-xx` for quality targets, `Txx` for tasks and `Qxx` for decisions. For example, US-014 maps to T15 and T19, the `publish_post` operation and the two-tab publication regression.

## Glossary

| Term | Meaning here |
| --- | --- |
| App / console | Reader and author site / staff-only administration site |
| Reader / author / editor / admin | Cumulative roles for participation, writing, moderation and administration |
| Working copy / live snapshot | Owner’s editable version / last explicitly released version, served only while published |
| Hold / archive / tombstone | Staff restriction / owner withdrawal / terminal record preserving identity after deletion |
| Term | Category or tag identified by immutable kind and slug |
| Edge | A unique membership record for a like, bookmark or follow |
| Slug | Stable URL segment assigned at publication or term creation |
| Cursor | Signed continuation bound to ordering, filters and access scope |
| JWT / family | Short-lived signed access token / one login and all refresh generations descended from it |
| RBAC / MFA | Role-based access control / multi-factor authentication |
| SSR / SPA | Server-rendered HTML followed by hydration / client-rendered single-page application |
| LCP / INP / CLS | Largest Contentful Paint, Interaction to Next Paint and Cumulative Layout Shift |
| RPO / RTO | Maximum tolerated time span of lost changes / target duration to restore service |
| Audit / activity | Attributable staff decisions / limited-retention events for aggregate measures |
| `snake_case` | Lowercase words separated by underscores, as in `audit_events`, `author_id`, `publish_post` and `post.status.domain.ts` |
