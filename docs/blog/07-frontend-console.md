# Administration console

Use `console/src/main.tsx`, `console/src/App.tsx` and the React compiler configured in `console/vite.config.ts` for an authenticated SPA. The staff gateway requires MFA before serving the shell or its API proxy. [Role checks](05-auth-and-security.md#staff-ingress-and-grants) run in Nest even if a user navigates directly to a hidden route. Paths below are browser routes on the staff origin. Operation names refer to [OpenAPI](openapi.yaml).

## Sitemap

```mermaid
flowchart TD
    Gate["Staff gateway"] --> Login["Console login"]
    Login --> Dashboard["Daily activity"]
    Dashboard --> Posts["Released posts"]
    Dashboard --> Comments["Comment review"]
    Dashboard --> Reports["Reports"]
    Reports --> Posts
    Reports --> Comments
    Dashboard --> Admin["Admin tools"]
    Admin --> Users["User access"]
    Admin --> Terms["Categories and tags"]
    Admin --> Settings["Site settings"]
    Admin --> Audit["Audit history"]
```

## Routes and page contracts

All list views include Load more, visible active filters, explicit Reset and a deep link to each supported detail. Preserve list position on return. Counts reflect loaded rows unless an aggregate endpoint supplies a total.

| Route and grant | Content and actions | Loading, empty and error behavior |
| --- | --- | --- |
| `/login` — gateway | login bound to the verified email, refresh_session, get_profile, logout. Require editor or admin. Allow a local staff return path. | Mask shell until checks finish. Expired gateway returns to MFA. Denial shows request ID and sign out. |
| `/` — staff | get_analytics, last seven UTC dates including today. Provide inclusive date range up to 31 days in the 90-day window. Total signups, first publications, submitted comments and opened reports. Link to queues. | Show a loading table, zeroes for genuinely empty dates and an explicit unavailable state on failure. Identify today as partial. |
| `/users` and `/users/:id` — admin | list_users by status or exact email, get_user, update_user. Show handle, display name, email, signup date, role and status. Confirm changes with a reason and session impact. | Show empty search and clear action. Pending users and self are read-only. Re-fetch stale version before reconfirming. |
| `/posts` and `/posts/:id` — staff | list_staff_posts by published, hidden or archived, default published. Rows use StaffPostSummary.card. get_staff_post shows last released body, author, terms, slug, dates and state. moderate_post accepts hide on published or clear on hidden. | Keep queue while loading detail. Missing target links back. Explain that clear returns to archived. Archived rows are read-only. |
| `/comments` and `/comments/:id` — staff | list_staff_comments by pending, visible or hidden, default pending. get_staff_comment and get_staff_post supply author, literal body and context. moderate_comment offers approve or hide as allowed. | Empty queue names selected state. Unavailable parent displays a context warning. Deleted comments disappear on revalidation. |
| `/reports` and `/reports/:id` — staff | list_reports by open, resolved or dismissed, default open. get_report includes reason, detail, reporter ID and target. Inspect via get_staff_post or get_staff_comment. close_report requires a documented disposition. | Empty queue and retry on list failure. Show removed target explicitly. If action succeeds but close fails, keep the open case and retry only the disposition after reloading. |
| `/taxonomy/categories` and `/taxonomy/tags` — admin | list_terms by kind and optional status. create_term requires name and slug. update_term accepts a name, active/retired status or both with a reason. Show URL preview and permanent slug. | Blank catalog offers Create. On duplicate slug retain form and focus slug. Retiring explains existing links and publication rules. |
| `/settings` — admin | get_settings, edit site_name, description, registration_open and comments_open. Show exact change summary, collect reason and submit update_settings with version. | Load before enabling form. Reject empty names. On 409 compare current server values with local edits. Confirm retries explicitly. |
| `/audit` — admin | list_audit with actor_id and action filters. Display UTC time, actor ID, action, target, reason, result and copyable request ID. Detail expands within the row. | Read-only. Clear filters for no matches, retry failed pages without losing rows. Redact sensitive content by projection. |

Use `PATCH` for update_user, update_term and update_settings. Send only modified fields plus `version` and `reason`, including switches explicitly changed to `false`. Disable submission until at least one field changes. Replace the local baseline with the returned representation on success. After a 409, compare the latest record with the original baseline and require confirmation of the revised change set.

## Decision workflow

1. Select a row, open the linked detail and load its current version. Recheck the acting role and the target author. Route a conflict of interest to another moderator. Keep the list context and allow cancel.
2. Show the transition in words, affected resource and visibility consequences. Require a 1–500 character reason without sensitive data. Disable controls while sending the decision. For comment approval distinguish approval from actual visibility if the parent was withdrawn.
3. After success announce the new state, remove the row from mismatched queues and return focus to the next row or empty heading. A post hold prevents all owner changes. A report never triggers an automatic takedown.
4. Resolve a case after verifying any related action. Record the related request ID in the resolution where relevant. Dismiss when the complaint is unsupported. For an unavailable target record that fact. Closed cases are read-only. On an ambiguous timeout reload the case and target before deciding again.

## Components and state

| Component group | Responsibilities |
| --- | --- |
| StaffShell, RoleBoundary, SessionWarning | Filter navigation by capability, expose sign out, announce imminent expiry and discard private data after loss of access |
| QueueTable, FilterBar, StatusLabel, CursorPager | Semantic table headers, labeled filters, visible text states, focusable rows with real links and a next-page action |
| DetailPanel, SafeArticle, TargetContext, DecisionDialog | Render last release through the approved sink, escape all other text, trap focus, display reason errors and restore focus |
| AccountEditor, TermForm, SettingsForm, ConflictPanel | Track initial values and version, show field differences, prevent accidental navigation with dirty changes |
| RangePicker, DailyTable, VolumeChart, AuditRow | Align UTC labels and values, present an equivalent data table, show exact event detail and request ID |

Use URL state for queue, status, date interval and target ID. Keep exact email search in memory and redact request queries at the proxy. Use typed fetch with a session-scoped query map, in-flight deduplication and cancellation. Revalidate lists on focus and every 30 seconds while visible. Refetch detail before opening a decision. A background change flags a conflict and preserves unsent reasoning. Display server-confirmed values for privileged changes. Skip optimistic staff updates because a denied transition or audit failure must leave the decision visible for review.

Invalidate the affected detail, old and new queues, related case context, dashboard and audit after a successful mutation. Abort outstanding requests and clear the map on logout, principal switch or failed refresh. On 403 remove forbidden content immediately, recheck profile and redirect to the first allowed route. On 429 show the retry countdown. On network failure show request ID when present and label any retained data with its last successful refresh time.

## Accessibility, indexing and performance

Serve a route-specific title, `X-Robots-Tag: noindex, nofollow` and no-store on all console documents and data. Keep staff routes outside public sitemaps. Hashed static assets may be cached behind the gateway. Lazy-load route bundles, charts and article review. Fetch default pages of 20 and avoid loading article HTML into unrelated screens.

Provide skip navigation, landmark labels, keyboard-operable dialogs, reason character counts, status text alongside color and error summaries linked to invalid fields. Return focus to the initiating row after dialogs and preserve reading order at 320 CSS pixels. Use a labeled scroll region for wide tables. Support reduced motion, zoom and screen reader review of all chart values. Test the [same accessibility gate](09-test-and-release-plan.md) as the reader app.
