import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createReport, addItems, reports } from './store.js';
import { priceItem } from './charges.js';
import { analyzeImage, AnalyzeError } from './analyze.js';
import { getLease } from './bilt.js';
import { attachLive, publishReport, analyzing } from './live.js';

const app = express();
const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));

app.use(express.json({ limit: '8mb' })); // resized ~1600px JPEGs, base64
app.use(express.static(PUBLIC));

// Only these image types are stored and served back; anything else is analysed but not kept.
const PHOTO_RE = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/;
const MAX_PHOTO_BYTES = 6 * 1024 * 1024;
function parsePhoto(image) {
  const m = typeof image === 'string' ? PHOTO_RE.exec(image) : null;
  if (!m) return null;
  const data = Buffer.from(m[2], 'base64');
  return data.length <= MAX_PHOTO_BYTES ? { mime: m[1], data } : null;
}

app.get('/api/health', (_req, res) => res.json({ ok: true, reports: reports.size }));

// Body: { image: "data:image/jpeg;base64,...", reportId?: string }
// -> { items: [{ type, description, confidence, label, deduction, fix }] }
// With reportId the items are also appended to that report (and get id/status).
app.post('/api/analyze', async (req, res) => {
  try {
    const { image, reportId } = req.body ?? {};
    const report = reportId === undefined ? null : reports.get(reportId);
    if (reportId !== undefined && !report) return res.status(404).json({ error: 'report not found' });
    if (!report) return res.json({ items: await analyzeImage(image) });
    analyzing(reportId, +1);
    try {
      const items = addItems(report, await analyzeImage(image), parsePhoto(image));
      res.json({ items });
    } finally {
      analyzing(reportId, -1);
      publishReport(reportId);
    }
  } catch (err) {
    if (!(err instanceof AnalyzeError)) console.error(err);
    res.status(err.status || 500).json({ error: err instanceof AnalyzeError ? err.message : 'internal error' });
  }
});

// Tenant view only. Returns just the end date (synthetic in demo mode), never other lease data.
app.get('/api/lease', async (_req, res) => res.json(await getLease()));

app.post('/api/reports', (_req, res) => res.status(201).json(createReport()));

const STATUSES = ['accepted', 'issue'];

// Accepted items are settled, so they drop out of every total; pending and "still an issue" count.
function reportView(report) {
  const items = report.items.map(({ photoId, ...i }) => ({
    ...i,
    ...priceItem(i.type),
    ...(photoId ? { photoUrl: `/api/reports/${report.id}/photos/${photoId}` } : {}),
  }));
  const open = items.filter((i) => i.status !== 'accepted');
  const deduction = open.reduce((n, i) => n + i.deduction, 0);
  const fix = open.reduce((n, i) => n + i.fix, 0);
  const totals = { count: items.length, open: open.length, deduction, fix, savings: deduction - fix };
  return { ...report, items, totals };
}

app.get('/api/reports/:id', (req, res) => {
  const report = reports.get(req.params.id);
  if (!report) return res.status(404).json({ error: 'not found' });
  res.json(reportView(report));
});

// Evidence photo for an item. Unguessable report id + photo id; type comes from the stored allowlist.
app.get('/api/reports/:id/photos/:photoId', (req, res) => {
  const photo = reports.get(req.params.id)?.photos.get(req.params.photoId);
  if (!photo) return res.status(404).json({ error: 'not found' });
  res.set({ 'Content-Type': photo.mime, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
  res.send(photo.data);
});

// Landlord review: no login, the unguessable link is the only access control.
app.patch('/api/reports/:id/items/:itemId', (req, res) => {
  const report = reports.get(req.params.id);
  const item = report?.items.find((i) => i.id === req.params.itemId);
  if (!item) return res.status(404).json({ error: 'not found' });
  const status = req.body?.status;
  if (!STATUSES.includes(status)) return res.status(400).json({ error: `status must be one of ${STATUSES.join(', ')}` });
  item.status = status;
  publishReport(report.id);
  res.json(reportView(report));
});

app.get('/r/:id', (_req, res) => res.sendFile(`${PUBLIC}/report.html`));

const server = createServer(app);

attachLive(server, reportView);

// No listen() here: Netlify Server takes a default-exported http.Server and routes requests and
// WebSocket upgrades to it. server/index.js calls listen() for local runs.
export default server;
