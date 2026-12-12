import express from 'express';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'node:url';
import { createReport, reports } from './store.js';
import { priceItem, ISSUE_TYPES } from './charges.js';

const app = express();
const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));

app.use(express.json({ limit: '8mb' })); // resized ~1600px JPEGs, base64
app.use(express.static(PUBLIC));

app.get('/api/health', (_req, res) => res.json({ ok: true, reports: reports.size }));

// TODO(item 2): vision call via Anthropic API; JSON only, constrained to ISSUE_TYPES.
app.post('/api/analyze', (_req, res) =>
  res.status(501).json({ error: 'not implemented', issueTypes: ISSUE_TYPES })
);

app.post('/api/reports', (_req, res) => res.status(201).json(createReport()));

app.get('/api/reports/:id', (req, res) => {
  const report = reports.get(req.params.id);
  if (!report) return res.status(404).json({ error: 'not found' });
  const items = report.items.map((i) => ({ ...i, ...priceItem(i.type) }));
  res.json({ ...report, items });
});

// TODO(item 5): PATCH /api/reports/:id/items/:itemId  { status: 'accepted' | 'issue' }

app.get('/r/:id', (_req, res) => res.sendFile(`${PUBLIC}/report.html`));

const server = createServer(app);

// TODO(item 7): live second screen. Clients subscribe per report id.
const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws) => ws.send(JSON.stringify({ type: 'hello' })));

const port = process.env.PORT || 8888;
server.listen(port, () => console.log(`clean-exit listening on :${port}`));
