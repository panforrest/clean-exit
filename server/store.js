// In-memory report store. State is lost on restart / scale-to-zero (accepted for the demo).
import { randomBytes } from 'node:crypto';

export const reports = new Map();

export function createReport() {
  const id = randomBytes(9).toString('base64url'); // unguessable: the link is the only auth
  const report = { id, createdAt: Date.now(), items: [] };
  reports.set(id, report);
  return report;
}

// Items are appended server-side from validated model output, never taken from the client.
export function addItems(report, items) {
  const added = items.map((i) => ({ id: randomBytes(4).toString('hex'), status: 'pending', ...i }));
  report.items.push(...added);
  return added;
}
