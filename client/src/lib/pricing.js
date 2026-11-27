// A line with its own margin_pct is marked up at that margin; every other line
// uses the estimate-wide margin. Mirrors sellPrice in server/lib/calculate.js.
export function lineSell(line, totals) {
  const pct = line.margin_pct ?? totals.margin_pct;
  return (line.cost || 0) / (1 - pct / 100);
}

// Actual gross margin on the whole job. Differs from totals.margin_pct when any
// line carries its own margin.
export function blendedMarginPct(totals) {
  if (!totals.sell_price) return totals.margin_pct;
  return Math.round((totals.profit / totals.sell_price) * 1000) / 10;
}
