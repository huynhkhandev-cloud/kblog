# Reader and author application

Extend the React application in `app/src/main.tsx` and `app/src/App.tsx`, keeping the compiler and CSS conventions in `app/vite.config.ts` and `app/src/index.css`. Use the public Node renderer for discovery. Hydrate the same component tree after receiving public JSON. Private tools mount client-side with a session check. [Contract operation IDs](openapi.yaml) below identify the required calls.

## Sitemap and entry behavior

```mermaid
flowchart LR
    Home["Latest"] --> Search["Search and facets"]
    Home --> Article["Article and comments"]
    Search --> Article
    Article --> Author["Author archive"]
    Article --> Terms["Category and tag archives"]
    Home --> Login["Sign in, registration and recovery"]
    Login --> Library["Saved, Following and follow management"]
    Login --> Account["Account and author terms"]
    Account --> Studio["My posts"]
    Studio --> Edit["Compose, upload and preview"]
    Edit --> Article
```

| Route | Reader task and data | Loading, empty and failure behavior |
| --- | --- | --- |
| `/` | Latest public cards and active categories. Use get_site, list_posts, list_terms. Each card links the title, byline and terms. Offer Load more. | Render the first page on the server. Show “No published posts yet” on empty, a retryable 503 on failure. Keep previous cards during append. |
| `/search` | Form with q, category_id, tag_id and author_id. Use list_posts, preserve submitted URL and show removable filters. | Debounce text input 300 ms, abort earlier reads. Show result count for loaded items, clear-filters action and inline retry. |
| `/posts/:slug` | get_article plus list_comments by returned ID. Load the cover through get_cover using the supplied small_url and large_url. Show one h1, byline, dates, responsive cover and text. Offer copy link, like, bookmark, follow writer and report. | Send real 404 for missing publication. Keep article readable if discussion loading fails. Offer first-comment prompt if open, a closed notice otherwise. |
| `/authors/:handle` | get_author, list_posts by author_id and get_follow for signed-in visitors. Show byline, follow control and authored work. | Unknown byline → 404. Keep identity while more articles load. Refresh unavailable follow action on rejection. |
| `/categories/:slug` and `/tags/:slug` | get_term with category or tag, then list_posts by ID. Tags allow follow. Label retired terms and keep their archives. | Missing term → 404. Empty archive links home. Failed append preserves loaded items. |
| `/register` and `/verify` | get_site, register, resend_verification and verify_email. Explain public handle, display name and email verification. Handle the link fragment only after navigation. | Disable duplicate submission. Closed registration links to login. Generic inbox prompt and expired-link resend. |
| `/login`, `/forgot` and `/reset` | login, request_reset and reset_password. Accept a validated internal return path. Restore session via refresh_session. | Pending submit, generic credential error and recovery link. Expired reset offers a new request. Clear secret fields on completion. |
| `/account` | get_profile, logout and enroll_author. Show verified identity, current role, terms v1 and explicit acceptance. | Gate enrollment on can_enroll, disable until accepted. On success sign in again and return to My posts. |
| `/saved` | list_bookmarks and unbookmark_post. Show newest saved items with removal. | Skeleton on first visit, browse link on empty. Roll back failed removal and preserve the card’s position. |
| `/following` and `/following/manage` | list_feed, list_follows, follow and unfollow. Switch between feed and management. Rows use kind, label and target_id. | Explain how to follow on empty, allow removal of retired targets. Show quota conflicts with a management link. |
| `/studio` | list_own_posts with status filter, open editor, archive_post or delete_post after confirmation. Show last save time and separate status. | Readers see enrollment link. Empty library offers New post. Hidden rows are read-only. Refresh conflicts without losing the current filter. |
| `/studio/new` and `/studio/:id` | create_post, get_own_post, save_post, preview_post and publish_post. Edit title, Markdown, category, tags and one cover. Offer preview, save, publish and an explicit live link. | Never mount an empty editable form over a loading record. Focus invalid input, handle 409 by comparison, show missing draft on 404 and preserve unsent text on transient errors. |

Account, library and studio routes require login. Studio requires a writing role. Public engagement controls redirect visitors to login with the local route and anchor. After login return focus to the invoked action and require explicit confirmation before writing. Reject absolute, protocol-relative or auth-loop return URLs. Unrecognized routes send 404.

## Component inventory and interaction rules

| Components | Responsibility and invariant |
| --- | --- |
| AppShell, SkipLink, SearchForm, FilterBar, PostCard, FeedList, LoadMore | Landmarks, canonical links and progressive browsing. Offer crawlable article anchors. Retain keyboard focus after append and announce count. |
| ArticleBody, Byline, CoverImage, TermLink, ActionBar | Render sanitized article HTML only in the audited body component. get_viewer_state hydrates liked and bookmarked flags separately. Serialize like_post/unlike_post and bookmark_post/unbookmark_post per article. Use POST to add and DELETE to remove likes, bookmarks and follows. |
| CommentList, CommentForm, ReportDialog | Submit with add_comment, show pending receipt only to the sender, allow own delete_comment with version. Use report_target for posts or comments. Read the HTTP status before decoding Receipt. Show “Report submitted” for 201 and “Already reported” for 200. Keep one confirmation per receipt ID. Prevent duplicate submits, return focus to trigger and render all free text literally. |
| AuthForm, SessionBoundary, AuthorAgreement, FollowButton | Field labels and error summaries. Follow controls use get_follow and restrict self-follow. Announce status changes. |
| PostEditor, MarkdownToolbar, TermPicker, CoverUploader, PreviewPanel, ConflictDialog | Separate working state, last server version, last preview and publication state. Support headings, links, emphasis, lists and fenced code with keyboard commands and visible buttons. |

Create the draft only on an intentional first save with a valid title. Replace the new route with its ID. Autosave subsequent dirty edits after two seconds idle, one request at a time. Send `PATCH /me/posts/{id}` with the last acknowledged `version` and only changed fields in `working`. Skip empty edits. Use `[]` to clear tags and `null` to clear the category or cover ID. Keep edits typed during a request, recompute the next change set against the acknowledged copy and use the returned version. Display Saving, Saved or Save failed. Flush saves before publishing. On 409 stop autosave, load the current copy alongside local text and allow copy, discard or explicit merge and resave. Warn on leaving a dirty page. Keep unsent work in memory during in-page reauthentication.

For a cover, reject invalid type and size before requesting create_upload. Send signed fields to storage without API credentials. Call complete_upload and poll get_media at 2, 4, 8 then 15-second intervals until ready, failed or five minutes. Require alt text when attaching the ready ID. On a failed ticket request a fresh upload. Refresh an expired preview URL through get_media. Request a server-rendered preview through preview_post on demand. Gate final release on valid category, tags, body and cover.

## State and cache policy

Only the public article HTML and current cover variants qualify for the [managed edge cache](02-architecture.md#public-cache-policy). Use a 30-second HTML window and a 300-second cover window. Fetch comment bodies, session tools and viewer flags separately after hydration. Reserve layout space for these controls. Refresh counts on focus and after engagement. Remove unavailable covers on 404 and recheck the article. Never cache these documents or images in a service worker.

| State | Owner | Lifetime and invalidation |
| --- | --- | --- |
| Search, term, library filter and route | Router and URL | Back restores submitted filters and scroll. Reset cursor on any filter change. |
| Public snapshots | Request-scoped SSR loader and browser fetch client | Seed hydration once. Coalesce identical in-flight reads, refresh on navigation and focus. Evict entries on 404. Avoid stale article display after withdrawal. |
| Session and viewer queries | Session context plus memory query map keyed by principal, endpoint and parameters | Single refresh per origin at a time. Clear on user change, logout or failed refresh. Recheck after 401, never silently replay an uncertain mutation. |
| Editor, dialogs and forms | Local reducer or component state | No persistent credentials or draft cache. Cancel stale preview work. Never replace dirty content on background refresh. |

Use typed fetch wrappers derived from [the contract](04-api-spec.md). React state and URL state suffice for MVP. Defer a global store until state must span independent workflows. After publish invalidate own library, article, archives, search and Following. Update counts only on confirmed mutations or roll back the exact optimistic delta. Refetch thread after comment changes and saved/follow lists after edge changes. Respect Retry-After and display a request ID on service errors.

## SEO, performance and accessibility

- SSR home, article, author and taxonomy pages. Resolve data and 404 before streaming. Set unique title, description, absolute canonical, og:title, og:type, og:url and og:image (site default without cover). Article pages use type article, first publication and modified dates and escaped BlogPosting JSON-LD. Serve identical content to human and crawler. Mark search, filtered duplicates, private and auth pages noindex.
- `/rss.xml` includes the latest 20 published items, channel title, link and description, XML-escaped excerpt, UTC publication date and stable permalink GUID. `/sitemap.xml` indexes `/sitemaps/:part.xml` shards for home and canonical published articles, linked writers and terms. Traverse one cursor chain per generation, deduplicate URLs, cap shards at 45,000 URLs or 45 MB and split on the first bound. Capture the first publication tuple as the upper bound for each traversal. Recheck current visibility on each request, stream XML and abort incomplete generation on errors. Use an authenticated internal network path for the renderer’s anonymous projection reads with a dedicated, bounded service budget. Partition article URLs into disjoint UTC publication ranges with ID tie-breaks and keep term and author URLs in separate shards. Generate the ranges from the ordered public traversal.
- Reserve image dimensions, supply srcset and sizes, prioritize the first cover, lazy-load below the fold and split studio code from public bundles. Collect aggregate Web Vitals subject to [privacy decisions](10-open-questions.md). Verify [performance targets](01-product-requirements.md#non-functional-release-requirements).
- Test landmarks, unique headings, visible focus, 320 CSS pixel reflow, high contrast, 200% zoom, reduced motion and keyboard-only authoring. Give forms autocomplete hints, linked inline errors and live regions. Dialogs trap and restore focus. Use aria-pressed for toggles, text labels for states, and explicit pagination alongside any automatic loading.
