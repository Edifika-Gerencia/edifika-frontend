/** Peso de cada categoria en los meses indicados (aaaa-mm). La IA solo predice el total: con esto se reparte. */
export function categoryShares(expenses: { category: string; amount: number; expenseDate: string }[], months: string[]) {
  const sums = new Map<string, number>();
  // misma regla que el servicio de IA: sin reparaciones ni obras (mantenimiento > 3 veces la mediana)
  const maint = expenses.filter(e => e.category === 'MAINTENANCE').map(e => e.amount).sort((a, b) => a - b);
  const usual = (maint[(maint.length - 1) >> 1] + maint[maint.length >> 1]) / 2;
  const extra = (e: { category: string; amount: number }) => e.category === 'REPAIRS' || (e.category === 'MAINTENANCE' && e.amount > 3 * usual);
  for (const e of expenses) if (!extra(e) && months.includes(e.expenseDate.slice(0, 7))) sums.set(e.category, (sums.get(e.category) ?? 0) + e.amount);
  const total = [...sums.values()].reduce((a, b) => a + b, 0);
  // shortcut: reparto proporcional; un pago anual (seguro) se diluye entre todos los meses. Modelar por categoria cuando haya mas historial.
  return [...sums].map(([category, v]) => ({ category, share: v / total })).sort((a, b) => b.share - a.share);
}
