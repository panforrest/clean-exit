# Clean Exit
Tagline: Fix it before it comes out of your deposit.
Event: eeg/hack @ Bilt. Devpost due Sun 8:00am. Tracks: Bilt, Netlify, Forward Deployed (+ UI/UX if time).

## Users
- Tenant: photographs the unit, sees likely deductions vs cost to fix, buys the fix kit.
- Landlord/agent (Jin): opens a review link with no login and marks each item accepted or still an issue.

## Must ship (in this order)
1. Mobile web page: photo upload (<input capture>), resize to ~1600px client-side.
2. POST /api/analyze: vision model sorts each photo into fixed issue types
   (nail_hole, scuff, paint, dead_bulb, stain, cleaning, breakage, other). JSON only. The model never prices anything.
3. src/data/charges.json: deduction vs fix cost per type. Placeholder numbers until Jin's real ones arrive.
4. Report page /r/:id: flagged items, totals, shareable link.
5. Landlord review view on the same link: per-item accepted / still an issue.
6. Lease end countdown via Bilt MCP (read-only). Public demo mode hides real lease data.
7. Netlify Server WebSocket: second screen builds the report live as photos arrive.
8. Checkout repair kit: LAST, only if the catalog has suitable items.

## Out of scope
Whop, String, native app, PDF export, multi-room. Demo one room.

## Architecture
Static frontend + Netlify Server (Node, ws) with in-memory state. Vision via Anthropic API, key in env var.

## Constraints
- Bilt sign-in only redirects to localhost:45454. Sign in locally and keep the refresh token in a server env var.
- Access tokens last 15 min, refresh tokens up to 5 days. MCP limit is 60 calls/min.
- Checkout is staging, one merchant, guest-only. The client secret goes in a server env var only, never in the repo, frontend or video.
- Netlify Server scales to zero after 5 idle minutes. Add a keep-alive for demos.
- Test on the iPhone 8 (Safari 16) within the first hour.

## Gap report (for the Bilt bonus)
No deposit amount or status in the MCP. No way to attach documents to a lease. No way to message the property manager. Guest-only Checkout means no points or Bilt Cash on the cart. Confirm each against the real tool list.

## Done means
Photo in, flagged items and totals out, landlord can respond on the shared link, deployed on Netlify.
