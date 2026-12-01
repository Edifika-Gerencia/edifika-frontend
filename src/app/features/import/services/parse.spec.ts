import { parseExpenses, parseResidents, parseUnits, toDate } from './parse';

describe('lectura del Excel', () => {
  it('acepta filas validas y explica las invalidas', () => {
    const g = parseExpenses([['h'], ['15/03/2026', 'Limpieza', 'Pasillos', '', '120,50'], ['31/02/2026', 'Limpieza', 'x', '', 10], ['2026-01-01', 'Fiesta', 'x', '', 10], ['', '', '', '', '']]);
    expect(g.rows).toEqual([{ expenseDate: '2026-03-15', category: 'CLEANING', description: 'Pasillos', supplier: null, amount: 120.5 }]);
    expect(g.problems.length).toBe(2);
    expect(parseUnits([['h'], [101, 1, 70, 60, 25, 25]]).problems.length).toBe(1);
    expect(parseResidents([['h'], ['Ana Diaz', 'ana@x.com', 987654321, 'DNI', 12345678, 'Inquilino', 101]]).rows[0].role).toBe('TENANT');
    expect(toDate(new Date(Date.UTC(2026, 0, 5)))).toBe('2026-01-05');
  });
});
