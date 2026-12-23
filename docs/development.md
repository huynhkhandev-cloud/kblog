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
npm --prefix api run build && npm --prefix api run worker:mail   # mail worker, separate process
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
