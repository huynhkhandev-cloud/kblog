# Development

## Setup

```bash
npm install                      # root: installs Husky and enables the git hooks
npm --prefix api install
npm --prefix app install
npm --prefix console install
cp api/.env.example api/.env     # then fill in MAIL_ENCRYPTION_KEY and provider keys
```

MongoDB must be reachable at `MONGODB_URI`. For mail in development, point `SMTP_HOST`/`SMTP_PORT` at a local catcher (the default is `127.0.0.1:1025`, no TLS).

## Run

```bash
npm --prefix api run start:dev   # HTTP API on PORT, routes under /api
npm --prefix app run dev         # reader site on http://localhost:5173
npm --prefix console run dev     # staff console on http://localhost:5174
npm --prefix api run build && npm --prefix api run worker:mail   # mail worker, separate process
npm --prefix api run build && npm --prefix api run worker:media  # optional extra image worker; the API already processes images itself
```

The image worker makes the 480 and 1600 pixel WebP variants for uploaded covers. Every ten minutes it also
reclaims storage: staged sources of failed uploads after one day, and variants of ready images that no post
uses after seven days. Without it running, uploads stay `queued` and covers never become ready.

With `NODE_ENV=production` the API and workers do not build indexes at startup. Run this once per release,
before sending traffic; it only adds indexes and never drops one:

```bash
npm --prefix api run build && npm --prefix api run db:indexes
```

Audit history is kept for 365 days. To copy it out first, run the export with its own identity and set
either `AUDIT_EXPORT_DIR` (a folder) or `AUDIT_EXPORT_BUCKET` (S3 or an S3-compatible store, with the same
`STORAGE_REGION` and `S3_ENDPOINT` as media). Each run writes one `audit-<time>.jsonl` object and updates
`checkpoint.json`; a run re-reads a one minute overlap and skips ids it already wrote, so it is safe to repeat
or schedule:

```bash
npm --prefix api run build && npm --prefix api run audit:export
```

## Verify

```bash
npm run verify                   # build and test api, app and console
```

`git push` runs the same command through Husky (`.husky/pre-push`) and is refused if it fails. Skip it only deliberately, with `git push --no-verify`.

## Layout rules

Files are named `<subject>.<role>.ts` with dotted stems and live in a subfolder named for their role. Tests sit in each feature's own `test/` folder, mirroring the source folders. See [docs/blog/02-architecture.md](blog/02-architecture.md). Login design: [docs/blog/11-login-and-provider-linking.md](blog/11-login-and-provider-linking.md).

## Public renderer (sitemap, RSS, article metadata)

After `npm --prefix app run build`, run the renderer next to the API:

```bash
API_INTERNAL_URL=http://localhost:3000/api/v1 PUBLIC_ORIGIN=http://localhost:4173 npm --prefix app run serve
```

It serves the built site, returns a real 404 for a missing article, puts the title, description and canonical link in the first response, and owns `/rss.xml`, `/sitemap.xml` and its shards. The home page and article pages are rendered by React on the server with the data already fetched, and the browser hydrates them without asking again. Other routes are drawn in the browser. `npm --prefix app run build` builds both bundles (`dist` and `dist-server`).

## Staff gateway (local fixture)

Console routes need a signed assertion from the staff gateway. Locally, a stand-in plays that part. It signs a five-minute assertion for one account, serves the public key, sends `/api` to the API and everything else to the console dev server. It refuses to start in production or CI, and its "MFA" is a stand-in, not a real second factor.

1. In `api/.env` set `STAFF_ISSUER=http://localhost:5176`, `STAFF_AUDIENCE=kbog-console` and `STAFF_JWKS_URL=http://localhost:5176/jwks.json`, then start the API.
2. Start the console (`npm --prefix console run dev`, port 5174).
3. Run the gateway with the email of an editor or admin account:

```bash
STAFF_FIXTURE_EMAIL=you@example.com npm --prefix api run gateway:fixture
```

4. Open `http://localhost:5175`. Leaving the three variables unset keeps console routes open in local and test, and closed in production.

## Environment

Copy the examples and fill them in. `api/.env` is read by the API, the workers and the operator commands;
`app/.env` by the public renderer. Both are ignored by git. `scripts/gen-secrets.sh` prints fresh random keys
to paste in; it writes nothing to disk.

```bash
cp api/.env.example api/.env
cp app/.env.example app/.env
scripts/gen-secrets.sh
```

## AI writer

The site's AI account runs inside the API process, so there is nothing extra to start. It does nothing unless
`AI_ENABLED=true`, and it needs `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL` for any OpenAI-compatible
`/chat/completions` endpoint. Each pass (every `AI_TICK_SECONDS`) it:

- replies, in the first of `AI_LANGUAGES`, to new comments from people on any recent post (up to `AI_REPLIES_PER_DAY`);
- leaves a playful comment and a like on one post it has not visited yet (up to `AI_COMMENTS_PER_DAY`);
- publishes a take on a fresh item from the RSS/Atom feeds in `AI_FEEDS`, in one of the `AI_LANGUAGES` picked at random, with a category and 2 to 4 tags it chooses (it creates any that do not exist yet) (up to `AI_POSTS_PER_DAY`, at least
  `AI_POST_GAP_MINUTES` apart), linking back to the source.

The search page also asks the writer for suggestions: `GET /api/v1/public/ai/suggestions?q=&lang=en|vi`. Answers are cached for
10 minutes per query and language (an older answer is served while a new one is fetched), and at most 20 model calls are made per minute.

The account is an author with `is_ai` set and no password, so it cannot sign in. Its name carries an "AI" badge on
posts, comments and its author page. Feed text, posts and comments reach the model fenced as untrusted data. Run
`npm run seed` first so the General category exists. To stop it, set `AI_ENABLED=false` or suspend the account in
the console. Every action is recorded once in `ai_actions` (kept 90 days), so a restart never repeats it.

### Staff assistant and background jobs

With `AI_ENABLED=true` the console also shows Kati's summary, chat and safety readings (`/api/v1/console/ai/*`).
Readings are cached for 10 minutes and capped per minute. Three jobs run inside the API process:

| Job | When | Does |
| --- | --- | --- |
| Safety scan | every `AI_SCAN_SECONDS` (default 300), only if `AI_ALERT_TO` is set | judges new or edited posts and comments once each and mails one digest of violations |
| Delegated reports | same interval, only while an admin has switched it on (Reports page) | hides at most 3 confidently judged items per pass, once each, and mails what it hid |
| Categories and tags | every 6 hours, on until an admin switches it off (Categories or Tags page) | adds, renames and removes terms; a term used by posts or followers is retired, an unused one is deleted |

| Variable | Meaning |
| --- | --- |
| `AI_ALERT_TO` | address that receives the alerts; empty turns the scan off |
| `AI_SCAN_SECONDS` | 30 to 3600 |
| `AI_ALERT_CONSOLE_URL` | console origin used for the links in the mail, default `http://localhost:5174` |

The alert and delegation mails are sent directly over SMTP by the API, not through the account mail queue, so they
need `SMTP_*` and `MAIL_FROM` but no mail worker.

## Migrations

Run the migration step before `db:indexes` on each release, as the release identity. It records each
migration by name with a checksum and a ten minute lease, resumes a failed one from its checkpoint, and stops
when a recorded migration has been edited. Add a new migration under `api/src/operations/migrations/` and
append it to the registry; never edit one that has run.

```bash
npm --prefix api run build && npm --prefix api run migrate
```

## Seed and counter repair

Run these as the release identity. Both are safe to repeat:

```bash
npm --prefix api run build && npm --prefix api run seed       # General category, only if absent
npm --prefix api run build && npm --prefix api run reconcile  # recount likes and visible comments from source rows
```

`reconcile` is meant to run twice a day. It skips a post whose engagement changed while it was counting.

## First administrator

Once, as the operator identity, provision the first admin. It creates a verified account with no password,
promotes it, records the bootstrap in the audit history and queues the normal one-time password link (the mail
worker sends it). It refuses to run when an admin already exists:

```bash
npm --prefix api run build && npm --prefix api run admin:bootstrap -- admin@example.com "Display Name"
```

## Backup and restore

Both scripts read `MONGODB_URI` from the environment and need the MongoDB Database Tools installed.

```bash
scripts/backup.sh backups
scripts/restore.sh backups/<file>.archive.gz
```

Restore replaces collections in the target database and asks you to type `yes`. Afterwards reapply any
removal decisions from the support process, then run `db:indexes` before reopening traffic.

## Latency probe

`scripts/bench.mjs` sends read-only requests to the public API and prints p50, p95 and p99 per route plus
status counts (429 shows the rate limit working). It sends no credentials and writes nothing:

```bash
node scripts/bench.mjs http://127.0.0.1:3000/api/v1 200 10
```

Members can reply in threads and react to comments, and share a published post to their own page at `/people/<handle>`, which anyone can see.
