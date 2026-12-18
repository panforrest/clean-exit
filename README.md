# Clean Exit

**Fix it before it comes out of your deposit.**

Tenants photograph move-out damage, a vision model classifies it, and the tenant sees the likely deposit deduction next to the cost to fix it first. A no-login link lets the landlord mark each item **accepted** or **still an issue**, and both screens update live.

Built solo for **eeg/hack @ Bilt** (Dec 11-13, 2026).

- **Live demo:** https://clean-exit-744.netlify.app
- **Demo video (2:56):** https://drive.google.com/file/d/1IjtoEu06--ur-S-LWXK9nznqPsYDD0gj/view?usp=sharing
- **Tracks:** Bilt, Peri (Forward Deployed Challenge), Netlify
- **Selected as a finalist** for the Forward Deployed Challenge (Peri) track, and presented this solo project to the judges.

  ![eeg/hack finalist judging schedule: Clean Exit, Peri track, slot 8; other teams blurred](docs/finalist-selection.png)
  <br><sub>Finalist judging schedule. Other teams' names are blurred and the sheet's address is hidden.</sub>


> Reports are held in server memory, so they disappear when the site restarts or is redeployed. If you open an old report link and it says "not found", upload a fresh photo on the home page.

## Try it in 60 seconds

1. Open the live demo on a phone (or any browser) and tap **Take or choose photos**.
2. Pick a photo of damage (a scuff, nail holes, a stain, a crack). Analysis takes a few seconds.
3. Copy the **share link** and open it on a second device or browser tab. This is the landlord view.
4. Tap **Accept** or **Still an issue** on one screen. The other screen changes immediately.

## How it works

- **Tenant page** (`public/`): resizes the photo in the browser, sends it to `/api/analyze`, and creates a report at `/api/reports`.
- **Vision analysis** (`server/analyze.js`): the model returns only the issue type, a short description and a confidence. It never sets a price.
- **Prices** (`src/data/charges.json`): deductions and fix costs come from this table on the server. **The numbers are placeholders, not market data.**
- **Landlord review** (`/r/:id`): no login. Each item shows the tenant's photo as evidence (with the upload time), a suggested fix, and Accept / Still an issue. Totals update. Landlords see the photos tenants upload, and the tenant page says so.
- **Live updates** (`server/live.js`): a WebSocket pushes report changes to every open copy of the link.
- **Hosting:** Netlify Server (Node 24, Express + `ws`), static pages served from the CDN, `/r/*` rewritten to the report page.

## Bilt integration and gap report

The tenant page shows a **lease countdown** read from the Bilt MCP (`get_all_units`, lease end date).

- The public site runs in **demo mode** by default: the countdown is a synthetic date and is labelled "demo data". Bilt is not called, so no real lease data is exposed.
- With `DEMO_MODE=false` plus Bilt credentials (`npm run bilt:login`), the countdown uses the real lease end date.

**Gap we hit:** the Bilt MCP returns lease dates, but **no security deposit amount and no deposit status**. A deposit tool like this one needs both, so the report cannot show "your $X deposit, currently held / returned" from Bilt data today.

## Forward Deployed Challenge: real-world input

Clean Exit was shaped by two people who deal with move-out deposits for a living.

| | Business | Contact | Role | Evidence |
|---|---|---|---|---|
| 1 | Serene Powers Real Estate LLC (The Powers Team), Long Island City, NY | Jitender "Jin" Thakur ([agent profile](https://www.serenepowers.com/agents/jitender-thakur/)) | NYS licensed real estate salesperson | [WhatsApp conversation](https://drive.google.com/file/d/187PlRZJKeQRE1wET4ugJ9ENKsORp0aBn/view?usp=sharing), Dec 13, 2026. He agreed to be quoted ("YES quote"). |
| 2 | Independent NYC landlord (several apartments), no company | Brian Xu | Independent owner / landlord | [WeChat conversation](https://drive.google.com/file/d/1Zv4moqoFCyBJmWMuOy34wXndGhcTw3Fi/view?usp=sharing), Dec 12-13, 2026, including a phone call. He gave verbal permission to be quoted. |

**What Jin (agent side) told us**
- Move-out painting, cleaning and other breakage are deducted from the security deposit, and the bills go to the tenant.
- If a tenant disputes a deduction, they have to go to court.
- Under tenant law an apartment can only be re-rented once the fixes are done, which is why landlords want damage handled before the next tenant arrives.

**What Brian (landlord side) told us**
- Deposit disputes are triggered by major damage only, roughly once a year for him.
- Resolving a dispute costs him about **$2,000** on average (he has hired a lawyer for them).
- A dated photo report from the tenant before move-out **would change** whether he deducts from the deposit.

**How this changed the build**
- The shareable landlord link, with accept / still-an-issue per item, comes from Brian's answer: a dated photo record before move-out changes his decision.
- Showing the deduction next to the cost to fix comes from Jin's description of how deductions and bills reach the tenant.
- Frequency varies by landlord (Brian sees about one dispute a year; Jin points to court as the route when one happens), so the pitch is "avoid the expensive case", not "disputes are constant".

## Limits

- Deduction and fix prices are placeholders in `charges.json`.
- Photo analysis uses a vision model and can miss damage or over-report. The prompt was tightened to reduce false positives, but results should be reviewed by a person.
- State is in memory only; there are no accounts and no database.
- The repair-kit checkout idea is not built.

## Run locally

```bash
npm install
cp .env.example .env   # add ANTHROPIC_API_KEY; leave DEMO_MODE=true for the demo countdown
npm run dev
```

Requires Node 24. `.env` is gitignored; never commit real keys.
