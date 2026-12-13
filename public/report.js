// Renders /r/:id. All text goes through textContent (model output is untrusted).
const $ = (id) => document.getElementById(id);
const money = (n) => `$${n.toLocaleString()}`;
const id = location.pathname.split('/').pop();
const STATUS = { pending: 'Not reviewed', accepted: 'Accepted', issue: 'Still an issue' };

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function card(i) {
  const li = el('li', `card ${i.status}`);
  li.append(el('strong', '', i.label), el('p', '', i.description));
  const meta = el('p', 'meta');
  meta.append(
    el('span', '', `Deduction ${money(i.deduction)}`),
    el('span', '', `Fix ${money(i.fix)}`),
    el('span', 'status', STATUS[i.status] ?? i.status),
  );
  li.append(meta);
  const actions = el('div', 'actions');
  for (const [status, text] of [['accepted', 'Accept'], ['issue', 'Still an issue']]) {
    const b = el('button', `act ${status}`, text);
    b.setAttribute('aria-pressed', String(i.status === status));
    b.addEventListener('click', () => review(i.id, status, b));
    actions.append(b);
  }
  li.append(actions);
  return li;
}

async function review(itemId, status, btn) {
  btn.disabled = true;
  try {
    const res = await fetch(`/api/reports/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error();
    draw(await res.json());
  } catch {
    btn.disabled = false;
    $('state').textContent = 'Could not save that response. Try again.';
  }
}

async function load() {
  const res = await fetch(`/api/reports/${encodeURIComponent(id)}`);
  if (!res.ok) {
    $('state').textContent = res.status === 404 ? 'Report not found. It may have expired.' : 'Could not load report.';
    return;
  }
  draw(await res.json());
}

function draw({ items, totals }) {
  $('copy').hidden = false;
  if (!items.length) {
    $('state').textContent = 'No issues found yet.';
    return;
  }
  $('state').textContent = totals.open
    ? `${totals.open} of ${totals.count} item${totals.count > 1 ? 's' : ''} still open`
    : 'All items accepted. Nothing left to deduct.';
  $('t-deduction').textContent = money(totals.deduction);
  $('t-fix').textContent = money(totals.fix);
  $('t-savings').textContent = money(totals.savings);
  $('summary').hidden = false;
  $('items').replaceChildren(...items.map(card));
}

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $('copy').textContent = 'Copied!';
  } catch {
    $('copy').textContent = location.href; // clipboard unavailable (non-HTTPS): show it instead
  }
});

load();
