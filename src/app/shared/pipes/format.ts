import { Pipe, PipeTransform } from '@angular/core';

const money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(v: number | string | null | undefined): string { return money.format(Number(v ?? 0)); }
}

@Pipe({ name: 'dmy' })
export class DmyPipe implements PipeTransform {
  transform(v: string | null | undefined): string {
    if (!v) return '—';
    const d = v.substring(0, 10).split('-');
    return d.length === 3 ? `${d[2]}/${d[1]}/${d[0]}` : v;
  }
}

@Pipe({ name: 'period' })
export class PeriodPipe implements PipeTransform {
  private m = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  transform(v: string | null | undefined): string {
    if (!v || v.length < 7) return v ?? '—';
    return `${this.m[+v.substring(5, 7) - 1]} ${v.substring(0, 4)}`;
  }
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Fecha local (no UTC) en formato AAAA-MM-DD */
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
export const currentPeriod = () => today().substring(0, 7);
export const addDays = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return iso(d); };

export function periodOptions(back = 12, forward = 2): string[] {
  const out: string[] = [];
  const base = new Date();
  for (let i = -forward; i <= back; i++) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

export const FEE_TYPES: Record<string, string> = { MAINTENANCE: 'Mantenimiento', WATER: 'Agua', EXTRAORDINARY: 'Extraordinaria', RESERVATION: 'Reserva', OTHER: 'Otro' };
export const METHODS: Record<string, string> = { CASH: 'Efectivo', TRANSFER: 'Transferencia', DEPOSIT: 'Depósito', CARD: 'Tarjeta', YAPE_PLIN: 'Yape / Plin' };
/** Etiquetas para mostrar (incluye pagos en línea). METHODS sigue siendo la lista de métodos que el admin puede registrar a mano. */
export const METHOD_LABELS: Record<string, string> = { ...METHODS, CULQI: 'Tarjeta (Culqi)' };
export const CATEGORIES: Record<string, string> = {
  SALARIES: 'Sueldos', MAINTENANCE: 'Mantenimiento', UTILITIES: 'Servicios', CLEANING: 'Limpieza', SECURITY: 'Seguridad',
  INSURANCE: 'Seguros', REPAIRS: 'Reparaciones', ADMINISTRATIVE: 'Administrativo', OTHER: 'Otros'
};
export const DOC_TYPES: Record<string, string> = {
  VOUCHER: 'Comprobante', INVOICE: 'Factura', MINUTES: 'Acta', REGULATION: 'Reglamento', CONTRACT: 'Contrato', OTHER: 'Otro'
};
export const FEE_STATUS: Record<string, { t: string; c: string }> = {
  PENDING: { t: 'Pendiente', c: 'amber' }, PARTIAL: { t: 'Parcial', c: 'blue' }, PAID: { t: 'Pagado', c: 'green' },
  CANCELLED: { t: 'Anulado', c: '' }, OVERDUE: { t: 'Vencido', c: 'red' }
};
export const keys = (o: Record<string, string>) => Object.keys(o);

/** Contrasena temporal que cumple la politica de IAM (8+, mayuscula y simbolo). */
export function temporaryPassword(): string {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  return 'Ed#' + Array.from(crypto.getRandomValues(new Uint32Array(8)), n => abc[n % abc.length]).join('');
}

/** Categorías del motivo de deuda (payment-service /debt-reasons). */
export const DEBT_REASONS: Record<string, string> = {
  FALTA_DE_LIQUIDEZ: 'Falta de liquidez', DESACUERDO_CON_EL_COBRO: 'Desacuerdo con el cobro', OLVIDO: 'Olvido',
  VIAJE_O_AUSENCIA: 'Viaje o ausencia', PROBLEMA_CON_EL_PAGO: 'Problema con el pago', OTRO: 'Otro', SIN_MOTIVO: 'Sin motivo',
};
