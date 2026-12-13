// Upload -> resize -> /api/analyze (items land in a report) -> live results + share link.
// Keep ES2021-safe for Safari 16.
const MAX = 1600;
const $ = (id) => document.getElementById(id);
const money = (n) => `$${n.toLocaleString()}`;

async function resize(file) {
  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    bmp = await createImageBitmap(file); // older Safari: options unsupported
  }
  const scale = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

async function api(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `request failed (${res.status})`);
  return data;
}

let reportPromise = null;
const items = [];

function ensureReport() {
  // Shared promise so several photos picked at once create only one report.
  reportPromise ??= api('/api/reports').then((r) => {
    const url = `${location.origin}/r/${r.id}`;
    const a = $('link');
    a.href = url;
    a.textContent = url;
    $('share').hidden = false;
    return r.id;
  });
  return reportPromise;
}

function render() {
  const list = $('items');
  list.replaceChildren();
  for (const i of items) {
    const li = document.createElement('li');
    li.textContent = `${i.label}: ${i.description} (deduction ${money(i.deduction)}, fix ${money(i.fix)})` + (i.suggestion ? ` Suggested fix: ${i.suggestion}` : '');
    list.appendChild(li);
  }
  const deduction = items.reduce((s, i) => s + i.deduction, 0);
  const fix = items.reduce((s, i) => s + i.fix, 0);
  $('totals').textContent = items.length
    ? `Likely deductions ${money(deduction)} vs ${money(fix)} to fix first. Save ${money(deduction - fix)}.`
    : '';
}

async function handle(file) {
  const wrap = document.createElement('div');
  wrap.className = 'thumb';
  const img = new Image();
  const badge = document.createElement('span');
  badge.textContent = 'Analyzing…';
  wrap.append(img, badge);
  $('thumbs').appendChild(wrap);
  try {
    const dataUrl = await resize(file);
    img.src = dataUrl;
    const id = await ensureReport();
    const { items: found } = await api('/api/analyze', { image: dataUrl, reportId: id });
    items.push(...found);
    badge.textContent = found.length ? `${found.length} issue${found.length > 1 ? 's' : ''}` : 'Looks clean';
    render();
  } catch (err) {
    badge.textContent = err.message;
    wrap.classList.add('error');
  }
}

$('photo').addEventListener('change', async (e) => {
  const files = [...e.target.files];
  e.target.value = ''; // allow re-picking the same photo
  await Promise.all(files.map(handle));
});

// Lease countdown (tenant view only; the shared /r/:id link never shows lease data).
function daysUntil(dateOnly) {
  const [y, m, d] = dateOnly.split('-').map(Number);
  const end = new Date(y, m - 1, d); // local midnight on the end date
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((end - today) / 86400000);
}

async function showLease() {
  try {
    const lease = await (await fetch('/api/lease')).json();
    if (!lease.available) return;
    let endDate = lease.endDate;
    if (lease.demo) {
      const d = new Date();
      d.setDate(d.getDate() + lease.daysLeft);
      endDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    const days = daysUntil(endDate);
    const when = new Date(`${endDate}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    $('lease-days').textContent = days > 1 ? `${days} days` : days === 1 ? '1 day' : days === 0 ? 'Today' : 'Ended';
    $('lease-label').textContent = `${days >= 0 ? 'until your lease ends' : 'Lease ended'} on ${when}${lease.demo ? ' · demo data' : ''}`;
    $('lease').hidden = false;
  } catch {
    // Countdown is optional; never block uploads on it.
  }
}
showLease();

// Keep-alive for demos: Netlify Server stops after 5 idle minutes and drops in-memory reports.
// While this page is open, ping every 4 minutes.
setInterval(() => fetch('/api/health').catch(() => {}), 4 * 60 * 1000);

// One tap to share: the iOS share sheet (AirDrop, Messages, Copy) where available, else copy.
$('share-btn').addEventListener('click', async () => {
  const url = $('link').href;
  const btn = $('share-btn');
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Clean Exit move-out report', url });
    } else {
      await navigator.clipboard.writeText(url);
      btn.textContent = 'Link copied';
      setTimeout(() => (btn.textContent = 'Share the link'), 2000);
    }
  } catch (err) {
    if (err?.name !== 'AbortError') btn.textContent = 'Could not share: copy the link below';
  }
});
