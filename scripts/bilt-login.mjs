// One-time local Bilt sign-in. Prints BILT_CLIENT_ID and BILT_REFRESH_TOKEN for .env / Netlify env.
// Run on your own machine: `npm run bilt:login`. Bilt only redirects to localhost:45454.
// Refresh tokens last up to 5 days; re-run before a demo if needed.
import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { execFile } from 'node:child_process';

const REALM = 'https://www.bilt.com/realms/BILT';
const REDIRECT = 'http://localhost:45454/callback';
const b64url = (buf) => buf.toString('base64url');

let clientId = process.env.BILT_CLIENT_ID;
if (!clientId) {
  const res = await fetch(`${REALM}/clients-registrations/openid-connect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_name: 'Clean Exit (local)',
      redirect_uris: [REDIRECT],
      grant_types: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_method: 'none',
    }),
  });
  if (!res.ok) {
    console.error(`Client registration failed (${res.status}). Set BILT_CLIENT_ID to an existing public client and re-run.`);
    process.exit(1);
  }
  clientId = (await res.json()).client_id;
}

const verifier = b64url(randomBytes(32));
const challenge = b64url(createHash('sha256').update(verifier).digest());
const state = b64url(randomBytes(16));
const authUrl = `${REALM}/protocol/openid-connect/auth?` + new URLSearchParams({
  response_type: 'code', client_id: clientId, redirect_uri: REDIRECT, scope: 'openid member:account:manage',
  code_challenge: challenge, code_challenge_method: 'S256', state, resource: 'https://mcp.bilt.com/mcp',
});

const server = createServer(async (req, res) => {
  const url = new URL(req.url, REDIRECT);
  if (url.pathname !== '/callback') return res.writeHead(404).end();
  if (url.searchParams.get('state') !== state) return res.writeHead(400).end('State mismatch');
  const tokenRes = await fetch(`${REALM}/protocol/openid-connect/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code', client_id: clientId, redirect_uri: REDIRECT,
      code: url.searchParams.get('code') ?? '', code_verifier: verifier,
    }),
  });
  if (!tokenRes.ok) {
    res.end('Sign-in failed. See terminal.');
    console.error(`Token exchange failed (${tokenRes.status})`);
    process.exit(1);
  }
  const t = await tokenRes.json();
  res.end('Signed in. You can close this tab.');
  console.log('\nAdd these to .env (never commit them):\n');
  console.log(`BILT_CLIENT_ID=${clientId}`);
  console.log(`BILT_REFRESH_TOKEN=${t.refresh_token}`);
  server.close();
});

server.listen(45454, () => {
  console.log('Opening Bilt sign-in. If it does not open, visit:\n' + authUrl);
  execFile(process.platform === 'darwin' ? 'open' : 'xdg-open', [authUrl], () => {});
});
