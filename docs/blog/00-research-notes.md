# Research notes and decision record

**Access date for every link in sections 1–9 and the comparison tables below — 2026-12-23 (UTC).** Versions are the publishers’ stable npm `latest` tags on that date. Links to rolling manuals and tags can change. Product limits, estimates and retention periods are proposals for this platform. See [current state](02-architecture.md#current-state) for what is actually installed or declared.

## 1. Runtime and integration choices

| Subject | Evidence on the access date | Decision |
| --- | --- | --- |
| NestJS | `@nestjs/core` 12.7.6, Node ≥20, same version in `api/package-lock.json`. [Registry](https://registry.npmjs.org/@nestjs%2fcore/latest), [providers](https://docs.nestjs.com/fundamentals/custom-providers.md), [validation](https://docs.nestjs.com/application/validation.md) | Keep the Express bootstrap, feature modules and inject configuration through factories. Reject unknown properties with a global validation pipe. |
| Nest with Mongoose | `@nestjs/mongoose` 12.0.3 accepts Nest 11/12 and Mongoose 7/8/9. Mongoose 9.13.6 requires Node ≥20.19 and depends on `mongodb` ~7.9. [Adapter](https://registry.npmjs.org/@nestjs%2fmongoose/latest), [ODM](https://registry.npmjs.org/mongoose/latest), [Nest integration](https://docs.nestjs.com/data/mongodb.md), [transactions](https://mongoosejs.com/docs/transactions.html) | **Choose Mongoose**. Root `forRootAsync`, feature `forFeature`, named schemas and injected models suit the repository. Pass the session to every operation inside `Connection#transaction`. |
| Direct driver | `mongodb` 8.0.0 requires Node ≥22.24. One reusable MongoClient owns a connection pool. [Registry](https://registry.npmjs.org/mongodb/latest), [driver guide](https://www.mongodb.com/docs/drivers/node/current/connect/mongoclient/) | Viable for precise BSON control. The team would own schema mapping, lifecycle and provider registration. Keep the driver behind Mongoose for this CRUD-heavy design. |
| Vite | 8.4.5, Node ^20.19 or ≥22.12. [Registry](https://registry.npmjs.org/vite/latest), [Vite SSR guide](https://vite.dev/guide/ssr) | Pin a tested Node 24 patch in future CI. Keep separate browser and SSR entries for the public site. The console needs only the browser build. |
| React | React and React DOM 19.3.1 match the lower bounds of both client manifests. [React versions](https://react.dev/versions), [React package](https://registry.npmjs.org/react/latest), [DOM package](https://registry.npmjs.org/react-dom/latest), [streaming and hydration](https://react.dev/reference/react-dom/server/renderToPipeableStream) | Keep StrictMode and the existing compiler configuration. Hydrate server markup with `hydrateRoot`, use `createRoot` for client-only pages. |

**Resolving version differences.** The React site identifies the minor line 19.3. npm supplies the patch. The Nest manifest range starts at 12.0.1 while the lock resolves 12.7.6. Use the lock for reproducibility. The standalone driver’s latest major exceeds the ODM dependency range. Let the ODM resolve its compatible dependency. The clients lack locks, so the two manifests establish intent only. `app/README.md` and `console/README.md` flag the native compiler option as experimental. Retain the Babel path in both `vite.config.ts` files.

## 2. MongoDB for publication and discovery

| Choice | Findings and sources | Application |
| --- | --- | --- |
| Embed vs reference | A bounded child read with its parent benefits from locality. High cardinality and unlimited growth favor references. [MongoDB modeling](https://www.mongodb.com/docs/manual/data-modeling/concepts/embedding-vs-references/) | Embed working and live post content plus ≤5 tag IDs per copy. Reference shared taxonomy, users, comments, likes, bookmarks and follows. |
| Compound vs independent indexes | Prefixes determine which query shapes can use a compound key. [Index prefixes](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-compound/) | Lead with equalities, finish with sort time and a unique ID. Verify multikey tag plans on representative data. |
| Unique vs partial unique | Partial uniqueness applies only to matching documents. [Unique indexes](https://www.mongodb.com/docs/manual/core/index-unique/) | Permanently reserve published URLs, even after soft deletion. Use a partial unique key for open reports so a resolved target can be reported again. |
| Offset vs keyset | Deep skips scan preceding records. Range queries can seek. [Cursor guidance](https://www.mongodb.com/docs/manual/reference/method/cursor.skip/) | Use a signed cursor over a stable ordered pair and bind the filter and principal. No page-number promise. |
| Built-in text vs Atlas Search | One classic text index per collection, with no sort acceleration. Search provides ordered continuation via `searchAfter`. [Text limitations](https://www.mongodb.com/docs/manual/core/indexes/index-types/index-text/text-index-restrictions/), [MongoDB Search pagination](https://www.mongodb.com/docs/atlas/atlas-search/paginate-results/) | Use built-in `$text` on live title and body plus descending publication order initially. Benchmark common words. Move to a separately tested Search index for relevance, fuzziness or failed latency budgets. |
| Live count vs stored value | Recomputing periodically introduces lag. Multi-document transactions are atomic on replica sets. [Computed pattern](https://www.mongodb.com/docs/manual/data-modeling/design-patterns/computed-values/computed-schema-pattern/), [transactions](https://www.mongodb.com/docs/manual/core/transactions/) | Update post counts transactionally on membership changes, reconcile against source records. Switch hot posts to asynchronous aggregates only with an approved staleness budget. |
| Deletion vs expiry | TTL indexes perform background cleanup. [TTL indexes](https://www.mongodb.com/docs/manual/core/index-ttl/) | Enforce session expiry in authorization. Use explicit content tombstones to retain slugs and report references. |

The manual now uses “MongoDB Search” more broadly than older Atlas-specific examples. The design assumes only ordinary replica-set features for the MVP. Search availability must be checked for the selected host.

## 3. Identity and trust boundaries

| Alternatives | Decision and rationale | Primary evidence |
| --- | --- | --- |
| Bearer tokens in persistent browser storage, cookie-only sessions, or split storage | Keep a 10-minute JWT in memory. Put a one-use refresh secret in a Secure HttpOnly host cookie. This limits script access to long-lived credentials while keeping ordinary writes bearer-authenticated. | [Nest authentication](https://docs.nestjs.com/security/authentication.md), [OWASP storage](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html), [cookie scope](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie) |
| Reusable vs rotating refresh | Track lineage and revoke the family on reuse. Pin algorithm, issuer and per-client audience. Apply the replay defense from OAuth security guidance to first-party login. | [RFC 9700 `4.14](https://www.rfc-editor.org/rfc/rfc9700.txt), [RFC 8725 `3](https://www.rfc-editor.org/rfc/rfc8725.txt) |
| Argon2id vs bcrypt | Start at 19 MiB, 2 iterations and parallelism 1, then benchmark upward. bcrypt has a 72-byte input limit and is a legacy fallback. | [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) |
| Roles alone vs resource policies | Combine reader, author, editor and admin grants with owner, session and lifecycle checks. Test against ASVS 5.0.0 Level 2 and the 2023 API risks, especially object, function and property access. | [Nest policies](https://docs.nestjs.com/security/authorization.md), [ASVS](https://owasp.org/www-project-application-security-verification-standard/), [API Top 10](https://owasp.org/API-Security/editions/2023/en/0x11-t10/) |
| Same-site cookies alone vs layered checks | Require trusted origin and a custom header on browser authentication writes. Use fresh per-response nonces where needed. Cacheable article HTML uses external scripts and a static policy. | [OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html), [CSP](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html) |

Nest illustrates bearer renewal with a body token for mobile clients. Browser exposure differs. Follow OWASP for browser storage and IETF guidance for validation and renewal. Check the Nest authentication package against the MongoDB schema and replay contract before adopting its persistence adapters.

## 4. Editor and canonical format

| Option | Strength | Cost and decision |
| --- | --- | --- |
| Markdown textarea and preview | Portable plain text, predictable diffs, small client. [remark pipeline](https://raw.githubusercontent.com/remarkjs/remark/main/readme.md) | **Adopt** with formatting controls and a server preview. Limit the syntax to a documented subset. |
| Milkdown | Visual editing on ProseMirror and remark. [Project overview](https://raw.githubusercontent.com/Milkdown/milkdown/main/README.md) | Revisit after measuring editing friction. Requires round-trip fixtures and mobile selection testing. |
| Tiptap JSON | Structured rich nodes and extensions. [Content formats](https://tiptap.dev/docs/guides/output-json-html) | Defer schema versioning and extension migrations until richer blocks are required. |
| HTML as source | Convenient to display and import. [Tiptap export](https://tiptap.dev/docs/guides/output-json-html) | Repeated cleaning can destroy author intent. Treat HTML as a disposable projection. |

OWASP highlights DOMPurify for HTML contexts. The selected Markdown pipeline already has a syntax tree, so use an explicit `rehype-sanitize` schema as the last transformation before serialization. Disable raw HTML, escape plain fields by context and version the renderer. This addresses the same boundary with one server pipeline. [OWASP XSS prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html), [sanitizer security guidance](https://raw.githubusercontent.com/rehypejs/rehype-sanitize/main/readme.md)

## 5. Images

| Store or path | Evidence | Decision |
| --- | --- | --- |
| Amazon S3 form POST | Policy conditions support key, expiration and byte bounds. Versioning identifies each upload. [POST policy](https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-HTTPPOSTConstructPolicy.html), [version IDs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/Versioning.html) | Choose private versioned staging, a five-minute policy and processing of one pinned version. |
| Cloudflare R2 | Its presigned operations include PUT but exclude HTML form POST. [R2 limitations](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) | S3 compatibility varies. A switch requires another upload contract and equivalent limits. |
| API proxy | Central validation at the cost of API bandwidth. [OWASP file handling](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) | Keep bytes off the API. Verify ownership, signature, actual decoded dimensions and size before making derivatives eligible for delivery. |

A signed operation can be reusable during its validity. Bind the worker to an immutable input and never serve staging objects. Decode in isolation, cap pixels and memory, strip metadata, emit WebP variants without enlargement. Pixel metadata alone can be misleading. [S3 expiry and reuse](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html), [sharp input](https://sharp.pixelplumbing.com/api-constructor/), [resize](https://sharp.pixelplumbing.com/api-resize/)

## 6. Delivery, SEO and accessibility

| Model | Fit | Decision |
| --- | --- | --- |
| SPA | Static infrastructure, depends on script execution to expose content | Console and signed-in tools |
| Build-time prerender | Efficient for a fixed set of known URLs, requires regeneration after changes | Defer for editorial pages with frequent updates and takedowns |
| Request SSR | HTML, status and metadata ready on first response, requires a Node runtime | Public article and discovery pages |

Vite describes its SSR interface as low level. Isolate the integration behind one entry and test hydration parity. Crawlers may render JavaScript later. Return canonical URLs, readable text and proper HTTP errors immediately. [Vite SSR and SSG](https://vite.dev/guide/ssr), [React server rendering](https://react.dev/reference/react-dom/server/renderToPipeableStream), [Google JavaScript SEO](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)

- Supply title, type, image and URL for sharing. Generate canonical sitemap shards within 50,000 URLs and 50 MB uncompressed, plus a channel with stable item identifiers. [Open Graph](https://ogp.me/), [Google sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap), [RSS 2.0](https://www.rssboard.org/rss-specification)
- Measure p75 separately on mobile and desktop. Use LCP ≤2.5 s, INP ≤200 ms and CLS ≤0.1. Use INP in place of older FID-based targets. Test keyboard and focus behavior to WCAG 2.2 AA. [Web Vitals](https://web.dev/articles/vitals), [W3C WCAG 2.2 editor’s copy](https://w3c.github.io/wcag/guidelines/22/)

## 7. Comparable products

| Product | Documented behavior | Adopt for MVP | Defer |
| --- | --- | --- | --- |
| [Ghost staff](https://ghost.org/help/managing-your-team/) | Contributors draft, authors publish, editors oversee content | Distinct publishing and moderation grants | Additional contributor tier and staff profile options |
| [WordPress roles](https://wordpress.org/documentation/article/roles-and-capabilities/) and [comment queue](https://wordpress.org/documentation/article/comment-moderation/) | Capability groups, approval, link thresholds and bulk actions | Scoped staff permissions, review queue and suspicious-link rule | Custom roles, bulk changes and per-post overrides |
| [DEV editor](https://dev.to/p/editor_guide) | Markdown, tags, front matter and provider embeds | Markdown with explicit title and tag fields | Executable embeds and author-controlled metadata syntax |

These pages describe selected features. The last two columns express local priorities. Give verified members an explicit path to author status and keep abuse management separate from routine publication.

## 8. Moderation and audit

Use a global throttling guard with tighter buckets for authentication, uploads and reports. Nest’s current `ttl` unit is milliseconds and its built-in store is per process. Use atomic Redis counters with expiry across replicas. A held comment stays private pending a decision. Record staff changes with actor, target, reason, result and request ID in the same transaction. Exclude secrets and export a protected copy. [Nest throttling](https://docs.nestjs.com/security/rate-limiting.md), [Redis rate counters](https://redis.io/docs/latest/commands/incr/), [WordPress moderation](https://wordpress.org/documentation/article/comment-moderation/), [OWASP logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)

## 9. Test, contract and operations

| Finding | Decision |
| --- | --- |
| Nest supports Vitest and Supertest. Vitest can include files that tests never import. [Nest testing](https://docs.nestjs.com/fundamentals/testing.md), [Vitest coverage](https://vitest.dev/guide/coverage.html) | Preserve the two test patterns, explicitly include production sources in V8 coverage and exercise a disposable MongoDB replica set. |
| Frozen npm installs require a matching lock. Browser tests benefit from role locators and independent contexts. [npm ci](https://raw.githubusercontent.com/npm/cli/latest/docs/lib/content/commands/npm-ci.md), [Playwright](https://playwright.dev/docs/best-practices) | Create client locks during implementation before enforcing clean CI installs. Test the two origins in separate browser contexts. |
| OpenAPI 3.1 uses a JSON Schema 2020-12 foundation. The structural schema excludes validation of embedded schemas. [Specification](https://spec.openapis.org/oas/v3.1.1.html), [OAI schema](https://spec.openapis.org/oas/3.1/schema/2025-09-15) | Validate the document, then compile individual schemas and check references and operation permissions separately. |
| OpenTelemetry JS lists traces and metrics as stable, logs in development and browser instrumentation as experimental. [Signal status](https://opentelemetry.io/docs/languages/js/) | Use server traces and metrics plus redacted structured logs. Collect Web Vitals separately. `api/README.md` advertises Observe but `api/src/app.module.ts` has no registration. Evaluate it only after a data-handling review. |

## HTTP update semantics

Accessed 2026-12-23. Prefer PATCH for partial edits and commit the entire edit atomically. A version check prevents two editors from silently overwriting each other. POST handles creation and commands, including membership additions with an explicit duplicate policy. Reserve PUT for a future full-replacement contract. [RFC 5789 section 2](https://www.rfc-editor.org/rfc/rfc5789.txt), [RFC 9110 sections 9.3.3–9.3.4](https://www.rfc-editor.org/rfc/rfc9110.txt)

## Public caching, shared addresses and report receipts

Accessed 2026-12-23. These deployment values are proposed starting points. Verify them with the [release dataset](09-test-and-release-plan.md#release-dataset).

| Decision | Basis |
| --- | --- |
| Cache anonymous article HTML for 30 seconds and a live WebP cover for 300 seconds inside the managed CDN. Strip the CDN directive at egress and prevent downstream storage. | Targeted cache controls allow a CDN-specific freshness policy alongside browser no-store. Expiration alone cannot enforce immediate withdrawal. [RFC 9213 sections 2–3](https://www.rfc-editor.org/rfc/rfc9213.txt), [RFC 9111 section 5.2](https://www.rfc-editor.org/rfc/rfc9111.txt) |
| Increase anonymous origin read budgets and test shared networks. | IP-based denial can affect unrelated people behind one address. [RFC 6269 section 13.1](https://www.rfc-editor.org/rfc/rfc6269.txt) |
| Return 201 when creating a report and 200 when reusing its open receipt. | HTTP distinguishes successful creation from other successful processing. The same response schema supports both outcomes. [RFC 9110 sections 15.3.1–2](https://www.rfc-editor.org/rfc/rfc9110.txt) |

Next — [product requirements](01-product-requirements.md).
