import { readFileSync } from 'node:fs';

export const charges = JSON.parse(
  readFileSync(new URL('../src/data/charges.json', import.meta.url), 'utf8')
);
export const ISSUE_TYPES = Object.keys(charges.types);

// Prices come from charges.json only; the vision model never prices anything.
export function priceItem(type) {
  const t = charges.types[type] ?? charges.types.other;
  return { label: t.label, deduction: t.deduction, fix: t.fix };
}
