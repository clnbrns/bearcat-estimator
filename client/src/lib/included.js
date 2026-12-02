// Customer-facing "what's included" list, derived from the estimate's line
// items with every dollar figure and internal adjustment line removed.
// Shared by the presentation screen and the proposal document.
const HIDDEN_KEYS = ['cleanup', 'other_costs', 'labor_min_day_adjustment'];

export function includedBullets(estimate) {
  return (estimate?.lines || [])
    .filter(l => !l.included && l.cost > 0)
    .filter(l => !HIDDEN_KEYS.some(k => l.key.includes(k)))
    .map(l => l.label.replace(/\([^)]*\)/g, '').trim())
    .filter(Boolean);
}
