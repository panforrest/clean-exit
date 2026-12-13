import express from 'express';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'node:url';
import { createReport, addItems, reports } from './store.js';
import { priceItem } from './charges.js';
import { analyzeImage, AnalyzeError } from './analyze.js';

const app = express();
const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));

app.use(express.json({ limit: '8mb' })); // resized ~1600px JPEGs, base64
app.use(express.static(PUBLIC));

app.get('/api/health', (_req, res) => res.json({ ok: true, reports: reports.size }));

// Body: { image: "data:image/jpeg;base64,...", reportId?: string }
// -> { items: [{ type, description, confidence, label, deduction, fix }] }
// With reportId the items are also appended to that report (and get id/status).
app.post('/api/analyze', async (req, res) => {
  try {
    const { image, reportId } = req.body ?? {};
    const report = reportId === undefined ? null : reports.get(reportId);
    if (reportId !== undefined && !report) return res.status(404).json({ error: 'report not found' });
    let items = await analyzeImage(image);
    if (report) items = addItems(report, items);
    res.json({ items });
  } catch (err) {
    if (!(err instanceof AnalyzeError)) console.error(err);
    res.status(err.status || 500).json({ error: err instanceof AnalyzeError ? err.message : 'internal error' });
  }
});

app.post('/api/reports', (_req, res) => res.status(201).json(createReport()));

app.get('/api/reports/:id', (req, res) => {
  const report = reports.get(req.params.id);
  if (!report) return res.status(404).json({ error: 'not found' });
  const items = report.items.map((i) => ({ ...i, ...priceItem(i.type) }));
  const deduction = items.reduce((n, i) => n + i.deduction, 0);
  const fix = items.reduce((n, i) => n + i.fix, 0);
  res.json({ ...report, items, totals: { count: items.length, deduction, fix, savings: deduction - fix } });
});

// TODO(item 5): PATCH /api/reports/:id/items/:itemId  { status: 'accepted' | 'issue' }

app.get('/r/:id', (_req, res) => res.sendFile(`${PUBLIC}/report.html`));

const server = createServer(app);

// TODO(item 7): live second screen. Clients subscribe per report id.
const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws) => ws.send(JSON.stringify({ type: 'hello' })));

const port = process.env.PORT || 8888;
server.listen(port, () => console.log(`clean-exit listening on :${port}`));
