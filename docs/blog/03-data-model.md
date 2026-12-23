# MongoDB data model

Use one unsharded replica set, one logical database per environment and explicit collection names. Mongoose models enforce types and cross-field validation. Backstop critical enums, required fields, array bounds and numeric minima with MongoDB collection validators. Enforce uniqueness with database indexes. [Research](00-research-notes.md#2-mongodb-for-publication-and-discovery) explains the trade-offs.

## Reading the catalog

Follow the [naming conventions](02-architecture.md#naming-conventions) for every collection, nested field and reference.

- `id` means a UUID version 7 (time-ordered, never version 4). Every collection has `_id:id` with the standard unique point-lookup index unless a string key is specified. MongoDB stores it as the same lowercase hyphenated 36-character string, which the API also exposes. Generate it in the application so records sort by creation time. Dates are BSON UTC dates with millisecond precision, serialized as RFC 3339. Counts are nonnegative BSON longs capped at the JSON safe integer limit. Versions are positive integers starting at 1.
- `sN` is a trimmed, nonblank string of at most N Unicode code points. Optional fields marked `?` are absent until applicable. `bool` means boolean. Each `created_at` and `updated_at` is a date. In examples `U`, `P` and similar capital letters stand for distinct UUIDs, `t` for a date, `future` for a later date and `hash` for an encoded digest. Examples are compact BSON-style illustrations.
- Indexes below are ascending unless prefixed with `-`. `UQ` denotes unique. TTL uses `expireAfterSeconds=0` on the named absolute date. Always test expiration in the application before use. Page in the stated sort order with the last ID as tie-breaker. All fields are server-controlled except those explicitly accepted by the [contract](openapi.yaml).
- All writes that change a versioned resource filter by ID, expected version and valid prior state, then increment `version` exactly once. A zero match after a successful visibility check means 409. Atomic counter changes do not invalidate an author’s edit version. Store only one active role per user. References below are enforced by services, including on restoration and re-publication.

## Identity

Login providers, sessions, mail jobs and email tokens as built are in [11](11-login-and-provider-linking.md): `auth_identities` is new, `sessions`, `refresh_tokens` and `challenges` below are superseded.

### users

`email:s254` trimmed and lowercased, `handle:s30` immutable lowercase letters, digits or underscore (3–30), `display_name:s80`, `password_hash?:s512` scrypt encoded, absent for a social-only account, `role:reader|author|editor|admin`, `status:pending|active|suspended`, `verified_at?:date`, `author_since?:date` first author grant, `terms_version?:s32`, `follow_count:int` from 0 to 500, `auth_version:int`, `version:int`, `created_at`, `updated_at`. Pending → active via verification. Active ↔ suspended via admin. Demotion to reader removes publishing rights, including self-enrollment after a prior author grant. Existing public posts keep attribution. Admin restoration of author rights remains possible.

| Index | Query |
| --- | --- |
| UQ email, UQ handle (two indexes) | Login, resend, recovery or staff exact email lookup. Resolve a byline and detect conflicting handles |
| -created_at, -_id | Staff directory and signup cohorts |
| status, -created_at, -_id | Staff status queue and stale pending cleanup |
| author_since | Weekly author cohort |

Example — `{_id:U,email:"lin@example.org",handle:"lin",display_name:"Lin",password_hash:hash,role:"author",status:"active",verified_at:t,author_since:t,terms_version:"v1",follow_count:0,auth_version:2,version:3,created_at:t,updated_at:t}`

### sessions

One family per device login. `user_id:id→users`, `audience:app|console`, `auth_version:int` copied at login, `created_at`, `expires_at:date` absolute, `revoked_at?:date`, `revoke_reason?:logout|reuse|account|reset`, `generation:int` current refresh sequence starting at 1. Live → revoked or expired. Any generation change uses a compare-and-set on this record.

Indexes — `user_id,revoked_at` for mass revocation and TTL `expires_at` for cleanup. JWT `sid` uses the primary key.

Example — `{_id:S,user_id:U,audience:"app",auth_version:2,created_at:t,expires_at:future,generation:1}`

### refresh_tokens

`session_id:id→sessions`, `generation:int`, `digest:s128` keyed digest of random token, `created_at`, `used_at?:date`, `expires_at:date` equal to family expiry. Unused → spent. Retain spent digests through expiry for reuse detection.

Indexes — UQ `digest` for token redemption, UQ `session_id,generation` to enforce one successor per position and TTL `expires_at` to purge lineage.

Example — `{_id:R,session_id:S,generation:1,digest:hash,created_at:t,expires_at:future}`

### challenges

`user_id:id→users`, `purpose:verify|reset`, `digest:s128`, `created_at`, `expires_at:date`. Current → replaced, consumed or expired. Replace the row on resend. Consume by deleting the matching unexpired row in the same transaction as the account change.

Indexes — UQ `user_id,purpose` for replacement, UQ `digest` for redemption, TTL `expires_at` for cleanup.

Example — `{_id:H,user_id:V,purpose:"verify",digest:hash,created_at:t,expires_at:future}`

## Editorial content

### terms

Shared category and tag catalog. `kind:category|tag`, `name:s60`, `slug:s80`, `status:active|retired`, `version:int`, `created_at`, `updated_at`. Kind and slug are immutable. Retire and reactivate in place. Return retired terms on existing links and allow unfollow, block new assignments at publication and new follows.

Indexes — UQ `kind,slug` for canonical links and name collision protection at creation, `kind,status,-created_at,-_id` for active picker, `kind,-created_at,-_id` for full directory. A rename may reuse a display name. Show the slug to distinguish entries.

Example — `{_id:T,kind:"tag",name:"Gardens",slug:"gardens",status:"active",version:1,created_at:t,updated_at:t}`

### posts

`author_id:id→users` immutable, `slug?:s100` assigned at first publication, `status:draft|published|archived|hidden|deleted`, `working?:Copy`, `live?:Snapshot`, `published_at?:date` first release, `live_updated_at?:date` last release, `deleted_at?:date`, `version:int`, `like_count:long`, `comment_count:long`, `engagement_revision:long`, `created_at`, `updated_at`. Counters start at zero. Only author saves and lifecycle changes advance `updated_at`.

| Subdocument | Fields and constraints |
| --- | --- |
| Copy | `title:s160`, `markdown:string` ≤100,000 characters with whitespace preserved, `category_id?:id→terms`, `tag_ids:id[]→terms` unique 0–5, `cover_id?:id→media`, `cover_alt?:s160` required exactly with cover. Working copy required until deletion. A draft may have empty Markdown. |
| Snapshot | `title:s160`, `category_id:id`, `tag_ids:id[]`, optional cover pair from Copy, `html:string` sanitized ≤512 KiB, `plain_text:string` extracted ≤100,000 characters, `excerpt:string` first 240 plain characters, `renderer_version:int`, `markdown:string` source of that release only. Require nonblank body, correct active term kinds and an owned ready cover at release. |

| Index | Query |
| --- | --- |
| UQ slug partial where slug is a string | Direct public URL lookup with status check. Drafts omit slug |
| status, -published_at, -_id | Published feed, RSS and sitemap traversal |
| status, author_id, -published_at, -_id | Author publications and followed writers |
| status, live.category_id, -published_at, -_id | Category feed |
| status, live.tag_ids, -published_at, -_id | Tag and followed-tag feed, one multikey path |
| author_id, -updated_at, -_id | Own library, optional status as residual filter |
| status, -updated_at, -_id | Staff inventory for selected state |
| live.title text, live.plain_text text | One classic text index with default_language none. Search only published records, never index working text |
| working.cover_id and live.cover_id (two indexes) | Reference checks before cleaning unused media |
| deleted_at partial where present | Expired tombstone payload sweep |

Pick the most selective supported index for combined facets, apply other filters before limiting, then confirm via execution stats. Classic text uses a bounded blocking sort. Never project its score as the cursor. Use exact token OR semantics for normalized words, reject query operators. Apply a time budget and return a retryable error on timeout.

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> published: publish
    published --> published: release revision
    published --> archived: archive
    archived --> published: publish
    published --> hidden: staff hold
    hidden --> archived: staff clear
    draft --> deleted: delete
    archived --> deleted: delete
    published --> deleted: delete
    deleted --> [*]
```

Owner saves merge the supplied fields into `working` in draft, published or archived. Validate the resulting Copy before committing. Update only allowlisted nested paths with `$set` and remove cleared optional fields with `$unset`. A null `cover_id` removes both cover fields. A null `category_id` removes the category. Assign `tag_ids` as a complete array when present. Publish atomically copies a freshly rendered working version into `live`. Archived and hidden posts keep their last snapshot privately. Hidden freezes author writes. Delete immediately sets `deleted_at` and removes the post from all reads except restricted operational cleanup. After 30 days remove working and live content, keep the minimal ID, slug, owner, state, counters and dates. No restore API. Public visibility is exactly `status=published` with a live snapshot. Staff inventory projects only the last released content for published, hidden and archived states.

At first publish normalize title to lowercase ASCII hyphenated words, trim to 80 characters and fall back to `post`. Try the base, then append a hyphen and increasing lengths of the post’s ID on duplicate-key conflict, trimming the base to fit. Retry the whole transaction. Never release the slug. Term creation uses the submitted canonical slug and returns 409 on collision.

Example — `{_id:P,author_id:U,slug:"a-seed",status:"published",working:{title:"Two seeds",markdown:"Plant two.",category_id:C,tag_ids:[T]},live:{title:"A seed",markdown:"Plant one.",html:"<p>Plant one.</p>",plain_text:"Plant one.",excerpt:"Plant one.",category_id:C,tag_ids:[T],renderer_version:1},published_at:t,live_updated_at:t,like_count:1,comment_count:1,engagement_revision:2,version:3,created_at:t,updated_at:t}`

### media

`owner_id:id→users`, `content_type:image/jpeg|image/png|image/webp`, `bytes:int` 1–5,242,880, `staging_key:s256` random per ticket, `source_version?:s1024` pinned at completion, `status:pending|queued|processing|ready|failed`, `attempts:int` 0–3, `expires_at:date` policy expiry, `queued_at?:date`, `lease_until?:date`, `lease_id?:id`, `variants?:Variant[]`, `failure_code?:s40` safe enumeration from processor, `created_at`, `updated_at`. Variant has `size:small|large`, `key:s256` and positive `width,height:int`. Ready requires both WebP variants, max widths 480 and 1600 with no upscale.

Indexes — UQ `staging_key` for one ticket per object, `status,queued_at` for oldest queued work, `status,lease_until` for expired lease recovery, `status,updated_at` for unused media sweeps. Owner checks use primary key plus owner predicate.

Pending → queued → processing → ready or failed. Expired pending → failed. Pin a version observed within the ticket window. Repeated completion returns current state. Claim a lease atomically and accept completion only with current lease_id. Retry transient failures up to three attempts within five minutes. Delete staging versions after one day. Sweep unreferenced derivatives after seven days. Serialize cleanup against new attachments by conditionally touching the ready media row in the same transaction as save or publish, then invalidate an unreferenced row before deleting bytes. Retry orphan deletion safely.

Example — `{_id:M,owner_id:U,content_type:"image/jpeg",bytes:8192,staging_key:"incoming/r7",source_version:"v2",status:"ready",attempts:1,expires_at:future,queued_at:t,variants:[{size:"small",key:"r7/s.webp",width:480,height:320},{size:"large",key:"r7/l.webp",width:1200,height:800}],created_at:t,updated_at:t}`

## Community

### comments

`post_id:id→posts`, `author_id:id→users`, `body?:s2000` plain text, `status:visible|pending|hidden|deleted`, `version:int`, `created_at`, `updated_at`, `deleted_at?:date`. Three or more URL-like tokens → pending. Otherwise visible. Staff approve pending or hidden to visible, hide pending or visible. Author deletion is terminal, clears body immediately and retains reference metadata. Public queries additionally require a published parent.

Indexes — `post_id,status,-created_at,-_id` for public thread and count repair, `status,-created_at,-_id` for moderation queue. Single-target moderation uses the primary key.

Example — `{_id:D,post_id:P,author_id:V,body:"What soil did you use?",status:"visible",version:1,created_at:t,updated_at:t}`

### interactions

`user_id:id→users`, `post_id:id→posts`, `kind:like|bookmark`, `created_at`. Membership is presence. POST creates the membership once, DELETE removes it. Bookmark list joins published posts before page boundaries. Edges on a withdrawn article are dormant. Allow removal even if the article was withdrawn.

Indexes — UQ `user_id,post_id,kind` for per-post viewer state and idempotency, `user_id,kind,-created_at,-_id` for reading list, `post_id,kind` for like reconciliation.

Example — `{_id:I,user_id:V,post_id:P,kind:"like",created_at:t}`

### follows

`user_id:id→users`, `kind:author|tag`, `target_id:id→users or terms` by kind, `created_at`. Forbid self-follow. An author target must have an active writing role, a tag must be active. POST creates once, DELETE removes. Cap at 500 edges per user. Conditionally increment or decrement users.follow_count only on an actual edge change in the same transaction. Followed feed uses an OR over author and tag IDs, deduplicated by post before paging.

Indexes — UQ `user_id,kind,target_id` for membership, quota and feed expansion, `user_id,-created_at,-_id` for paged follow management.

Example — `{_id:F,user_id:V,kind:"tag",target_id:T,created_at:t}`

### reports

`reporter_id:id→users`, `target_type:post|comment`, `target_id:id→posts or comments`, `reason:spam|abuse|copyright|other`, `detail?:s500`, `status:open|resolved|dismissed`, `version:int`, `created_at`, `closed_at?:date`, `closed_by?:id→users`, `resolution?:s500`. Require a publicly visible target at creation. A terminal decision requires all three closing fields. A removed target still permits a documented disposition.

The first committed insert returns 201 with a Receipt containing `id` and `created_at`. A matching open case returns 200 with its original Receipt. Preserve its first reason, details and version. Write the report activity event only for the successful insert, in the same transaction. On a duplicate-key race, abort the losing transaction and read the winning open row from the primary. If it already closed, retry the visibility and creation checks with a bounded retry count. A new submission after closure can create a fresh case for a visible target.

Indexes — UQ `reporter_id,target_type,target_id` partial `status=open` coalesces repeat submissions. `status,-created_at,-_id` serves the queue. `created_at` supports weekly safety cohorts. `closed_at` supports retention cleanup.

Example — `{_id:Q,reporter_id:U,target_type:"comment",target_id:D,reason:"spam",status:"open",version:1,created_at:t}`

## Governance and operations

### settings

Singleton `_id:"site"`, `site_name:s80`, `description:s240`, `registration_open:bool`, `comments_open:bool`, `version:int`, `access_revision:int` internal admin membership serialization counter, `updated_at`. Read by primary key, no secondary index. Admin changes only supplied public settings with a version predicate. Preserve omitted fields and the internal `access_revision`. Comments switch gates creation. Registration switch gates new accounts. Prior verification links remain valid.

Example — `{_id:"site",site_name:"Field Notes",description:"Practical growing advice",registration_open:true,comments_open:true,version:1,access_revision:1,updated_at:t}`

### audit_events

`actor_id:id→users`, `action:s64` stable action name, `target_type:user|post|comment|term|report|settings`, `target_id:s24` hex ID or site, `reason:s500`, `request_id:s64`, `result:success`, `created_at`, `expires_at:date` after 365 days. Append the action and target, never a private payload. All committed staff mutations use the OpenAPI operationId as action. Denials go to the security log. Only the retention service may purge after verified export.

Indexes — `-created_at,-_id` for chronology and incremental export with overlap and ID deduplication, `actor_id,-created_at,-_id` and `action,-created_at,-_id` for filters, `expires_at` for controlled cleanup. Combined filters use one index plus residual predicate.

Example — `{_id:A,actor_id:W,action:"update_settings",target_type:"settings",target_id:"site",reason:"Close signup during event",request_id:"req-7",result:"success",created_at:t,expires_at:future}`

### activity_events

`kind:signup|login|first_publish|comment|report|bookmark|follow`, `user_id:id→users`, `subject_id:id` affected user, session, post, comment, report or edge, `created_at`, `expires_at:date` after 90 days. Append inside the source transition transaction. Count a first publication once per post, comments at submission including pending, reports once at creation, signup at registration. Removals never subtract historical events. A recreated edge has a new ID.

Indexes — UQ `kind,subject_id` suppresses retry duplicates, `kind,created_at,user_id` for daily counts and cohort joins, TTL `expires_at` for privacy. Store weekly aggregate counts in the monitoring system. Restrict daily queries to 31 days within the last 90 UTC dates.

Example — `{_id:E,kind:"first_publish",user_id:U,subject_id:P,created_at:t,expires_at:future}`

### migrations

`_id:s100` immutable ordered migration name, `checksum:s128`, `state:running|done|failed`, `checkpoint?:id` last completed batch, `lease_until:date`, `owner:s80` worker identity, `updated_at`. Primary key serializes claims and supplies version order. No secondary index.

Example — `{_id:"001-core",checksum:hash,state:"done",lease_until:t,owner:"release-1",updated_at:t}`

## Consistency, migrations and seeds

1. Use snapshot transactions with majority write concern for related changes. Execute session operations sequentially. For likes, increment only after an actual insert and decrement only on deletion. For comments use `int(new visible) − int(old visible)`. A parent-state change never erases counts. Serialize public creates against withdrawal using a conditional parent write. Increment a post’s internal `engagement_revision:long` for accepted community writes, including new bookmarks and pending comments that do not otherwise alter a counter. Re-read on conflicting upsert and retry transient transactions with bounds.
2. Reconcile counters twice daily in ID batches by counting source rows in the same snapshot as the repair write. A concurrent post write causes retry. Alert on negative values or unfinished scans. Keep primary key and time cursors deterministic across equal timestamps.
3. Disable automatic production index creation. A separate release identity claims each migration by name, confirms checksum, preflights duplicates, adds compatible fields and indexes, then backfills in resumable ID batches. Verify query plans and counts before tightening validation. Never silently merge conflicting identities. Stop on changed checksums or unmet prerequisites.
4. Seed the settings singleton and one active “General” category using insert-if-absent. Provision the first verified admin through a controlled operator identity and a one-time reset link with gateway enrollment. Record bootstrap in the protected operations log. Re-running seeds preserves edits and privileges. Use synthetic users for each role and state only in isolated tests.
5. Preserve previous readers during a release. For a sanitizer change regenerate from `live.markdown` using a version predicate and fail closed on obsolete unsafe projections. Remove legacy fields in a later release after the [rollback window](09-test-and-release-plan.md).
