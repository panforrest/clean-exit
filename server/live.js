// Live report updates over WebSocket: /ws?report=<id>
// Each subscriber gets a snapshot on connect, then { type: 'report', report } after every change and
// { type: 'analyzing', pending } while photos are being analyzed.
// The server pings every 25s, which drops dead sockets and keeps traffic flowing during demos.
import { WebSocketServer } from 'ws';
import { reports } from './store.js';

const subscribers = new Map(); // reportId -> Set<ws>
const pending = new Map(); // reportId -> photos in flight
let view = (r) => r;

function send(ws, msg) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}

function broadcast(reportId, msg) {
  for (const ws of subscribers.get(reportId) ?? []) send(ws, msg);
}

export function publishReport(reportId) {
  const report = reports.get(reportId);
  if (report) broadcast(reportId, { type: 'report', report: view(report) });
}

export function analyzing(reportId, delta) {
  const n = Math.max(0, (pending.get(reportId) ?? 0) + delta);
  if (n) pending.set(reportId, n);
  else pending.delete(reportId);
  broadcast(reportId, { type: 'analyzing', pending: n });
}

export function attachLive(server, reportView) {
  view = reportView;
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const id = new URL(req.url, 'http://x').searchParams.get('report');
    const report = id && reports.get(id);
    if (!report) return ws.close(4404, 'report not found');

    if (!subscribers.has(id)) subscribers.set(id, new Set());
    subscribers.get(id).add(ws);
    ws.isAlive = true;
    ws.on('pong', () => (ws.isAlive = true));
    ws.on('close', () => {
      const set = subscribers.get(id);
      set?.delete(ws);
      if (set && !set.size) subscribers.delete(id);
    });

    send(ws, { type: 'report', report: view(report) });
    send(ws, { type: 'analyzing', pending: pending.get(id) ?? 0 });
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 25_000);
  heartbeat.unref(); // never keep the process alive on its own
  wss.on('close', () => clearInterval(heartbeat));
  return wss;
}
