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
  return li;
}

async function load() {
  const res = await fetch(`/api/reports/${encodeURIComponent(id)}`);
  if (!res.ok) {
    $('state').textContent = res.status === 404 ? 'Report not found. It may have expired.' : 'Could not load report.';
    return;
  }
  const { items, totals } = await res.json();
  $('copy').hidden = false;
  if (!items.length) {
    $('state').textContent = 'No issues found yet.';
    return;
  }
  $('state').textContent = `${totals.count} flagged item${totals.count > 1 ? 's' : ''}`;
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
