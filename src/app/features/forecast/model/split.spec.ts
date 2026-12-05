import { categoryShares } from './split';

describe('reparto de la proyeccion', () => {
  it('pesa cada categoria solo con los meses pedidos', () => {
    const e = (category: string, amount: number, expenseDate: string) => ({ category, amount, expenseDate });
    const r = categoryShares([e('A', 25, '2026-01-05'), e('B', 75, '2026-01-09'), e('A', 999, '2025-01-01')], ['2026-01']);
    expect(r).toEqual([{ category: 'B', share: 0.75 }, { category: 'A', share: 0.25 }]);
    expect(categoryShares([], ['2026-01'])).toEqual([]);
    const x = categoryShares([e('MAINTENANCE', 10, '2026-01-01'), e('MAINTENANCE', 10, '2026-01-02'), e('MAINTENANCE', 100, '2026-01-03'), e('REPAIRS', 50, '2026-01-04')], ['2026-01']);
    expect(x).toEqual([{ category: 'MAINTENANCE', share: 1 }]);
  });
});
