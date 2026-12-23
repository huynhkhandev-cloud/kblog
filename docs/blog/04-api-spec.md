# REST API contract

[OpenAPI 3.1.1](openapi.yaml) defines 61 operations under `/api/v1`. Prefix each path below with that base. Use HTTPS and UTF-8 JSON except for the WebP response and empty bodies. Keep the app and console on their own origins. XML, HTML, storage form POSTs and infrastructure probes are outside this REST surface.

## How to read the tables

Apply [the naming rules](02-architecture.md#naming-conventions) to payloads and handlers. For example, `GET /public/posts` maps to `list_posts` and accepts `author_id`, `category_id` and `tag_id`. The response uses `next_cursor`.

- Input names refer to closed schemas under `components.schemas` in the contract. `?` introduces query parameters. An asterisk means required. Path parameters are always required. Empty means no response body. For example `GET /api/v1/public/posts?tag_id=0193a5c0-7b3e-7c1a-8f2d-4e6b9a1c3d5f&limit=10` returns a PostCardPage.
- **Public** GET requests use anonymous projections. On the app origin, authentication POSTs require exact `Origin` and `X-Blog-Request: 1`. Login requires credentials, refresh and logout require the `__Host-blog_rt` cookie. Verification and reset consume the secret in JSON. Login and refresh set the new cookie. Logout clears it. All staff-host calls also require the MFA gateway session.
- **Member** requires a bearer JWT and an active reader, author, editor or admin. Enrollment is reader-only and checks `can_enroll`. **Writer** requires author, editor or admin and ownership. **Staff** requires editor or admin with console JWT and gateway identity. **Admin** requires admin under the same controls. Both clients can use profile and shared public lookups. [Security](05-auth-and-security.md) specifies issuer and audience checks.
- Every operation can return 400, 429, 500 and 503. The tables list remaining possible errors. The client receives `Cache-Control: no-store`. The managed CDN may reuse a successful anonymous get_cover response for 300 seconds under the [public cache policy](02-architecture.md#public-cache-policy). JSON and errors bypass caching. For forward compatibility ignore unknown response properties on consumption. Producers conform to the closed contract. Reject unknown input properties and query keys.

## Public and session entry points

| Method and path | Input | Success | Limit | Additional errors | Behavior |
| --- | --- | --- | --- | --- | --- |
| `GET /public/site` | — | `200 Site` | read | — | Read public identity and switches |
| `GET /public/posts` | `?q, author_id, category_id, tag_id, cursor, limit` | `200 PostCardPage` | read | — | List or search published snapshots |
| `GET /public/posts/{slug}` | — | `200 Article` | read | 404 | Read a live release by permanent slug |
| `GET /public/posts/{id}/covers/{cover_id}/{size}` | — | `200 webp` | image | 404 | Stream the current live cover |
| `GET /public/posts/{id}/comments` | `?cursor, limit` | `200 CommentPage` | read | 404 | List visible comments on a published post |
| `GET /public/authors/{handle}` | — | `200 Author` | read | 404 | Resolve the byline of a published writer |
| `GET /public/terms` | `?kind*, status, cursor, limit` | `200 TermPage` | read | — | Browse one taxonomy kind |
| `GET /public/terms/{kind}/{slug}` | — | `200 Term` | read | 404 | Resolve a term including retired terms |
| `POST /public/auth/register` | `Register` | `202 empty` | mail | 403, 409, 413, 415, 422 | Request a verification link for a new account |
| `POST /public/auth/resend` | `Email` | `202 empty` | mail | 403, 409, 413, 415, 422 | Replace a pending verification link |
| `POST /public/auth/verify` | `Challenge` | `204 empty` | auth | 403, 409, 413, 415, 422 | Activate a pending reader once |
| `POST /public/auth/forgot` | `Email` | `202 empty` | mail | 403, 409, 413, 415, 422 | Request a password reset link |
| `POST /public/auth/reset` | `Reset` | `204 empty` | auth | 403, 409, 413, 415, 422 | Consume reset link and revoke all families |
| `POST /public/auth/login` | `Login` | `200 Session` | auth | 401, 403, 409, 413, 415, 422 | Start a session for this ingress |
| `POST /public/auth/refresh` | — | `200 Session` | renew | 401, 403, 409, 422 | Rotate the refresh secret |
| `POST /public/auth/logout` | — | `204 empty` | renew | 401, 403, 409, 422 | Revoke this family and expire its cookie |

## Authenticated members

| Method and path | Input | Success | Limit | Additional errors | Behavior |
| --- | --- | --- | --- | --- | --- |
| `GET /me/profile` | — | `200 Profile` | member | 401, 403 | Read current identity and enrollment eligibility |
| `POST /me/author` | `Enrollment` | `204 empty` | write | 401, 403, 409, 413, 415, 422 | Grant first author access to an eligible reader and revoke sessions |
| `GET /me/posts/{id}/state` | — | `200 ViewerState` | member | 401, 403, 404 | Read my like and bookmark on a live post |
| `POST /me/posts/{id}/comments` | `CommentText` | `201 ReviewComment` | comment | 401, 403, 404, 409, 413, 415, 422 | Add a plain comment or submit it for review |
| `DELETE /me/comments/{id}` | `?version*` | `204 empty` | write | 401, 403, 404, 409, 422 | Remove my own comment |
| `GET /me/bookmarks` | `?cursor, limit` | `200 PostCardPage` | member | 401, 403 | List my visible saved articles |
| `GET /me/feed` | `?cursor, limit` | `200 PostCardPage` | member | 401, 403 | List distinct live articles from followed authors or tags |
| `GET /me/follows` | `?cursor, limit` | `200 FollowPage` | member | 401, 403 | List my follows including retired targets |
| `GET /me/follows/{kind}/{target_id}` | — | `200 FollowState` | member | 401, 403, 404 | Read my follow state |
| `POST /me/follows/{kind}/{target_id}` | — | `204 empty` | write | 401, 403, 404, 409, 422 | Follow a writer or tag once |
| `DELETE /me/follows/{kind}/{target_id}` | — | `204 empty` | write | 401, 403, 404, 409, 422 | Remove a follow if present |
| `POST /me/posts/{id}/like` | — | `204 empty` | write | 401, 403, 404, 409, 422 | Like a published post once |
| `DELETE /me/posts/{id}/like` | — | `204 empty` | write | 401, 403, 404, 409, 422 | Remove my like if present |
| `POST /me/posts/{id}/bookmark` | — | `204 empty` | write | 401, 403, 404, 409, 422 | Save a published post once |
| `DELETE /me/posts/{id}/bookmark` | — | `204 empty` | write | 401, 403, 404, 409, 422 | Remove my bookmark if present |
| `POST /me/reports` | `NewReport` | `201 Receipt` or `200 Receipt` | report | 401, 403, 404, 409, 413, 415, 422 | Create a report or reuse my open report on that target |

## Author tools

| Method and path | Input | Success | Limit | Additional errors | Behavior |
| --- | --- | --- | --- | --- | --- |
| `GET /me/posts` | `?status, cursor, limit` | `200 OwnSummaryPage` | member | 401, 403 | List my nondeleted posts |
| `POST /me/posts` | `Copy` | `201 OwnPost` | write | 401, 403, 404, 409, 413, 415, 422 | Create a private draft |
| `GET /me/posts/{id}` | — | `200 OwnPost` | member | 401, 403, 404 | Read my working copy and state |
| `PATCH /me/posts/{id}` | `SaveCopy` | `200 OwnPost` | write | 401, 403, 404, 409, 413, 415, 422 | Update selected fields of my working copy at a version |
| `POST /me/posts/{id}/publish` | `Revision` | `200 OwnPost` | write | 401, 403, 404, 409, 413, 415, 422 | Release my validated working copy |
| `POST /me/posts/{id}/archive` | `Revision` | `200 OwnPost` | write | 401, 403, 404, 409, 413, 415, 422 | Withdraw my published article |
| `DELETE /me/posts/{id}` | `?version*` | `204 empty` | write | 401, 403, 404, 409, 422 | Tombstone my unlocked post |
| `POST /me/preview` | `PreviewRequest` | `200 Preview` | write | 401, 403, 409, 413, 415, 422 | Render Markdown through the publication pipeline |
| `POST /me/media` | `UploadRequest` | `201 UploadTicket` | upload | 401, 403, 409, 413, 415, 422 | Sign a five-minute staging policy |
| `POST /me/media/{id}/complete` | — | `200 Media` | upload | 401, 403, 404, 409, 422 | Pin my upload and enqueue processing once |
| `GET /me/media/{id}` | — | `200 Media` | member | 401, 403, 404 | Poll my media and obtain a ready preview |

## Editor and admin

| Method and path | Input | Success | Limit | Additional errors | Behavior |
| --- | --- | --- | --- | --- | --- |
| `GET /console/analytics` | `?from*, to*` | `200 Analytics` | staff | 401, 403 | Read daily UTC volumes with zero filling |
| `GET /console/posts` | `?status*, cursor, limit` | `200 StaffPostPage` | staff | 401, 403 | List released content in one state |
| `GET /console/posts/{id}` | — | `200 StaffPost` | staff | 401, 403, 404 | Inspect the last released snapshot |
| `POST /console/posts/{id}/decision` | `PostDecision` | `200 StaffPost` | decide | 401, 403, 404, 409, 413, 415, 422 | Hide a publication or clear its hold to archived |
| `GET /console/comments` | `?status*, cursor, limit` | `200 ReviewCommentPage` | staff | 401, 403 | List comments in one queue |
| `GET /console/comments/{id}` | — | `200 ReviewComment` | staff | 401, 403, 404 | Inspect a nondeleted comment |
| `POST /console/comments/{id}/decision` | `CommentDecision` | `200 ReviewComment` | decide | 401, 403, 404, 409, 413, 415, 422 | Approve or hide a comment |
| `GET /console/reports` | `?status*, cursor, limit` | `200 ReportPage` | staff | 401, 403 | List cases by disposition |
| `GET /console/reports/{id}` | — | `200 Report` | staff | 401, 403, 404 | Inspect case and target reference |
| `POST /console/reports/{id}/decision` | `Disposition` | `200 Report` | decide | 401, 403, 404, 409, 413, 415, 422 | Resolve or dismiss an open case |

## Admin only

| Method and path | Input | Success | Limit | Additional errors | Behavior |
| --- | --- | --- | --- | --- | --- |
| `GET /console/users` | `?status, email, cursor, limit` | `200 AccountPage` | staff | 401, 403 | List users with exact email or status filters |
| `GET /console/users/{id}` | — | `200 Account` | staff | 401, 403, 404 | Read account access properties |
| `PATCH /console/users/{id}` | `AccountChange` | `200 Account` | decide | 401, 403, 404, 409, 413, 415, 422 | Change role, status or both on another verified account |
| `POST /console/terms` | `NewTerm` | `201 Term` | decide | 401, 403, 409, 413, 415, 422 | Create a term with a permanent slug |
| `PATCH /console/terms/{id}` | `TermChange` | `200 Term` | decide | 401, 403, 404, 409, 413, 415, 422 | Change the name, availability or both for a term |
| `GET /console/settings` | — | `200 Settings` | staff | 401, 403 | Load all site settings with their version |
| `PATCH /console/settings` | `SettingsChange` | `200 Settings` | decide | 401, 403, 409, 413, 415, 422 | Update selected site settings |
| `GET /console/audit` | `?actor_id, action, cursor, limit` | `200 AuditEventPage` | staff | 401, 403 | Search committed staff events |

## Reads, filtering and ordering

All pages are `{"items":[],"next_cursor":null}` at exhaustion. `limit` defaults to 20 and accepts 1–50. Fetch one extra row after visibility checks. Sign a base64url payload containing format version, route, normalized filters, principal scope, sort time, last ID and 30-minute expiry. Bind private cursors to user and role. Reject mismatches or expiry with 400 `INVALID_CURSOR`. Restart on filters changing. Clients deduplicate by ID across live changes.

| Result | Order, newest first | Additional rules |
| --- | --- | --- |
| Public posts and Following | published_at, id | Combine facets with AND. `q` is 2–100 characters of letters, numbers and spaces with at least one word. Match any word in released title or text. No query operators. |
| Bookmarks | Edge created_at, edge id | Return the matching PostCard, cursor on the edge. Skip withdrawn posts before taking the page. |
| Own and staff posts | updated_at, id | State filters apply before pagination. Staff must choose published, archived or hidden. The staff projection excludes working content. |
| Comments, follows, terms, accounts, reports and audit | created_at, id | Case-insensitive exact email after normalization. All other filters exact. Combined filters use AND. Follow labels are display names or term names. |
| Analytics | day ascending | Both dates inclusive. Accept at most 31 days within the last 90 UTC dates including today. Reject reversed or future dates. Zero-fill missing dates. |

For descending time `t` and ID `i`, the next predicate is `time < t OR (time = t AND _id < i)`. A mutable list can move between requests. Refresh from the first page after moderation. Public post cards contain public author, terms, optional cover dimensions and URLs, excerpt, release dates and counts. Detail adds sanitized HTML. Fetch viewer membership separately. A retired term can still resolve. Return an author by handle only when they have published content currently visible.

## Partial updates

Prefer `PATCH` for edits. The MVP has no full-replacement operation. Use `Content-Type: application/json` with the endpoint’s typed request body. Each request carries the last observed `version` and at least one editable field. Admins also supply `reason`. An omitted field keeps its current value. An explicit `false` turns a switch off.

| Operation | Example request | Effect |
| --- | --- | --- |
| `save_post` | `{"version":3,"working":{"title":"A seed"}}` | Change only the private title. Retain body, tags, category, cover and live release. |
| `update_user` | `{"version":2,"status":"suspended","reason":"Published spam"}` | Suspend this user, retain the role and revoke sessions. |
| `update_term` | `{"version":3,"name":"Gardening","reason":"Correct spelling"}` | Rename the term, retaining status, kind and slug. |
| `update_settings` | `{"version":7,"comments_open":false,"reason":"Pause new comments"}` | Close new comments and preserve registration and site identity. |

For `save_post`, merge fields inside `working`. Replace the entire `tag_ids` array when supplied, using `[]` to clear it. Clear the category with `category_id: null`. Supplying a new `cover_id` requires `cover_alt`. Clear both with `cover_id: null` alone. An alt-only change requires an existing cover. Reject all other nulls.

Reject unknown keys, missing metadata, empty edits and invalid field types with 400. Check the version and allowed state, validate the merged resource and apply all fields atomically. Return 409 for stale versions and 422 for invalid combinations in the resulting resource. On success, increment the version once and return 200 with the updated representation. Commit any required audit entry and session revocations in the same transaction. A failed edit commits no changes. After an uncertain response, read the latest version and reconcile before retrying.

## Write rules and retries

| Scenario | Required behavior |
| --- | --- |
| Registration and recovery | 202 for eligible and unknown or duplicate email requests, with the same empty body. A taken public handle can return 409. Verify and reset links are one-use. Registration closure returns 403. |
| Working copy | Create accepts Copy. Save uses SaveCopy with a nonempty WorkingChange. Publish and archive take `{"version":4}`. DELETE takes `?version=4`. |
| Publication | Require a nonblank body, active category, up to five distinct active tags and an owned ready cover if supplied. Fail 422 on invalid content. A state conflict or obsolete version is 409. A delete or archive hides the public URL immediately. |
| Community | Use POST to add and DELETE to remove a follow, like or bookmark. Repeating an already satisfied request returns 204 without duplicating counts or activity. Reading follows includes retired targets for removal. Reject self-follow and invalid kinds. Return the caller’s pending or visible comment on creation. |
| Reports | Return 201 for a new report and 200 for an existing open report from the same reporter on the same target type and ID. Both return Receipt with `id` and `created_at`. Repeats preserve the original details and count once. After closure a new submission on a still-visible target can return 201 again. |
| Media | POST the exact ticket fields and file last to `upload_url`. Use the returned media ID to complete, then poll status. A successful completion call acknowledges the record, including already queued or terminal states. Unknown source version or expired ticket returns 409. Ready previews expire after 60 s. |
| Staff actions | Include version and reason on updates, or `resolution` on a case decision. A case decision changes only the case. Apply hide first if warranted. StaffPostPage lists StaffPostSummary rows with a card and moderation state. The detail’s nested Article represents the last release. Image reads remain gated by current visibility. Use public term lists for the admin catalog. |
| Retry behavior | Retry GET on transient errors with jitter at most twice. For the three membership routes, repeat the same POST or DELETE safely while the same intent and authorization still hold. On uncertain create results, re-read the relevant list before another submission. Never automatically replay a password request, token rotation or moderation action. A stale edit requires user reconciliation. |

Example of an author release round trip with a version conflict after another tab saves

```http
POST /api/v1/me/posts/0193a5c0-7b3e-7c1a-8f2d-4e6b9a1c3d5f/publish HTTP/1.1
Authorization: Bearer <access-token>
Content-Type: application/json

{"version":4}
```

```json
{"code":"VERSION_CONFLICT","message":"Reload this post before publishing.","request_id":"req-921","fields":[{"path":"version","issue":"stale"}]}
```

## Errors and limits

Error content is `application/json` following Error. Return a safe message and request ID, optionally field paths and issues. Never include credentials, stack traces or raw validation input.

| Status | Representative code | Client action |
| --- | --- | --- |
| 400 | INVALID_INPUT, INVALID_CURSOR, INVALID_LINK | Correct input, restart paging or request a fresh link |
| 401 | UNAUTHENTICATED | Renew once on access expiry. Return to login if renewal fails |
| 403 | FORBIDDEN, REGISTRATION_CLOSED, COMMENTS_CLOSED | Remove restricted actions and explain the policy |
| 404 | NOT_FOUND | Show missing resource for absent and concealed objects alike |
| 409 | VERSION_CONFLICT, STATE_CONFLICT, DUPLICATE, FOLLOW_LIMIT | Reload server state and preserve local edits |
| 413, 415 | TOO_LARGE, UNSUPPORTED_TYPE | Change size or format |
| 422 | INVALID_CONTENT | Correct domain fields |
| 429 | RATE_LIMITED | Wait the integer seconds in `Retry-After` |
| 500, 503 | INTERNAL, UNAVAILABLE | Display request ID and offer a safe retry |

Each bucket is shared by operations with the same label. Enforce all applicable dimensions. Derive the client IP from trusted ingress and store only a keyed digest of the identifier. Anchor a fixed window at the first hit and expire counts atomically. Budget overshoot at boundaries is covered by an ingress burst limit.

| Label | Budget |
| --- | --- |
| read | 1200/IP/min at origin |
| image | 3000/IP/min at origin |
| mail | 3/IP/hour and 3/email/hour |
| auth | 10/IP/15 min |
| renew | 30/IP/min |
| member | 120/user/min |
| write | 30/user/min |
| comment | 5/user/min |
| report | 5/user/hour |
| upload | 20/user/hour |
| staff | 120/user/min |
| decide | 30/user/min |

Count anonymous JSON reads and SSR data calls against the read bucket. Count cover misses against image. CDN hits consume neither origin bucket. Apply separate edge burst protection. These shared-IP ceilings accommodate schools and offices. Test with many browsers behind one address and tune from 429 rates. Queries with `q` also consume 120/IP/min. Login additionally allows 5/email/15 min. Image ticket creation and completion share the upload budget. Rate limits for signed form submissions are separate storage controls. A failed rate store returns 503 for protected requests. The [internal sitemap traversal](02-architecture.md#request-and-data-flow) uses a workload-bound service budget in place of the browser IP bucket. A public caller cannot select that budget. [Release tests](09-test-and-release-plan.md) cover cross-replica limits.
