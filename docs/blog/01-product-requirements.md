# Product requirements

One public publication serves readers who discover articles through search and authors who return to revise them. The first release must let a new member publish independently and give staff a way to remove abuse, explain decisions and recover from mistakes. [Research](00-research-notes.md) informs the defaults. [Owner decisions](10-open-questions.md) identify the assumptions behind them.

## People and boundaries

| Persona | Job and constraint | Success signal |
| --- | --- | --- |
| Visitor on a slow phone | Open a shared link and find related reading before scripts load | Article and links appear in initial HTML |
| Returning reader | Keep a private reading list and follow subjects across devices | Same saved items after a fresh login |
| Independent author | Write gradually and protect the live version from partial edits | A saved change becomes public only on Publish |
| Editor on moderation duty | Resolve reports with context and reverse a mistaken hold | Another editor sees a consistent queue |
| Administrator | Control access, site behavior and accountability | Each privileged change has an attributable audit entry |

Visitor is anonymous. A user has one role. Reader capabilities extend to all active accounts, author capabilities to author, editor and admin. Editor and admin operate the console. Editorial actions there apply only to submitted public material and comments. Staff use the app for personal writing.

## MVP stories and functional acceptance

Each ID is a functional requirement and a release test. Each row supplies the complete Given/When/Then scenario. Negative assertions apply to direct API calls and the corresponding UI. Links to work items appear in the [implementation plan](08-implementation-plan.md).

| ID | As a person, I want to… | Given | When | Then |
| --- | --- | --- | --- | --- |
| US-001 | Register and prove control of my address | Registration is open and the email is new | I register and redeem a valid verification link | One reader becomes active, the link is consumed and I can sign in |
| US-002 | Resume and end my session | An active account and correct credentials | I log in, refresh, renew with the replacement and log out | Each renewal spends exactly one secret and logout invalidates the family including the access JWT |
| US-003 | Recover my account | An active account has two sessions | I complete a valid password reset | Both sessions end, the old password fails and the link cannot be reused |
| US-004 | Read from a link | One published article and one private draft | I open each URL with scripts disabled | The article returns 200 with body, byline and canonical URL. The draft returns 404 |
| US-005 | Search and narrow results | Two matching publications share a timestamp and another is hidden | I search with a tag, category and author filter and load the next page | All selected filters hold, each visible match appears once and the hidden one is absent |
| US-006 | Comment and retract | Comments are open on a published article | I post plain text and subsequently remove my comment | Visible count rises once and falls once. A second reader cannot remove it |
| US-007 | Like and save | I am signed in | I repeat each add, reload the reading list and remove both | One like is counted, one private bookmark appears, then both disappear |
| US-008 | Follow writers and tags | A writer and a tag share a published article | I follow both, visit Following, then unfollow both | The article appears once, then disappears if no remaining follow matches |
| US-009 | Report abuse | A visible post or comment | I submit a reason twice before review | The first request returns 201 and the second returns 200 with the same receipt. Staff see one open report. Public responses omit my identity as reporter |
| US-010 | Start writing | I am an active reader | I accept the author terms and enable writing | My role becomes author, old sessions end and the next login can create a draft |
| US-011 | Save a draft safely | I own a post open in two tabs | One tab saves and the other saves an older version | The first edit persists, the second gets 409 and the local text remains available for comparison |
| US-012 | Preview formatted content | A draft contains links, code and unsafe HTML | I preview and publish the same version | Both use the same sanitized markup. Code displays as text and unsafe content cannot execute |
| US-013 | Attach a cover | I own a valid JPEG and an oversized file | I upload each and select a processed cover with alt text | Only my ready image can be published. The original stays private |
| US-014 | Publish and revise | A valid draft has an active category | I publish, edit the title, save, then publish again | The first title stays live until the second publish. URL and first publication time remain stable |
| US-015 | Withdraw content | I own a published post | I archive it, republish it and finally delete it | Each withdrawal removes it from discovery and direct reads. The deleted slug stays reserved |
| US-016 | Triage reported content | I am an editor viewing an open case | I hide the target and resolve the report | Visitors lose access, the case records a reason and a concurrent stale resolution fails with 409 |
| US-017 | Correct a post decision | A post is hidden by staff | The author attempts publication and an editor later clears the hold | Publication is blocked during the hold. Clearing returns the post to archived for explicit republication |
| US-018 | Review spam | A new comment contains three links | I inspect the pending queue and approve it or hide it | Only approval adds one visible comment. A repeated stale decision fails |
| US-019 | Manage accounts | I am an admin and the target is another user | I suspend, reactivate or change their role | Old sessions are invalid and the next request enforces the new status. Self-lockout is refused |
| US-020 | Curate taxonomy | I am an admin | I create, rename and retire a category or tag | Its slug stays stable, existing links resolve and new publication with the retired term is rejected |
| US-021 | Change site behavior | I am an admin | I save site identity and close registration and comments | Public metadata reflects the edit. New signups and comments fail while existing articles remain readable |
| US-022 | See operating volume | I am staff with known fixtures across two UTC days | I select that interval on the dashboard | Each day shows the expected signups, first publications, comments and reports including zeroes |
| US-023 | Investigate a change | An admin changed a setting | I filter audit history by actor and action as an admin | The entry contains time, target, reason and request ID. An editor receives 403 |
| US-024 | Subscribe and share | A published article has a cover | I fetch its HTML, RSS and sitemap, then staff hide it and I fetch again | First reads agree on the canonical link and image metadata. Fresh platform responses then exclude the article |

## Priority and scope

| MoSCoW | Scope | Acceptance boundary |
| --- | --- | --- |
| Must — MVP | US-001 through US-024, NFR-01 through NFR-07 | All corresponding tests pass before public launch |
| Should — next | Review-before-publication option, comment replies, saved revision history | Separate approval transition, parent validation and recoverable immutable snapshots each need a revised contract |
| Could — later | Fuzzy ranking, visual editor, scheduled posts, digest mail | Prototype against search fixtures, Markdown round trips, duplicate job execution and unsubscribe tests respectively |
| Won’t in this plan | Paid memberships, ads, native apps, multi-tenancy, third-party plugins, syndicated imports, collaborative editing, arbitrary embeds | Excluded from estimates, data model and API |

## Non-functional release requirements

| ID | Target | Measurement |
| --- | --- | --- |
| NFR-01 | Public list/detail p95 ≤300 ms, text query ≤700 ms, ordinary authenticated writes ≤500 ms, 5xx <0.5% | 30 minutes at 50 reads/s and 5 writes/s on the [release dataset](09-test-and-release-plan.md). Measure API time, separate password and media jobs |
| NFR-02 | Monthly public-read availability ≥99.9%, recovery time ≤2 h and recovery point ≤15 min | One-minute synthetic reads and a quarterly timed restore with a known timestamp marker |
| NFR-03 | LCP ≤2.5 s, INP ≤200 ms, CLS ≤0.1 at p75 on each device class | Prelaunch [lab gates](09-test-and-release-plan.md), then rolling 28-day field readings with ≥200 eligible samples per metric and class |
| NFR-04 | WCAG 2.2 AA for both clients | Manual keyboard, screen reader, contrast and reflow checklist per page template, zero critical or serious automated findings |
| NFR-05 | No cross-user draft, bookmark or session disclosure, no executable author markup, all privileged mutations audited | Negative policy and sanitizer corpus plus failed audit write rollback test |
| NFR-06 | Fresh platform reads honor committed visibility changes and session revocation. Counter drift corrected within 24 h | Warm the article and cover caches, delay purge and probe every delivery surface immediately after a change. Inject count drift in a test database and run reconciliation |
| NFR-07 | 95% of valid covers ready within 60 s of completion, with a terminal result within 5 min | Time 100 accepted images under mixed load, including worker restart |

## Outcome measures

Review weekly after four complete UTC weeks. Display numerator, denominator and sample size. Mark an empty denominator as insufficient data. These proposed thresholds guide iteration, independent of release gates.

| Outcome | Calculation | Target and owner |
| --- | --- | --- |
| Activation | Accounts verified within 24 h divided by registrations in a matured weekly cohort | ≥60%, product |
| Time to value | New authors with a first publication within seven days of enrollment divided by new authors with seven days of observation | ≥30%, editorial |
| Useful reading | Distinct members creating a bookmark or follow during the week divided by distinct members logging in during that week, restricted to the login cohort | ≥15%, product |
| Safety | Cases resolved or dismissed within 24 h divided by reports opened in a week ending at least 24 h ago | ≥95%, moderation lead |

Calculate cohorts in a restricted weekly batch from lifecycle times and short-lived activity records. Persist only aggregate results from the weekly calculation. The console MVP presents daily volumes. [Data definitions](03-data-model.md) specify how edits, removals and retries affect the numbers.
