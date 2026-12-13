// Imported (not read from disk) so the Netlify bundler ships it with the server.
import charges from '../src/data/charges.json' with { type: 'json' };

export { charges };
export const ISSUE_TYPES = Object.keys(charges.types);

// Prices come from charges.json only; the vision model never prices anything.
export function priceItem(type) {
  const t = charges.types[type] ?? charges.types.other;
  return { label: t.label, deduction: t.deduction, fix: t.fix, suggestion: t.suggestion };
}
