# Implementation plan

This is a proposed backlog. Each task includes its focused tests and review. Estimates are engineer-days for one contributor familiar with TypeScript. Dependency IDs define order. Different teams can proceed in parallel after their prerequisites. [Owner decisions](10-open-questions.md) identify the decisions required for the affected workstreams.

The 34 tasks total **96 engineer-days** before contingency, external approvals and provider lead times. This is a planning estimate. Re-estimate after the first end-to-end publishing slice.

## Phases and exit criteria

| Phase | Work | Exit |
| --- | --- | --- |
| A — foundation | T01–T05 | Reproducible builds, contract checks, replica-set test environment, governance records |
| B — account access | T06–T10 | A verified reader signs in, recovers access and enables writing. Gateway rejects unauthorized staff |
| C — publishing | T11–T19 | An author can publish a cover and article. Search, SSR, RSS and sitemap reflect withdrawal |
| D — community and oversight | T20–T29 | A reader can participate and report. Staff can handle cases and change access with an audit trail |
| E — release | T30–T34 | All [release gates](09-test-and-release-plan.md) pass and a restore is demonstrated |
| Later | Reprioritize Should and Could items from [requirements](01-product-requirements.md#priority-and-scope) | Require new stories, schema impact review and a revised estimate before scheduling |

## Work breakdown

The directory abbreviations below are relative to repository root. A means `api/src/`, P means `app/src/` and C means `console/src/`. Story IDs refer to [Given/When/Then scenarios](01-product-requirements.md#mvp-stories-and-functional-acceptance).

| ID | Task | Affected folder | Depends on | Acceptance | Days |
| --- | --- | --- | --- | --- | --- |
| T01 | Pin runtime and client dependencies, add CI baseline | api/, app/, console/, .github/workflows/ | — | Clean installs, lint and build succeed for all three projects | 2 |
| T02 | Define typed configuration, shared bootstrap, errors and limits | A/platform | T01 | Unknown DTO fields fail, both replicas enforce the same limit and errors include request_id | 3 |
| T03 | Wire Mongoose and migration runner | A/platform/database, api/test | T01 | Replica-set transaction rolls back. Repeated seed and resumed batch preserve edits | 3 |
| T04 | Validate contract and derive client types and fetch wrappers | docs/blog/, P/api, C/api | T01 | Every operation maps to one snake_case function. Contract fixtures type-check with both clients | 2 |
| T05 | Add settings, audit and activity writers | A/settings, A/audit, A/insights | T02, T03 | Missing audit write cancels mutation. Retried activity insertion counts once | 3 |
| T06 | Build verification, recovery and mail adapter | A/identity | T05 | US-001, US-003 including expired and replayed links | 3 |
| T07 | Issue access JWTs and rotate refresh families | A/identity | T06 | US-002 including simultaneous renewal and revocation | 3 |
| T08 | Guard roles and resource ownership, staff assertion and author enrollment | A/identity, A/platform | T07 | US-010, cross-host tokens denied and demoted author cannot self-enroll | 3 |
| T09 | Add browser auth routes, session lock and return paths | P/auth, P/routes | T04, T08 | US-001, US-002, US-003 and US-010 pass in two tabs | 3 |
| T10 | Add staff login and role-aware routes | C/auth, C/routes | T04, T08 | Staff MFA required, direct admin navigation by editor denied | 2 |
| T11 | Implement term lookup and administration | A/taxonomy | T08 | US-020 with name-only PATCH, concurrent slug collision and retired archive | 2 |
| T12 | Build Markdown renderer and preview endpoint | A/posts | T08 | US-012 sanitizer corpus passes with identical preview and release HTML | 2 |
| T13 | Sign policies and pin staging versions | A/media | T08 | US-013 oversized and wrong-owner completions rejected | 2 |
| T14 | Process images and reclaim orphan data | A/media, A/worker | T13 | Lease retry preserves one source version and both derivatives. NFR-07 measured | 3 |
| T15 | Implement working copies and release transitions | A/posts | T11, T12, T14 | US-011, US-014, US-015 including partial saves, slug races and hidden write rejection | 4 |
| T16 | Expose public reads, cursor filters, text search and generation-gated covers | A/posts, A/media | T15 | US-004, US-005, both cover sizes revoked even during delayed purge | 3 |
| T17 | Build public renderer, routes and search experience | P/ssr, P/routes, P/posts | T04, T16 | US-004 and US-005 pass with anonymous HTML cache hits, credential bypass and withdrawal | 4 |
| T18 | Generate metadata, RSS and sitemap shards | P/ssr | T17 | US-024 with valid escaped XML, stable URLs and post-hide reads | 2 |
| T19 | Build studio, preview, cover, safe save and comparison | P/studio | T09, T15, T16 | US-011 through US-015 pass including lost response, reauth and stale tab | 4 |
| T20 | Add comments and spam rules | A/community | T16 | US-006, pending branch of US-018 and exact count deltas | 2 |
| T21 | Add interactions, follows and personal lists | A/community | T16 | US-007, US-008 under concurrent duplicates and hidden parent | 3 |
| T22 | Add reports and moderation transactions | A/moderation, A/community, A/posts | T20 | US-009 returns 201 then 200 for duplicates. US-016, US-017 and US-018 use independent case and target versions | 3 |
| T23 | Add discussion, reports and engagement controls | P/community, P/posts | T09, T20, T21, T22 | US-006, US-007 and US-009 with rollback of failed optimistic actions | 3 |
| T24 | Add saved list and Following views | P/community | T23 | US-007 and US-008 with pagination and empty-state recovery | 2 |
| T25 | Add account, settings and audit APIs | A/identity, A/settings, A/audit | T08 | US-019, US-021 and US-023 including partial edits and concurrent admin changes | 3 |
| T26 | Compute daily activity, weekly cohorts and reconciliation | A/insights, A/worker | T21, T22, T25 | US-022, UTC boundary fixtures and NFR-06 repair test | 3 |
| T27 | Implement moderation queues and case panels | C/moderation | T10, T22 | US-016 through US-018 with stale decisions and unavailable targets | 4 |
| T28 | Implement account, term and settings forms | C/users, C/taxonomy, C/settings | T10, T11, T25 | US-019 through US-021 with explanations and reason capture | 3 |
| T29 | Implement volume dashboard and audit history | C/insights, C/audit | T10, T26 | US-022 and US-023, identical accessible table and chart values | 2 |
| T30 | Add telemetry, retention and audit export | A/platform, A/worker, P/ssr | T18, T26 | Redaction fixture passes, export retry deduplicates and retention obeys holds | 3 |
| T31 | Run cross-origin browser and accessibility matrix | app/test, console/test, api/test | T18, T19, T24, T27, T28, T29 | All MVP scenarios and NFR-04 verified | 4 |
| T32 | Benchmark and tune indexes, jobs and web delivery | api/test, app/test | T30, T31 | NFR-01, NFR-03, NFR-06 and NFR-07 pass with warm and cold caches and shared-IP traffic | 3 |
| T33 | Review security and rehearse incident response | api/test, app/test, console/test | T30, T31 | NFR-05 and applicable ASVS evidence reviewed, contested changes rolled back | 3 |
| T34 | Stage release and prove rollback and restore | .github/workflows/, api/test | T32, T33 | NFR-02 restore targets met, previous build reads expanded schema | 2 |

## Proposed folder structure

The examples extend [existing entry points](02-architecture.md#current-state). Use [the naming conventions](02-architecture.md#naming-conventions) within every feature. Name files `<subject>.<role>.ts`: a `.domain.ts` file holds the types of one subject, while services, controllers, repositories, schemas and guards each get their own role suffix. Group files by feature folder. A feature folder holds only its `<feature>.module.ts` at the top level. Every other source file lives in a subfolder named for its concern or role, so no code file is left loose beside the module file. Preserve existing Nest ESM `.js` imports and client TypeScript extension imports.

```text
api/src/
  main.ts
  app.module.ts
  platform/
    bootstrap.ts
    database/
      migrations/
      migration.domain.ts
    http/
      api.error.domain.ts
      rate.limit.guard.ts
  identity/
    identity.module.ts
    domain/
      user.domain.ts
      user.role.domain.ts
      auth.identity.domain.ts
      auth.provider.id.domain.ts
    users/
      users.service.ts
      users.repository.ts
      user.schema.ts
    auth/
      auth.controller.ts
      auth.service.ts
      auth.config.ts
    oidc/
      oidc.controller.ts
      oidc.account.resolver.ts
    mail/
      mail.job.domain.ts
      mail.outbox.service.ts
    stores/
    test/
      auth/
        auth.config.spec.ts
      oidc/
        oidc.account.policy.spec.ts
      support/
        in.memory.users.repository.ts
  posts/
    posts.module.ts
    domain/
      post.status.domain.ts
    controllers/
      public.posts.controller.ts
      my.posts.controller.ts
    services/
      posts.service.ts
    schemas/
      post.schema.ts
    dto/
      save.post.dto.ts
    test/
      services/
        posts.service.spec.ts
  taxonomy/
  media/
  community/
  moderation/
  settings/
  insights/
  audit/
    audit.event.schema.ts
    audit.event.domain.ts
  worker/
    main.ts
    media.job.domain.ts
api/test/
  fixtures/
  publication.e2e-spec.ts

app/src/
  main.tsx
  App.tsx
  index.css
  ssr/
    entry_server.tsx
    feeds.ts
  api/
    client.ts
    post.domain.ts
  routes/
  auth/
    session.domain.ts
  posts/
    PostCard.tsx
    ArticleBody.tsx
  community/
  studio/
    PostEditor.tsx
    editor.state.domain.ts
  components/
  assets/

console/src/
  main.tsx
  App.tsx
  index.css
  api/
    client.ts
    audit.event.domain.ts
  routes/
  auth/
  moderation/
    QueueTable.tsx
    DecisionDialog.tsx
    report.status.domain.ts
  users/
  taxonomy/
  settings/
  insights/
  audit/
  components/
  assets/
```

Use route-specific controllers and feature-private services, schemas and DTOs inside each API folder, with specs in that feature's own `test/` folder. Client feature directories own pages, hooks, CSS and colocated component tests. Shared UI within each client belongs in components. Generate transport types independently from the same contract to avoid runtime imports between projects. Keep SSR-only configuration out of the browser dependency graph.
