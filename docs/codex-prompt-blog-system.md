# Codex prompt: Blog platform documentation

Copy everything inside the block below into Codex, with the repository root as the working directory.

````text
# ROLE
You are a senior software architect and technical writer. Your job in this task is to RESEARCH and WRITE DETAILED DESIGN DOCUMENTATION for a blog publishing platform. Do NOT implement the product. The only files you may create or edit are Markdown (and Mermaid/OpenAPI/JSON-schema) files under `docs/`.

# PROJECT CONTEXT
Monorepo at the current directory with three sub-projects:
- `api/`     : NestJS backend (TypeScript, npm, Vitest, oxlint, Prettier). Read `api/AGENTS.md`, `api/README.md`, `api/package.json`, `api/src/` first.
- `app/`     : Vite + TypeScript public site for readers/authors (inspect `app/package.json` and `app/src/` to detect the UI framework; do not assume).
- `console/` : Vite + TypeScript admin console for administrators/moderators (same inspection).
Database: MongoDB. 
Before writing anything, inspect the existing code, conventions, linting rules and folder structure so the documents match what is already there. Cite file paths when you rely on them.

# PRODUCT GOAL
A blog system where:
- Users (in `app/`) can register/login, read posts, search/filter, comment, like/bookmark, follow authors/tags, and write/edit/publish their own posts.
- Admins (in `console/`) can manage users, moderate posts and comments, manage categories/tags, review reports, configure site settings, and see analytics/audit logs.
- `api/` serves both clients through one REST API (clear separation of public, authenticated-user and admin route groups).

# RESEARCH REQUIREMENTS (use web search)
Search the internet and read primary sources. Do not rely on memory for versions or APIs. For each topic below, record the source URL, the date accessed, and the decision it informed in `docs/blog/00-research-notes.md`.
1. Current stable versions and recommended patterns: NestJS, Mongoose or the official MongoDB driver with NestJS (compare, pick one, justify), Vite, the UI framework detected in `app/` and `console/`.
2. MongoDB schema design for blogs: embedding vs referencing for posts/comments/likes/tags, indexing strategy, text search vs Atlas Search, pagination (cursor vs offset), slug uniqueness, soft delete, counters at scale.
3. Authentication and authorization: JWT access + refresh rotation, httpOnly cookie vs header storage, password hashing (argon2/bcrypt), RBAC (reader, author, editor, admin), OWASP ASVS and OWASP API Top 10 relevant items.
4. Rich-text/Markdown authoring: editor options (e.g. Tiptap, Milkdown, Markdown), server-side sanitization against XSS, storing content (Markdown vs JSON vs HTML) and the trade-offs.
5. Media uploads: object storage options (S3-compatible), signed uploads, image processing/resizing, size/type validation.
6. SEO and performance for a public blog built with Vite: SPA vs SSR/prerender options, meta tags, sitemap, RSS, Open Graph, Core Web Vitals.
7. Comparable products (e.g. Ghost, Medium, Dev.to, Hashnode, WordPress): feature comparison table, what to adopt for an MVP and what to defer.
8. Moderation, spam prevention, rate limiting (NestJS throttler), audit logging.
9. Testing, CI and observability recommendations that fit Vitest and the existing tooling.
If sources conflict or are outdated, say so explicitly and state which one you trusted and why. Never invent a library, API or version.

# DELIVERABLES (all under `docs/blog/`, in English)
1. `README.md`: index of all documents, reading order, glossary.
2. `00-research-notes.md`: findings and sources from the research step.
3. `01-product-requirements.md`: personas, user stories with IDs (US-xxx), functional and non-functional requirements, MVP vs later phases (MoSCoW), out-of-scope list, success metrics.
4. `02-architecture.md`: system context and container diagrams (Mermaid), module boundaries inside `api/`, how `app/` and `console/` talk to `api/`, environments, config and secrets handling, key technology decisions.
5. `03-data-model.md`: every MongoDB collection with fields, types, constraints, indexes (with the query each index serves), relationships, example documents, lifecycle states (e.g. draft -> in_review -> published -> archived), and migration/seed strategy.
6. `04-api-spec.md` plus `openapi.yaml`: all endpoints grouped as public / user / admin, with method, path, auth, roles, request/response schemas, pagination, filtering, error format, status codes and rate limits.
7. `05-auth-and-security.md`: auth flows (sequence diagrams), RBAC permission matrix, threat model (STRIDE or OWASP-based), input validation, sanitization, CSP/CORS/CSRF decisions, data privacy.
8. `06-frontend-app.md`: sitemap, routes, page-by-page requirements, component inventory, state management, data fetching/caching, SEO approach, accessibility, error/empty/loading states for `app/`.
9. `07-frontend-console.md`: same structure for `console/` (dashboard, user management, post/comment moderation, taxonomy, reports, settings, audit log).
10. `08-implementation-plan.md`: phased roadmap, work breakdown into small tasks (ID, description, affected folder, dependencies, acceptance criteria, estimate), and the proposed folder structure for `api/src`, `app/src` and `console/src` consistent with existing conventions.
11. `09-test-and-release-plan.md`: test strategy per layer (unit, integration with a Mongo test instance, e2e), coverage targets, CI pipeline, deployment and rollback, monitoring and logging.
12. `10-open-questions.md`: every assumption you had to make and every decision that needs the product owner's input, each with your recommended default.

# QUALITY RULES
- Be specific and decision-oriented: when there are options, show a short comparison table, then state the chosen option and the reason.
- Every requirement must be testable. Give acceptance criteria in Given/When/Then form for MVP user stories.
- Keep documents consistent: the same entity names, field names, role names and endpoint paths everywhere. Do a final cross-check pass and fix mismatches.
- Prefer boring, well-supported technology. Flag anything experimental.
- Mermaid diagrams must be syntactically valid. `openapi.yaml` must be valid OpenAPI 3.1.
- Do not modify files outside `docs/`. Do not run installs, migrations or any command that changes the database or git history.

# WORKFLOW
1. Inspect the repo and summarize what already exists (put this in `02-architecture.md` under "Current state").
2. Research, then write `00-research-notes.md`.
3. Write the documents in numeric order, keeping a running list of open questions.
4. Final pass: consistency check, link check between documents, validate the OpenAPI file if a validator is available offline.
5. Reply with a short summary: files created, the 10 most important decisions, and the open questions that block implementation.
````
