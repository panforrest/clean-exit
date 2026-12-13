// In-memory report store. State is lost on restart / scale-to-zero (accepted for the demo).
import { randomBytes } from 'node:crypto';

export const reports = new Map();

export function createReport() {
  const id = randomBytes(9).toString('base64url'); // unguessable: the link is the only auth
  const report = { id, createdAt: Date.now(), items: [] };
  // Photos live beside the report, not in it, so JSON views and live updates stay small.
  Object.defineProperty(report, 'photos', { value: new Map(), enumerable: false });
  reports.set(id, report);
  return report;
}

// Items are appended server-side from validated model output, never taken from the client.
// photo (optional) is { mime, data: Buffer } from a validated data URL; every item found in it shares it.
export function addItems(report, items, photo) {
  let photoId;
  if (photo) {
    photoId = randomBytes(6).toString('hex');
    report.photos.set(photoId, photo);
  }
  const photoAt = Date.now();
  const added = items.map((i) => ({
    id: randomBytes(4).toString('hex'),
    status: 'pending',
    ...i,
    ...(photoId ? { photoId, photoAt } : {}),
  }));
  report.items.push(...added);
  return added;
}
