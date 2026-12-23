# Authentication, authorization and security

> **Superseded in part.** The shipped session model, password hash, ids and provider linking are in [11](11-login-and-provider-linking.md), which wins where it differs from this page.

See [identity records](03-data-model.md#identity), [route groups](04-api-spec.md) and [primary guidance](00-research-notes.md#3-identity-and-trust-boundaries). The proposed boundary is a first-party web application with separate app and staff origins.

## Account and session flows

> **As built.** The two diagrams and the token table below describe the original access-JWT plus rotating-refresh design, which was not shipped. The API issues one HttpOnly cookie session (`__Host-session`, Secure, Path=/, no Domain) that is looked up on every request, so there is no refresh route, no bearer token and no `X-Blog-Request` marker. Login answers `200 {user}`, logout `204`. Verification, recovery, registration (always `202`), password rules, throttling and staff-gateway checks stay as written. See [11](11-login-and-provider-linking.md) and [04](04-api-spec.md).

```mermaid
sequenceDiagram
    actor Member
    participant Web as App
    participant API as IdentityModule
    participant DB as MongoDB
    participant Mail as Mail provider
    Member->>Web: Enter email, handle, display name and password
    Web->>API: POST /public/auth/register
    API->>DB: Create pending reader and verify digest atomically
    API-->>Web: 202 generic acknowledgement
    opt New registration committed
        API->>Mail: Send one-use verification link
        Mail-->>Member: Deliver link to app origin
    end
    Member->>Web: Open link and confirm
    Web->>API: POST /public/auth/verify with token
    API->>DB: Consume valid challenge and activate
    API-->>Web: 204 or 400 invalid link
    Web->>API: POST /public/auth/login
    API->>DB: Check password, status and account version
    API->>DB: Commit session, generation 1 digest and login event
    API-->>Web: 200 access JWT, profile and HttpOnly refresh cookie
```

Registration accepts a normalized email, public handle and display name. Preserve passwords exactly, allow password managers and paste, require 12–128 characters, reject compromised choices using a local denylist. Hash with unique random salt through a maintained Argon2id implementation. Start at 19 MiB, two iterations and one lane, then tune under login concurrency and upgrade weaker hashes on successful login. Bound concurrent hashes and compare a dummy hash for unknown users. Use the same credential error for unknown, suspended, unverified and incorrect credentials.

Verification and recovery links carry 32 random bytes encoded as base64url in the URL fragment. The app copies the fragment into memory, removes it from history and requires an explicit submit. Use a fixed app origin with a no-referrer policy. Store only purpose-bound keyed digests. Verification lasts 24 hours, reset 15 minutes. Resend replaces the current challenge. A failed post-commit delivery triggers a provider error metric and the user can request another link. Expire abandoned pending accounts after seven days after checking for a concurrent activation.

```mermaid
sequenceDiagram
    participant Client as One browser origin
    participant API as IdentityModule
    participant DB as MongoDB
    Client->>API: POST /public/auth/refresh with cookie and request marker
    API->>DB: Resolve token, family, audience and user
    alt Current digest and active family
        API->>DB: Spend token, increment generation and insert successor in one transaction
        DB-->>API: Majority commit
        API-->>Client: 200 fresh JWT and replacement cookie
    else Previously spent digest
        API->>DB: Commit family revocation and record security event
        API-->>Client: 401 and clear cookie
    else Unknown, revoked or expired
        API-->>Client: 401 and clear cookie
    end
    opt Logout from an active family
        Client->>API: POST /public/auth/logout with current cookie
        API->>DB: Revoke identified family
        API-->>Client: 204 and expire cookie
    end
```

The logout exchange depicts a valid session. A missing or unknown cookie returns 401 and is cleared. The browser discards local identity in either case. Expired access alone must allow logout. Reuse revocation commits before returning an error, so transaction rollback cannot restore the family. After a write conflict, reload the token and apply the same spent-token rule. If a rotation response is lost, require a fresh login. Serialize refresh across tabs using an origin-scoped lock. Each tab reads the current cookie through the browser after acquiring the lock. Broadcast logout and account changes, never refresh material.

| Item | Rule |
| --- | --- |
| Access | JWT, 600 seconds, Authorization Bearer, memory only. Pin RS256 and a trusted key set, verify signature, `kid`, `iss`, `aud`, `sub`, `sid`, `iat`, `exp` and `auth_version`. Reject unknown keys, future issuance outside 30 s skew and expired tokens. |
| Refresh | Opaque 256-bit random secret, 30 days absolute on app, 8 hours on console. Set `__Host-blog_rt` with Secure, HttpOnly, SameSite=Strict, Path=/, no Domain and remaining Max-Age. Rotation preserves the original deadline. Strip cookies before unrelated internal forwarding. |
| Server check | At each protected request load session and user from primary. Require matching IDs, audience, active status and auth_version, live family and current role. JWT carries no authoritative permissions. Scope object reads by principal before loading sensitive fields. |
| Account changes | Reset, suspension, reactivation, role changes and author enrollment increment auth_version and revoke all families atomically. Require an active verified account for reset. Previous credentials and role claims cannot revive access. |
| Recovery | `POST /public/auth/forgot` returns 202 generically. `POST /public/auth/reset` consumes the challenge and changes the hash in the revocation transaction. Require login afterwards. Never email a password. |

## Staff ingress and grants

```mermaid
sequenceDiagram
    actor Operator
    participant Gate as Staff gateway
    participant UI as Console
    participant API as Nest API
    participant DB as MongoDB
    Operator->>Gate: Authenticate with MFA
    Gate-->>UI: Serve staff application with gateway session
    UI->>Gate: Login or protected request
    Gate->>API: Forward signed identity assertion and request
    API->>API: Verify trusted issuer, MFA, audience and identity binding
    API->>DB: Read current role and target version
    alt Authorized decision
        API->>DB: Commit transition and audit event
        API-->>UI: Updated resource
    else Denied or stale
        API-->>UI: 401, 403, 404 or 409
    end
```

Bind `__Host-staff` to a gateway MFA session. Ingress strips spoofable headers, recreates a short-lived signed assertion and connects over a trusted private channel. Verify issuer, approved keys, expiry, console audience, verified email matching the account and MFA evidence on every staff request. App audience cannot invoke staff actions. Restrict staff-host authentication to login, refresh and logout. Route recovery to the app. Ending a console session also ends the gateway session through its configured sign-out flow. Verify this integration before enabling staff access.

| Capability | Visitor | reader | author | editor | admin |
| --- | --- | --- | --- | --- | --- |
| Published content and taxonomy | Yes | Yes | Yes | Yes | Yes |
| Profile, comments, reports, bookmarks, likes, follows | — | Own | Own | Own | Own |
| Enable writing | — | Eligible once | — | — | — |
| Draft, preview, media, publish, archive, delete | — | — | Own | Own | Own |
| Console daily counts and case review | — | — | — | Yes | Yes |
| Hide or clear released posts, moderate comments | — | — | — | Yes | Yes |
| Change another verified user’s role or status | — | — | — | — | Yes |
| Manage terms and settings, read audit | — | — | — | — | Yes |
| Edit another user’s working copy, reveal secrets, modify audit | — | — | — | — | — |

Default deny. An eligible reader has an active verified account, no earlier author grant and accepts terms v1. Record first grant even for direct staff promotion. Any account may report visible content. Reject staff moderation of their own posts or comments and disposition of reports against that material and route it to another moderator. Reject self role or status changes and any change that would remove the last active admin. Serialize admin membership changes with a transaction touching the same settings singleton and recheck the acting admin inside it. Increment `access_revision` to serialize these checks independently of the settings version. Audit failure aborts the action.

## Input and browser controls

1. Cap JSON at 768 KiB before parsing. Accept JSON only for operations with JSON bodies. Reject malformed UTF-8, duplicate scalar query values, unknown properties, out-of-range integers, object-valued IDs and invalid enums. Convert validated DTOs to explicit fields and fixed query operators. Never pass a request object directly to Mongoose. Validate after normalization and before application of a version predicate.
2. Parse Markdown into a syntax tree. Allow paragraphs, h2–h4, lists, emphasis, strong, quotes, inline and fenced code, horizontal rules, line breaks and HTTPS links. Disable raw HTML, inline images, SVG, data URLs, iframes, styles and embeds. Normalize links and strip unsafe destinations. Apply a restrictive final `rehype-sanitize` allowlist and serialize once. Never mutate sanitized HTML afterward. Reuse the same renderer for preview and publication. Escape comments, names, reasons, search strings, titles, metadata and XML as text in the correct context.
3. Allow one audited React HTML sink for server-sanitized output. Escape script delimiters and `<` in hydration JSON. Set CSP with default-src 'self', script-src and style-src limited to self and per-response nonces where needed, object-src 'none', base-uri 'none', frame-ancestors 'none' and form-action 'self'. Allow only the exact upload origin in connect-src and exact preview host in img-src alongside self. Use fetch for signed forms. Cacheable article HTML loads executable code only from same-origin external assets under a static CSP. Exclude per-request nonces, session state and user-specific controls from that representation. Responses requiring a nonce bypass shared storage. Add HSTS after TLS verification, nosniff and restrictive referrer policy.
4. Serve REST through same-origin proxies. Disable cross-origin REST sharing. Require exact Origin and `X-Blog-Request: 1` on every auth POST, including login and logout. Reject missing or null origins. Ordinary protected calls require the Authorization header, ignore refresh cookies and reject foreign origins on writes. Bucket CORS allows specified app-origin uploads with required form headers only. Never return a wildcard credentialed origin.
5. Generate staging keys server-side. Sign key, content type, expiry and a 1–5,242,880 byte policy. Check actual length against declaration and signature against decoded format. Restrict to still JPEG, PNG and WebP, ≤20 million decoded pixels and ≤8,192 pixels per side. Reject frames, malformed metadata, decompression overruns and unsupported formats. Decode in a sandboxed worker with memory and time limits, apply orientation, remove metadata, re-encode both variants and discard partial output. Serve only through the live-cover check or a 60-second owner preview.
6. Count comments with three or more URL-like tokens as pending. Retain plain text and show the submitter its status. Enforce [rate budgets](04-api-spec.md#errors-and-limits) across replicas with `@nestjs/throttler`, a shared storage adapter and explicit shared bucket keys. Convert windows to milliseconds and test boundary and clock behavior.

## Threat model and verification

| OWASP API risk | Failure at this boundary | Control and release test |
| --- | --- | --- |
| API1 and API5 | Identifier substitution or direct admin request | Owner predicates, separate audience, gateway and role guard. Swap two identities and exercise every restricted operation |
| API2 | Captured access or refresh after revocation | Validate active family, test two rotations racing and reuse after logout |
| API3 | Profile leak or forged role in a save | Allowlisted DTOs and projections. Assert private fields absent from all public JSON, HTML and XML |
| API4 and API6 | Signup floods, costly search, repeated comments or upload abuse | Shared budgets, body caps, query timeout and queue leases. Test limits through two API replicas |
| API7 and API10 | Arbitrary network fetch or untrusted provider metadata | Fixed storage, mail and gateway endpoints, no URL import, validate response sizes and identity claims. Test invalid provider replies |
| API8 and API9 | Stale route or permissive host policy | Compare production route inventory to OpenAPI plus explicitly internal probes. Test foreign Origin, forged ingress headers and disabled debug paths |
| Cross-user cache disclosure or stale takedown | Private content or withdrawn material delivered by the CDN | Bypass on credentials, restrict cacheable routes, validate generation and test cross-session isolation, delayed purges and failed origin reads |
| Stored XSS and audit tampering | Unsafe preview or untraceable staff action | Malicious Markdown fixtures, nonce policy, append-only credentials, protected export and transactional rollback |

Maintain an ASVS 5.0.0 Level 2 applicability matrix during implementation. Record a test ID or reviewed exclusion per applicable control. Treat unresolved identity, authorization or stored-XSS findings as release blockers.

## Privacy and retention

Public fields are limited to byline, released content, taxonomy, visible comments and aggregate counts. Email is visible to the owner and admins. Bookmarks, follows and working copies are owner-only. Report identity and detail are staff-only. Exclude query strings, body text, credentials, email, signed URLs and raw IP addresses from log, trace and analytics exports. Avoid free-form personal data in decision reasons.

| Data | Proposed retention and removal |
| --- | --- |
| Pending account, link, session | Seven days pending, challenge until consumption or expiry, session lineage through absolute expiry |
| Deleted posts, comments and media | Remove deleted post content after 30 days, clear deleted comment body immediately, retain minimal references. Staging one day, unattached images seven days |
| Cases and audit | Purge closed cases after 180 days. Keep audit for 365 days with verified protected export. Approved holds suspend applicable purges |
| Activity and operations | Activity events 90 days, aggregated weekly counts 13 months, redacted logs 30 days, traces seven days, encrypted backup rotation 30 days |

Restrict export and deletion requests to a verified support process. Confirm account ownership, revoke sessions, remove private edges, redact identifiers and evaluate continued publication rights with the designated owner. Apply the same removal decisions after a restore before reopening traffic. [Policy decisions](10-open-questions.md) require owner approval before real user data.
