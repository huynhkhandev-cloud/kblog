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
