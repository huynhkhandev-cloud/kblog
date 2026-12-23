// Development-only staff gateway. It plays the part of the MFA gateway on a laptop: it signs the short-lived
// assertion the API demands and forwards /api to the API and everything else to the console dev server.
// It refuses to start outside local development, and its "MFA" is a stand-in, never a real second factor.
import { createServer, request as http_request } from 'node:http'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'

if (process.env.NODE_ENV === 'production' || process.env.CI === 'true') {
  process.stderr.write('The staff gateway fixture must not run outside local development.\n')
  process.exit(1)
}

const email = (process.env.STAFF_FIXTURE_EMAIL ?? '').trim().toLowerCase()
if (!email) {
  process.stderr.write('Set STAFF_FIXTURE_EMAIL to the verified email of an editor or admin account.\n')
  process.exit(1)
}

const PORT = Number(process.env.STAFF_FIXTURE_PORT ?? 5175)
const JWKS_PORT = Number(process.env.STAFF_FIXTURE_JWKS_PORT ?? 5176)
const API = new URL(process.env.API_URL ?? 'http://localhost:3000')
const CONSOLE = new URL(process.env.CONSOLE_URL ?? 'http://localhost:5174')
const issuer = process.env.STAFF_ISSUER ?? `http://localhost:${JWKS_PORT}`
const audience = process.env.STAFF_AUDIENCE ?? 'kbog-console'

const { publicKey, privateKey } = await generateKeyPair('ES256')
const jwk = { ...(await exportJWK(publicKey)), alg: 'ES256', use: 'sig', kid: 'fixture' }

// Serves the public key. Point STAFF_JWKS_URL at http://localhost:<JWKS_PORT>/jwks.json.
createServer((request, response) => {
  if (request.url === '/jwks.json') response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ keys: [jwk] }))
  else response.writeHead(404).end()
}).listen(JWKS_PORT, '127.0.0.1')

const assertion = () => new SignJWT({ email, email_verified: true, amr: ['pwd', 'mfa'] })
  .setProtectedHeader({ alg: 'ES256', kid: 'fixture' }).setIssuer(issuer).setAudience(audience).setIssuedAt().setExpirationTime('5m').sign(privateKey)

createServer(async (request, response) => {
  const to_api = (request.url ?? '').startsWith('/api/')
  const target = to_api ? API : CONSOLE
  // Anything a browser sent under this name is untrusted; only this gateway may set it.
  const headers = { ...request.headers, host: target.host }
  delete headers['x-staff-assertion']
  if (to_api) headers['x-staff-assertion'] = await assertion()
  const upstream = http_request({ hostname: target.hostname, port: target.port, path: request.url, method: request.method, headers }, (reply) => {
    response.writeHead(reply.statusCode ?? 502, reply.headers)
    reply.pipe(response)
  })
  upstream.on('error', () => { if (!response.headersSent) response.writeHead(502); response.end('Upstream unavailable') })
  request.pipe(upstream)
}).listen(PORT, '127.0.0.1', () => {
  process.stdout.write(`staff gateway fixture on http://localhost:${PORT}\n`)
  process.stdout.write(`API env: STAFF_ISSUER=${issuer} STAFF_AUDIENCE=${audience} STAFF_JWKS_URL=http://localhost:${JWKS_PORT}/jwks.json\n`)
})
