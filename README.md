<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg">
  <img src="docs/assets/banner.svg" alt="kbog: write, publish, moderate. One open blog platform." width="100%">
</picture>

</div>

**kbog** is a publication platform made of three independent projects: a public site where people read and write, a staff console where editors keep it healthy, and one NestJS REST API on MongoDB behind both.

Readers find articles from a shared link or a search. Authors draft privately and publish deliberately. Editors review reports and hold or restore content with a recorded reason. Admins control access, site behavior and an audit trail.

## Status

The API, the reader site and the staff console are built and run against a development MongoDB. It is not production-ready yet.

| Area | State |
| --- | --- |
| Design documents, OpenAPI 3.1 contract | In [`docs/blog`](docs/blog/README.md). The contract does not list the AI routes yet |
| Sign in with Google, Facebook, KAuth, or email and password | Built. Provider linking follows the k-sso account policy |
| Posts, comments, likes, bookmarks, follows, feed, search | Built |
| Moderation, account management, audit trail, site settings, taxonomy, daily analytics | Built under `/api/v1/console/*` |
| Cover images, per-bucket rate limits, account mail queue | Built |
| Reader site (`app`) and staff console (`console`) | Built, in Vietnamese and English, with light and dark themes |
| Kati, the AI writer and staff assistant | Built. Off unless `AI_ENABLED=true` |
| Telemetry | Through NestJS Observe, only when its keys are set |

Not yet verified: automated tests cover identity, mail, ids and media reclaiming only. Posts, community, moderation, follows, insights, the AI features and both web projects have **no tests**. The social sign-in consent screens have not been checked here with real credentials.

## Kati

Kati is one AI account with two jobs, through any OpenAI-compatible endpoint.

- **On the site:** writes posts from news feeds, answers comments and helps authors draft.
- **In the console:** greets staff with a summary, chats about the site, and gives a safety reading of activity, posts, comments, reports, accounts, the audit log and settings.
- **On a schedule:** scans new posts and comments and mails violations to an address you set; looks after categories and tags, adding, renaming and removing them.

What it may change without a person: it manages categories and tags (an admin can switch this off; a term in use is retired, not deleted), and, only after an admin delegates it, it hides reported content that plainly breaks the rules. It never suspends an account or closes a report. Its judgements can be wrong.

The content it reviews is sent to the model endpoint you configure.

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
npm --prefix app install
npm --prefix console install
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
