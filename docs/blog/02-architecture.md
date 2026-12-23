# Architecture

## Current state

Inspected 2026-12-23 at repository root. The three directories are independent projects. Root `.gitignore` excludes dependency trees, builds, environment files and logs. The root has no workspace manifest, shared library or CI workflow. `docs/codex-prompt-blog-system.md` predates this design.

| Area | Repository evidence | Consequence for implementation |
| --- | --- | --- |
| Backend | `api/AGENTS.md`, `api/README.md` and `api/package.json` describe the ESM Nest starter. `api/package-lock.json` resolves core and Express 12.7.6, TypeScript 6.0.3, Vitest 4.1.12 and Vite 8.4.5. | Keep npm per project. The README’s Observe and deployment instructions describe options. No telemetry registration exists. |
| Runtime | `api/src/main.ts` creates AppModule and listens on `PORT` or 3000. `api/src/app.module.ts` has empty imports. `api/src/app.controller.ts` and `api/src/app.service.ts` return Hello World on GET /. | The API has no blog routes, database, auth guards or version prefix. Preserve the sample until its callers/tests are deliberately retired. |
| Backend conventions | `api/tsconfig.json` uses strict NodeNext, ES2023, decorator metadata and relaxed property initialization. `api/nest-cli.json` points at src. `api/.oxlintrc.json` errors on floating promises, allows explicit any. `api/.prettierrc` specifies single quotes and trailing commas. | Use .js relative imports in .ts, awaited operations, feature providers and existing formatting. |
| Tests | `api/src/app.controller.spec.ts` uses Test.createTestingModule. `api/test/app.e2e-spec.ts` starts and closes a Nest app with Supertest. `api/vitest.config.ts` selects `**/*.spec.ts` and `api/vitest.config.e2e.ts` selects `**/*.e2e-spec.ts` with globals. | Share HTTP setup between bootstrap and e2e. Preserve Vitest and vi.fn(). |
| Clients | `app/package.json` and `console/package.json` declare React and React DOM ^19.3.1, Vite ^8.4.5 and TypeScript ~7.1.2. `app/src/main.tsx` and `console/src/main.tsx` mount StrictMode with createRoot. Both `src/App.tsx` files show the starter counter, CSS and assets. | Neither client has a router, data layer, test script or lockfile. Both build with `tsc -b && vite build`. |
| Client conventions | `app/vite.config.ts` and `console/vite.config.ts` use the React plugin plus Babel compiler preset. Both `tsconfig.app.json` files specify bundler resolution, react-jsx, ES2023, noEmit, erasable syntax and unused checks. `app/.oxlintrc.json` and `console/.oxlintrc.json` enforce hook rules and warn about component-only exports. | Keep TSX components distinct from hooks and utilities, explicit extension imports, CSS and current Oxlint rules. |

Everything below describes the proposed system. [Research and version evidence](00-research-notes.md) supplies the trade-offs.

## Naming conventions

The project owner specified `ten_bang`, `ten_cot`, `ten_ham` and the `ten.vai_tro.ts` file pattern (for example `user.domain.ts` and `users.service.ts`) in a follow-up to the brief. This design extends that choice to project-owned JSON keys, query parameters and operation ID values so callers can use one spelling. The convention comes from the project decision. `api/AGENTS.md` and `api/.oxlintrc.json` cover module, testing and lint behavior. Apply the same spelling across Mongoose schemas, indexes, Nest request and response objects, OpenAPI, client fetch functions, analytics and tests. Use English nouns and verbs with ASCII lowercase letters and digits. Separate words by one underscore. Begin with a letter.

| Requested pattern | Scope | Examples and constraints |
| --- | --- | --- |
| `ten_bang` | MongoDB collection | Prefer plural nouns such as `posts`, `refresh_tokens`, `activity_events` and `audit_events`. Set the collection name explicitly. `media` is a mass noun. |
| `ten_cot` | Stored field, JSON key, route variable and query parameter | `display_name`, `author_id`, `tag_ids`, `published_at`, `like_count` and `next_cursor`. Use `_id` for MongoDB’s native key and expose it as `id`. Finish references with `_id` or `_ids` and timestamps with `_at`, except descriptive deadlines such as `lease_until`. |
| `ten_ham` | Function, service method, controller handler and OpenAPI operationId value | Verb first, for example `get_article`, `list_posts`, `publish_post` and `moderate_comment`. Give each endpoint one unique operation ID. Use that spelling in both clients and audit actions. |
| `ten.vai_tro.ts` | Source file, named by subject and role | `<subject>.<role>.ts`. Separate the words of a file stem with dots, never underscores or hyphens: `auth.identity.domain.ts`, `post.status.domain.ts`. Identifiers inside files stay snake_case. Roles: `domain` (entity and value types, one subject per file, singular: `user.domain.ts`, `post.status.domain.ts`), `service`, `controller`, `repository`, `module`, `schema`, `guard`, `dto`, `provider`, `store`, plus `.spec` before `.ts` for tests (`users.service.spec.ts`). Tests never sit beside the code: each feature keeps them in its own `test/` folder, mirroring the source folders (`identity/test/auth/auth.config.spec.ts` tests `identity/auth/auth.config.ts`), with shared fakes in `test/support/`. Use the plural subject for a file that serves a collection (`users.service.ts`, `users.repository.ts`) and the singular for one record shape. Export PascalCase type and class names such as `User`, `PostStatus` and `UsersService`. Group files into one folder per feature or concern, never one flat folder. |

Use the same stem before Nest suffixes, for example `audit.event.schema.ts` and `audit.event.service.spec.ts`. Type-only imports follow the package’s module resolution rules. Framework-defined interfaces retain their required spelling, including Nest lifecycle methods, React components and hooks, built-in MongoDB options and OpenAPI keywords such as `operationId` and `requestBody`. Preserve external provider field names at the adapter boundary. A contract check should reject mixed-case application fields and duplicate operation IDs.

**Example handoff.** The `publish_post` operation selects `posts` by `_id` and `author_id`. The resulting `published_at` travels through the API and the client `post.domain.ts` with the same spelling. See the [proposed layout](08-implementation-plan.md#proposed-folder-structure).

## REST method conventions

Use `PATCH` for edits to existing resources. Require `version` and at least one editable field, plus `reason` on administrative edits. Apply the same [partial update rules](04-api-spec.md#partial-updates) in both clients. Use `POST` for creation, membership additions and explicit commands such as publication. Use `DELETE` for removal. A future `PUT` operation requires a documented full-replacement use case.

## System context

```mermaid
flowchart LR
    Reader["Visitor or reader"] -->|Read and participate| Blog["Blog platform"]
    Author["Author"] -->|Write and publish| Blog
    Staff["Editor or admin"] -->|Review and govern| Blog
    Staff -->|Second factor| Identity["Staff access gateway"]
    Identity -->|Verified identity| Blog
    Blog -->|Account links| Mail["Transactional email"]
    Mail --> Reader
    Blog -->|Private objects| Storage["S3"]
    Blog -->|Metrics and traces| Ops["Operations"]
    Crawler["Search and RSS clients"] -->|Public documents| Blog
```

## Containers and trust boundaries

```mermaid
flowchart TB
    Browser["Reader browser"] --> Edge["TLS edge and managed CDN"]
    Operator["Staff browser"] --> Gate["Identity gateway with MFA"]
    Gate --> Edge
    Edge -->|Public HTML and XML| SSR["app Node renderer"]
    Edge -->|Hashed assets and private shells| Static["app and console Vite builds"]
    Edge -->|Same-origin REST proxy| API["NestJS Express API"]
    SSR -->|Anonymous public REST| API
    Browser -->|Signed form POST| Bucket["Private S3 buckets"]
    API -->|Signed image links| Bucket
    API --> Mongo[("MongoDB replica set")]
    API --> Redis[("Redis rate counters")]
    Edge -->|Check active generation| Control["CDN cache control"]
    API -->|Bypass and purge| Control
    API --> Mailer["Mail provider"]
    Jobs["Worker from api build"] --> Mongo
    Jobs --> Bucket
    Jobs --> Archive["Protected audit export"]
    API --> Collector["Telemetry collector"]
    Jobs --> Collector
    SSR --> Collector
```

## Decisions and boundaries

| Choice | Alternative | Decision and cost |
| --- | --- | --- |
| Single modular API | Independently deployed domain services | In-process policies and one transaction boundary simplify moderation. Run a separate worker process for CPU-heavy images and periodic jobs. |
| Mongoose on a replica set | Bare driver with custom providers | Scoped models, schema checks and transaction helpers fit Nest. Budget for hydration overhead and select public projections explicitly. |
| Public request SSR | SPA or static rebuilds | Immediate metadata and takedowns justify a small Node renderer. Serve the console and private tools as SPAs. |
| Same-origin proxy on each host | Direct cross-origin API calls | One API contract and two isolated cookie jars. Edge configuration must faithfully bind the host and staff assertion. |
| Managed CDN for anonymous article HTML and live covers | Request-time rendering on every view or long-lived browser caching | Reuse verified public responses at the edge. A strongly consistent check can withdraw a cached release before its TTL expires. Each new fetch checks current visibility. |

### API modules and ownership

`AppModule` wires infrastructure once. Each feature exposes services, keeps models private and uses small controllers for its route groups. Dependencies point from workflows to owners. Never import another module’s repository to bypass its policy.

| Proposed module | Owns | Collaborates through |
| --- | --- | --- |
| PlatformModule | Configuration, connection, validation, errors, trace IDs, rate limits and health probes | Typed provider tokens and transaction sessions |
| IdentityModule | Users, email challenges, sessions, refresh rotation and effective principal | Mail adapter, access guard, account policy, audit writer |
| TaxonomyModule | Categories and tags in terms | Active-ID validation and public labels |
| MediaModule | Upload policy, pinned source versions, processing leases, derivative streaming | Object store, image processor and owner checks |
| PostsModule | Working copies, live snapshots, publishing, text search, archive, visibility and counters | Identity projection, taxonomy checks and ready-cover lookup |
| CommunityModule | Comments, like and bookmark edges, follows, personal feeds | Posts visibility and count methods, user and term lookups |
| ModerationModule | Reports, staff case decisions and hold workflows | Posts and Community transition methods, common session, audit writer |
| SettingsModule | Site identity, registration and comment switches | Versioned singleton reads and writes |
| InsightsModule | Append-only activity, dashboard and cohort aggregation | Read projections and restricted batch process |
| AuditModule | Privileged history, search and export | Append within caller transaction, protected sink |

A staff controller checks role and gateway assertion before resolving a target. The owning service checks version, object rights and transition in the database write. The workflow commits the change and audit together. Separate report disposition lets multiple cases reference one action. The UI displays any outstanding case after a failed second step.

### Request and data flow

1. `blog.example.com` serves app routes. `staff.example.com` sits behind MFA and serves console routes. Both forward `/api/v1` to the same private Nest service. Staff ingress alone forwards the admin group beneath that prefix. Restrict staff-host member routes to `GET /me/profile`. Strip untrusted forwarded headers at the edge. No public route to an origin server.
2. Public SSR fetches anonymous JSON using a fixed internal base URL and the same `/public` contracts. Discard client credentials, serialize only escaped public fields and set status before streaming. The renderer owns `/rss.xml`, `/sitemap.xml` and its shards. Each uses public list cursors. Console requests use `/me/profile` for session identity and `/console` for staff work.
3. Follow the [public cache policy](02-architecture.md#public-cache-policy) for article HTML and covers. Cache fingerprinted JS and CSS for a year with immutable URLs. Authorize internal sitemap reads by renderer workload identity, with a separate 100 requests/s service budget, two concurrent generators and a 90-second deadline per traversal. Charge ordinary SSR API calls on a miss to the trusted originating client’s public read budget. Private tools also use no-store. Revalidate open pages on focus. Already downloaded content and external feed readers cannot be recalled.
4. Authors upload direct to staging. A completion call pins the object version and queues work by changing the media record. A worker leases it, validates and writes private derivatives. On an image cache miss the API verifies publication and the current cover ID before streaming the requested size. Private previews use a short-lived signed derivative URL.
5. Session and publication decisions read the primary. Use majority writes for committed changes. Keep external I/O outside retryable transactions. Issue email after challenge commit, with generic acknowledgement and explicit resend. Workers retry leased work, use deterministic output keys and publish readiness only after every variant succeeds.

### Public cache policy

Only the managed CDN may reuse the following anonymous 200 GET responses. Send `Cache-Control: no-store` downstream for HTML, APIs, XML and media. The CDN consumes and strips `CDN-Cache-Control` before forwarding a response to the browser. Check support for these [targeted directives](00-research-notes.md#public-caching-shared-addresses-and-report-receipts) in staging.

| Surface | Origin to managed CDN | Key and dependencies |
| --- | --- | --- |
| Canonical `/posts/:slug` HTML | `CDN-Cache-Control: public, s-maxage=30, must-revalidate` | Trusted host, canonical slug, content encoding, build ID, site and article generations. Tag by post, author, term and site. |
| `GET /api/v1/public/posts/{id}/covers/{cover_id}/{size}` | `CDN-Cache-Control: public, s-maxage=300, must-revalidate` | Trusted host, post ID, cover ID, size and article generation. Tag both sizes by post and cover. Each media ID names fixed derivative bytes. |
| Other pages, JSON, feeds, sitemap, private media and errors | Bypass shared storage | Read current data directly. Keep comments, viewer state and all account data out of cached markup. |

**Eligibility.** Cache only the exact public routes above on the app host without query parameters, Authorization, cookies, Range, personalization or Set-Cookie. Bypass on unknown variants. Requests carrying credentials and all staff requests bypass lookup and fill. Use a nonce-free external script bundle for cacheable articles. Render counters from the public projection and refresh them after hydration. A hit avoids Node, MongoDB and object storage. The edge still checks the current cache generation before serving a hit.

**Withdrawal and cache races.** Require the CDN control plane to support a strongly consistent per-post generation and bypass flag shared across points of presence. Resolve the permanent slug and ID to the same entry. Treat missing state as bypass. Give the API narrowly scoped rights to change cache controls.

1. Before publishing, replacing a cover, hiding, archiving or deleting, acquire an exclusive per-post change token and enable bypass for both URL families. Confirm the barrier before committing the visibility change. During bypass read through to the primary without caching. A failed control read must bypass cache. If a write cannot establish the barrier, verify global cache bypass before proceeding or return a retryable 503.
2. Commit the versioned change in MongoDB. Invalidate the old generation and purge all tagged variants. Reopen caching under a fresh generation only for a confirmed published snapshot. Keep withdrawn posts in bypass so the origin returns 404. A late fill belongs to its original generation and is unreachable after the switch.
3. On timeout or crash keep bypass active. Retry invalidation from durable pending control entries, reconcile with the primary and require the current change token to reopen. Retry failed physical purges with alerting. A rolled-back write can reopen only the confirmed previous release under a new generation. Use a site-wide HTML generation for settings and taxonomy changes. Purge affected author and site tags after attribution or branding edits.
4. Disable stale-on-error and stale-while-revalidate for both surfaces. On control uncertainty, failover or restore, bypass reads until state is rebuilt. If the provider cannot supply this barrier, use the direct no-store path and rerun the performance gate. Immediate withdrawal takes priority over the hit rate.

## Environments and configuration

| Environment | Isolation | Test or operational boundary |
| --- | --- | --- |
| Local | Separate app and staff hostnames on local TLS, Vite proxy to PORT 3000, disposable single-node replica set, Redis, mail catcher | Development-only gateway fixture. Fail startup if enabled outside local/test |
| CI | Unique database, Redis prefix, fake inbox and object namespace per run | Exercise policy signing and version handling with a dedicated integration bucket at the release gate |
| Staging | Production topology, separate credentials and synthetic content | Probe SSR, gateway, restoration and storage lifecycle, restrict indexing |
| Production | Private network, replicated database, managed Redis, versioned storage, at least two API replicas | Separate migration, application, worker and audit-export identities, monitored backups |

Validate at boot with `@nestjs/config` or an equivalent typed factory. Reject missing values, non-HTTPS external origins outside local tests, wildcard staff origins, shared production/test buckets or inconsistent audience mappings.

| Proposed inputs | Consumer and handling |
| --- | --- |
| `PORT`, `APP_ORIGIN`, `CONSOLE_ORIGIN`, `API_INTERNAL_URL`, `RELEASE_ID` | Server configuration. Browsers need only public origin information and a relative API base |
| `CDN_ZONE_ID`, `CDN_CONTROL_TOKEN` | Server and worker only. Scope credentials to the publication zone and limit them to cache invalidation and bypass management. Start in bypass when unconfigured. |
| `MONGODB_URI`, `REDIS_URL` | Secret store injected at runtime, TLS and per-service access |
| `JWT_SIGNING_KEY`, `JWT_KEY_ID`, `JWT_VERIFY_KEYS`, `TOKEN_PEPPER`, `CURSOR_KEY` | Rotate independently with key identifiers. Retain verification keys through their token lifetimes or explicitly revoke affected sessions |
| `STAFF_ISSUER`, `STAFF_AUDIENCE`, `STAFF_JWKS_URL` | Fixed trusted gateway configuration. Require verified identity and MFA evidence |
| `STAGING_BUCKET`, `DERIVATIVE_BUCKET`, `STORAGE_REGION`, `MAIL_FROM`, `MAIL_API_KEY` | Use workload identity for storage and a scoped secret for mail |
| `OTEL_EXPORTER_OTLP_ENDPOINT` and exporter credentials | Private collector with redaction, separate access for audit export |

Supply local placeholders through an example file during implementation. Never expose credentials in `VITE_*`, generated HTML, console settings or logs. Readiness requires configuration, a writable primary and rate store. Fail protected actions closed on dependency failure. Serve anonymous text during media or mail outages. Keep liveness independent of external services. See [release procedures](09-test-and-release-plan.md).
