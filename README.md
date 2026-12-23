<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg">
  <img src="docs/assets/banner.svg" alt="kbog: write, publish, moderate. One open blog platform." width="100%">
</picture>

</div>

**kbog** is a publication platform made of three independent projects: a public site where people read and write, a staff console where editors keep it healthy, and one NestJS REST API on MongoDB behind both.

Readers find articles from a shared link or a search. Authors draft privately and publish deliberately. Editors review reports and hold or restore content with a recorded reason. Admins control access, site behavior and an audit trail.

## Status

The design is complete and the first backend slice is built. Be precise about what exists:

| Area | State |
| --- | --- |
| Design documents, OpenAPI 3.1 contract (60 operations) | Done, in [`docs/blog`](docs/blog/README.md) |
| Sign in with Google, Facebook, KAuth, or email and password | Built in `api/`. Provider linking follows the k-sso account policy |
| Account verification and password reset by email | Built. A sealed queue and a separate worker deliver over SMTP |
| Roles, profile, author enrollment, error body, request ids, cursor pagination | Built and wired |
| Site settings, taxonomy, posts with Markdown rendering and publishing, comments, likes, bookmarks, follows and feed | Built |
| Reports, moderation of posts and comments, account management, audit trail, daily analytics | Built under `/api/v1/console/*` |
| Cover images (signed upload, WebP worker, public cover route), per-bucket rate limits | Built. Run the worker with `npm --prefix api run worker:media`. Counters are shared through MongoDB |
| Reader site (`app`) and staff console (`console`) | Built: all routes in docs 06 and 07. A Node renderer server-renders the home and article pages and serves `/sitemap.xml` and `/rss.xml`; other routes render in the browser |
| Telemetry | Wired through NestJS Observe. It reports only when `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` are set |
| `app/` and `console/` | Starter projects only. No screens yet |

Not yet verified: the identity code has unit and flow tests against in-memory fakes. The newer modules (posts, community, moderation, follows, insights) have **no tests**, and no MongoDB layer has been **run against a live database**, and the Google, Facebook and KAuth consent screens have not been exercised with real credentials. Mail delivery through Cloudflare Email Sending has been sent and received once.

## Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/architecture-dark.svg">
  <img src="docs/assets/architecture.svg" alt="The app and the console call one NestJS API. The API uses MongoDB and hands mail to a separate worker that delivers over SMTP." width="100%">
</picture>

| Project | Role | Stack |
| --- | --- | --- |
| [`api/`](api) | REST API under `/api/v1`, mail worker | NestJS 12 (ESM), Mongoose, Zod, Vitest |
| [`app/`](app) | Reader and author site | React 19, Vite 8, TypeScript |
| [`console/`](console) | Staff console | React 19, Vite 8, TypeScript |

Each project keeps its own `package.json` and lockfile. The root only holds the git hooks.

## What it does

- **Read without scripts.** Articles render as HTML first, with a stable URL that is never reused, even after deletion.
- **Write safely.** A draft is private. A change goes live only when the author publishes, and two tabs cannot silently overwrite each other.
- **Sign in your way.** Google, Facebook, KAuth or a password. A provider is never merged into an existing account by email; link it from a signed-in session.
- **Moderate with context.** Reports collapse into one case, decisions carry a reason and stale decisions fail with a conflict.
- **Stay accountable.** Every privileged change leaves an audit event with actor, target, reason and request id.

## Security

- Cookie sessions on the first-party `@nestjs/authentication`; scrypt password hashes; timing-safe credential checks that never reveal whether an email exists.
- Provider email must be verified before an account is created. The last way to sign in cannot be removed.
- Queued mail is sealed with AES-256-GCM and bound to its job; secrets come only from the environment and are never logged.
- Schema validation on every body and query, a closed error body with a request id and `no-store`.

Report a vulnerability privately to the maintainer rather than in a public issue.

## Get started

Setup, running, tests and the pre-push hook are in [`docs/development.md`](docs/development.md). In short:

```bash
npm install                      # root: enables the Husky hooks
npm --prefix api install
cp api/.env.example api/.env     # fill in the values
npm run verify                   # build and test every project
```

`git push` runs `npm run verify` first and stops if anything fails.

## Documentation

| Start here | |
| --- | --- |
| [Product requirements](docs/blog/01-product-requirements.md) | Personas, 24 user stories, quality targets |
| [Architecture](docs/blog/02-architecture.md) | Boundaries, naming conventions, configuration |
| [Data model](docs/blog/03-data-model.md) and [API](docs/blog/04-api-spec.md) | 15 collections, every route, [OpenAPI](docs/blog/openapi.yaml) |
| [Login and provider linking](docs/blog/11-login-and-provider-linking.md) | As built; overrides the auth chapter where they differ |
| [Implementation plan](docs/blog/08-implementation-plan.md) | 34 tasks, dependencies, folder layout |
| [Open questions](docs/blog/10-open-questions.md) | Decisions that still need an owner |

## Conventions

Files are named `<subject>.<role>.ts` with dotted stems and sit in a folder named for their role. Tests live in each feature's own `test/` folder. Identifiers, JSON keys and database fields use `snake_case`; ids are UUID v7. Full rules: [naming conventions](docs/blog/02-architecture.md#naming-conventions).

## License

No license has been chosen yet, so all rights are reserved until one is added.

## Contact

Maintainer: Huynh Khan, via [GitHub](https://github.com/huynhkhandev-cloud/kblog).
