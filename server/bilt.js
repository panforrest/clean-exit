// Lease end date from the Bilt MCP server (read-only).
//
// Demo mode (the default) never calls Bilt and returns a synthetic date, so no real lease data can
// appear in a public demo or video. Set DEMO_MODE=false plus BILT_CLIENT_ID and BILT_REFRESH_TOKEN
// (from `npm run bilt:login`) to read the real lease.
//
// Only the lease end date leaves this module; no other account data is exposed.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const MCP_URL = 'https://mcp.bilt.com/mcp';
const TOKEN_URL = 'https://www.bilt.com/realms/BILT/protocol/openid-connect/token';
const CACHE_MS = 10 * 60 * 1000; // lease end barely changes; keeps us far under 60 calls/min

export const isDemo = () => process.env.DEMO_MODE !== 'false';

let refreshToken = process.env.BILT_REFRESH_TOKEN;
let access = null; // { token, expiresAt }
let cached = null; // { at, value }

async function getAccessToken() {
  if (access && Date.now() < access.expiresAt - 60_000) return access.token;
  if (!process.env.BILT_CLIENT_ID || !refreshToken) throw new Error('Bilt credentials not configured');
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', client_id: process.env.BILT_CLIENT_ID, refresh_token: refreshToken }),
  });
  if (!res.ok) throw new Error(`Bilt token refresh failed (${res.status})`);
  const t = await res.json();
  // Keycloak rotates refresh tokens; keep the new one for this process's lifetime.
  if (t.refresh_token) refreshToken = t.refresh_token;
  access = { token: t.access_token, expiresAt: Date.now() + (t.expires_in ?? 900) * 1000 };
  return access.token;
}

async function callTool(name, args = {}) {
  const token = await getAccessToken();
  const transport = new StreamableHTTPClientTransport(new URL(MCP_URL), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: 'clean-exit', version: '0.1.0' });
  await client.connect(transport);
  try {
    const result = await client.callTool({ name, arguments: args });
    if (result.isError) throw new Error(`Bilt tool ${name} returned an error`);
    if (result.structuredContent) return result.structuredContent;
    const text = result.content?.find((c) => c.type === 'text')?.text;
    return JSON.parse(text);
  } finally {
    await client.close().catch(() => {});
  }
}

// "2027-01-31", "2027-01-31T00:00:00Z", epoch ms -> "2027-01-31" (or null)
export function toDateOnly(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

// Pick the lease end from get_all_units: the currently selected unit first, then any rental.
export function leaseEndFromUnits(units) {
  const data = units?.data ?? units;
  const candidates = [
    data?.currentlySelectedUnit,
    ...(data?.inNetworkRentals ?? []),
    ...(data?.outOfNetworkRentals ?? []),
  ];
  for (const u of candidates) {
    const end = toDateOnly(u?.leaseExpire);
    if (end) return end;
  }
  return null;
}

// Real:  { available: true, demo: false, endDate: "YYYY-MM-DD" }
// Demo:  { available: true, demo: true, daysLeft: N }  (browser derives the date in its own time zone)
// Error: { available: false, demo: false, reason }
export async function getLease() {
  if (isDemo()) return { available: true, demo: true, daysLeft: Number(process.env.DEMO_LEASE_DAYS) || 21 };
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  let value;
  try {
    const endDate = leaseEndFromUnits(await callTool('get_all_units'));
    value = endDate
      ? { available: true, demo: false, endDate }
      : { available: false, demo: false, reason: 'No lease end date on the Bilt account' };
  } catch (err) {
    console.error('bilt:', err.message);
    // Short cache on failure so a broken token doesn't hammer Bilt.
    value = { available: false, demo: false, reason: 'Lease data unavailable' };
    cached = { at: Date.now() - CACHE_MS + 60_000, value };
    return value;
  }
  cached = { at: Date.now(), value };
  return value;
}
