/** Peso de cada categoria en los meses indicados (aaaa-mm). La IA solo predice el total: con esto se reparte. */
export function categoryShares(expenses: { category: string; amount: number; expenseDate: string }[], months: string[]) {
  const sums = new Map<string, number>();
  for (const e of expenses) if (months.includes(e.expenseDate.slice(0, 7))) sums.set(e.category, (sums.get(e.category) ?? 0) + e.amount);
  const total = [...sums.values()].reduce((a, b) => a + b, 0);
  // shortcut: reparto proporcional; un pago anual (seguro) se diluye entre todos los meses. Modelar por categoria cuando haya mas historial.
  return [...sums].map(([category, v]) => ({ category, share: v / total })).sort((a, b) => b.share - a.share);
}
