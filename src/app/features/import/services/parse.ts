/** Convierte las filas del Excel (la primera es el encabezado) en datos validos o en problemas por fila. */
export interface Parsed<T> { rows: T[]; problems: string[]; }
export interface UnitRow { unitNumber: number; floor: number; coveredArea: number; totalArea: number; participationPercentage: number; distributionPercentage: number; }
export interface ResidentRow { fullName: string; email: string; phone: string; documentType: string; documentNumber: string; role: 'OWNER' | 'TENANT'; unitNumber: number; }
export interface ExpenseRow { expenseDate: string; category: string; description: string; supplier: string | null; amount: number; }

const CATEGORY: Record<string, string> = {
  sueldos: 'SALARIES', mantenimiento: 'MAINTENANCE', servicios: 'UTILITIES', limpieza: 'CLEANING', seguridad: 'SECURITY',
  seguros: 'INSURANCE', reparaciones: 'REPAIRS', administrativo: 'ADMINISTRATIVE', otros: 'OTHER'
};

const text = (v: unknown) => v === null || v === undefined ? '' : String(v).trim();
const num = (v: unknown) => typeof v === 'number' ? v : Number(text(v).replace(',', '.') || NaN);
const plain = (v: unknown) => text(v).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function toDate(v: unknown): string | null {
  if (v instanceof Date && !isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const m = text(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/) ;
  const iso = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : text(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !isNaN(Date.parse(iso)) && new Date(iso).toISOString().startsWith(iso) ? iso : null;
}

function parse<T>(sheet: string, table: unknown[][], row: (c: unknown[]) => T | string): Parsed<T> {
  const out: Parsed<T> = { rows: [], problems: [] };
  table.slice(1).forEach((cells, i) => {
    if (cells.every(c => text(c) === '')) return;
    const r = row(cells);
    if (typeof r === 'string') out.problems.push(`${sheet}, fila ${i + 2}: ${r}`); else out.rows.push(r);
  });
  return out;
}

export const parseUnits = (t: unknown[][]) => parse<UnitRow>('Departamentos', t, c => {
  const [n, floor, covered, total, part, dist] = [0, 1, 2, 3, 4, 5].map(i => num(c[i]));
  if (!Number.isInteger(n) || n <= 0) return 'número de departamento inválido';
  if (!Number.isInteger(floor)) return 'piso inválido';
  if (!(covered > 0) || !(total >= covered)) return 'áreas inválidas (el área total no puede ser menor que la techada)';
  if (!(part >= 0 && part <= 100) || !(dist >= 0 && dist <= 100)) return 'porcentajes entre 0 y 100';
  return { unitNumber: n, floor, coveredArea: covered, totalArea: total, participationPercentage: part, distributionPercentage: dist };
});

export const parseResidents = (t: unknown[][]) => parse<ResidentRow>('Residentes', t, c => {
  const fullName = text(c[0]), email = text(c[1]), phone = text(c[2]), documentNumber = text(c[4]);
  const documentType = text(c[3]).toUpperCase() || 'DNI', rol = plain(c[5]), unitNumber = num(c[6]);
  if (!/^[a-zA-ZáéíóúÁÉÍÓÚñÑ ]{3,}$/.test(fullName)) return 'nombre inválido (solo letras y espacios)';
  if (!/^[^@\s]+@[^@\s]+\.[a-zA-Z]{2,}$/.test(email)) return 'correo inválido';
  if (!/^9\d{8}$/.test(phone)) return 'celular de 9 dígitos que empiece con 9';
  if (!['DNI', 'CE', 'PASAPORTE'].includes(documentType) || !documentNumber) return 'documento inválido';
  if (documentType === 'DNI' && !/^\d{8}$/.test(documentNumber)) return 'el DNI debe tener 8 dígitos';
  if (rol !== 'propietario' && rol !== 'inquilino') return 'rol: Propietario o Inquilino';
  if (!Number.isInteger(unitNumber)) return 'departamento inválido';
  return { fullName, email, phone, documentType, documentNumber, role: rol === 'propietario' ? 'OWNER' : 'TENANT', unitNumber };
});

export const parseExpenses = (t: unknown[][]) => parse<ExpenseRow>('Gastos', t, c => {
  const expenseDate = toDate(c[0]), category = CATEGORY[plain(c[1])], description = text(c[2]), amount = num(c[4]);
  if (!expenseDate) return 'fecha inválida (usa dd/mm/aaaa)';
  if (!category) return `categoría desconocida «${text(c[1])}»`;
  if (!description || description.length > 250) return 'descripción obligatoria (máx. 250)';
  if (!(amount > 0)) return 'el monto debe ser mayor que 0';
  return { expenseDate, category, description, supplier: text(c[3]) || null, amount: Math.round(amount * 100) / 100 };
});
