import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../../../shared/services/api';
import { Auth } from '../../../auth/services/auth';
import { Ctx } from '../../../../core/services/context';
import { Confirm } from '../../../../shared/services/confirm';
import { Toast } from '../../../../shared/services/toast';
import { Fee } from '../../model/finance.model';
import { Empty, Modal } from '../../../../shared/components/ui/ui';
import { PaymentForm } from '../../components/payment-form/payment-form';
import { FeeReceipt } from '../../components/fee-receipt/fee-receipt';
import { DmyPipe, FEE_STATUS, FEE_TYPES, MoneyPipe, PeriodPipe, addDays, currentPeriod, keys, periodOptions } from '../../../../shared/pipes/format';

import { ContextMenu, MenuItem } from '../../../../shared/services/context-menu';

@Component({
  selector: 'app-fees',
  imports: [FormsModule, Modal, Empty, PaymentForm, FeeReceipt, MoneyPipe, DmyPipe, PeriodPipe],
  template: `
    <div class="page-head no-print">
      <div><h1>{{ auth.isAdmin() ? 'Cobros' : 'Mis cobros' }}</h1><p>{{ auth.isAdmin() ? 'Genera los cobros mensuales y controla su cobranza.' : 'Consulta tus cobros y registra tus pagos.' }}</p></div>
      @if (auth.isAdmin()) { <div class="actions"><button class="btn primary" (click)="openGen()"><span class="material-icons">add</span> Generar cobros</button></div> }
    </div>
    <div class="grid c3 no-print" style="margin-bottom:16px">
      <div class="card stat"><div><div class="label">Saldo pendiente (filtro actual)</div><div class="value mono">{{ totalBalance() | money }}</div></div></div>
      <div class="card stat"><div><div class="label">Vencido</div><div class="value mono" style="color:var(--danger)">{{ totalOverdue() | money }}</div></div></div>
      <div class="card stat"><div><div class="label">Cobros listados</div><div class="value">{{ filtered().length }}</div></div></div>
    </div>
    <div class="card no-print">
      <div class="toolbar">
        <div class="search"><span class="material-icons">search</span><input class="input" placeholder="Buscar por departamento o concepto" [ngModel]="q()" (ngModelChange)="q.set($event)" /></div>
        <select class="input" [ngModel]="period()" (ngModelChange)="period.set($event)"><option value="">Todos los periodos</option>@for (p of periods; track p) { <option [value]="p">{{ p | period }}</option> }</select>
        <select class="input" [ngModel]="status()" (ngModelChange)="status.set($event)">
          <option value="">Todos los estados</option><option value="PENDING">Pendientes</option><option value="PARTIAL">Parciales</option><option value="PAID">Pagados</option><option value="OVERDUE">Vencidos</option><option value="CANCELLED">Anulados</option></select>
        @if (auth.isAdmin()) { <select class="input" [ngModel]="unit()" (ngModelChange)="unit.set($event)"><option [ngValue]="0">Todos los deptos.</option>@for (u of ctx.units(); track u.idUnit) { <option [ngValue]="u.idUnit">Depto. {{ u.unitNumber }}</option> }</select> }
      </div>
      @if (loading()) { <div class="spinner"></div> }
      @else if (!filtered().length) { <app-empty icon="receipt_long" [text]="all().length ? 'Ningún cobro coincide con los filtros.' : 'Aún no hay cobros registrados.'" /> }
      @else {
        <div class="table-wrap"><table class="table compact">
          <thead><tr><th>Depto.</th><th>Concepto</th><th>Periodo</th><th>Vence</th><th class="right">Monto</th><th class="right">Pagado</th><th class="right">Saldo</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            @for (f of filtered(); track f.id) {
              <tr (contextmenu)="cm.show($event, menu(f))">
                <td><strong>{{ ctx.unitLabel(f.unitId) }}</strong></td>
                <td class="wrap">{{ f.description }} <span class="badge">{{ types[f.type] ?? f.type }}</span></td>
                <td>{{ f.period | period }}</td><td>{{ f.dueDate | dmy }}</td>
                <td class="right mono">{{ f.amount | money }}</td><td class="right mono">{{ f.paidAmount | money }}</td><td class="right mono"><strong>{{ f.balance | money }}</strong></td>
                <td>@if (f.overdue) { <span class="badge red">Vencido</span> } @else { <span class="badge" [class]="'badge ' + st[f.status]?.c">{{ st[f.status]?.t ?? f.status }}</span> }</td>
                <td class="right">
                  @if (menu(f).length) { <button class="btn sm ghost" type="button" (click)="cm.show($event, menu(f))" aria-label="Opciones del cobro" title="Opciones"><span class="material-icons">more_vert</span></button> }
                </td>
              </tr>
            }
          </tbody></table></div>
      }
    </div>

    @if (genOpen()) {
      <app-modal title="Generar cobros del periodo" (closed)="genOpen.set(false)">
        @if (result(); as r) {
          <div class="alert info"><span class="material-icons">check_circle</span><div><strong>{{ r.created }}</strong> cobro(s) creado(s) por {{ r.totalBilled | money }}.
            @if (r.skipped) { <br>{{ r.skipped }} departamento(s) ya tenían este cobro y se omitieron (no se duplican). }</div></div>
        } @else {
          <form id="genform" (ngSubmit)="generate()" novalidate>
            <div class="form-grid">
              <div class="field"><label>Periodo</label><select class="input" name="p" [(ngModel)]="g.period">@for (p of periods; track p) { <option [value]="p">{{ p | period }}</option> }</select></div>
              <div class="field"><label>Tipo</label><select class="input" name="t" [(ngModel)]="g.type"><option value="MAINTENANCE">Mantenimiento</option><option value="EXTRAORDINARY">Extraordinaria</option><option value="OTHER">Otro</option></select></div>
              <div class="field full"><label>Forma de cálculo</label>
                <select class="input" name="m" [(ngModel)]="g.mode"><option value="FIXED">Monto fijo por departamento</option><option value="PARTICIPATION">Total del edificio repartido por % de participación</option></select></div>
              <div class="field"><label>{{ g.mode === 'FIXED' ? 'Monto por departamento (S/)' : 'Monto total a repartir (S/)' }}</label>
                <input class="input" name="a" type="number" step="0.01" min="0.01" [(ngModel)]="g.amount" />
                @if (tried() && !(g.amount && g.amount > 0)) { <span class="err">Ingresa un monto mayor a 0.</span> }</div>
              <div class="field"><label>Fecha de vencimiento</label><input class="input" name="d" type="date" [(ngModel)]="g.dueDate" />
                @if (tried() && !g.dueDate) { <span class="err">Indica la fecha de vencimiento.</span> }</div>
              <div class="field full"><label>Descripción <span class="muted">(opcional)</span></label><input class="input" name="ds" [(ngModel)]="g.description" maxlength="200" placeholder="Ej.: Cobro de mantenimiento noviembre" /></div>
            </div>
            <p class="hint">No se crean cobros duplicados: si un departamento ya tiene este tipo de cobro para el periodo, se omite.</p>
          </form>
        }
        <ng-container footer>
          @if (result()) { <button class="btn primary" (click)="genOpen.set(false)">Listo</button> }
          @else { <button class="btn" (click)="genOpen.set(false)">Cancelar</button><button class="btn primary" type="submit" form="genform" [disabled]="saving()">{{ saving() ? 'Generando…' : 'Generar cobros' }}</button> }
        </ng-container>
      </app-modal>
    }
    @if (receipt(); as f) { <app-fee-receipt [fee]="f" [fees]="all()" (closed)="receipt.set(null)" /> }
    @if (payFee(); as f) { <app-payment-form [fee]="f" (closed)="payFee.set(null)" (saved)="payFee.set(null); load()" /> }`
})
export class Fees {
  auth = inject(Auth);
  ctx = inject(Ctx);
  private api = inject(Api);
  private toast = inject(Toast);
  private confirm = inject(Confirm);
  types = FEE_TYPES; st = FEE_STATUS; keys = keys; periods = periodOptions();

  all = signal<Fee[]>([]);
  loading = signal(true);
  q = signal(''); period = signal(''); status = signal(''); unit = signal(0);
  genOpen = signal(false); saving = signal(false); tried = signal(false);
  result = signal<{ created: number; skipped: number; totalBilled: number } | null>(null);
  payFee = signal<Fee | null>(null);
  receipt = signal<Fee | null>(null);
  g = { period: currentPeriod(), type: 'MAINTENANCE', mode: 'FIXED', amount: null as number | null, dueDate: addDays(15), description: '' };

  filtered = computed(() => {
    const q = this.q().toLowerCase().trim();
    return this.all().filter(f =>
      (!this.period() || f.period === this.period()) &&
      (!this.unit() || f.unitId === this.unit()) &&
      (this.status() || f.status !== 'CANCELLED') &&   // los anulados (p. ej. reservas canceladas) solo se ven filtrando por «Anulado»
      (!this.status() || (this.status() === 'OVERDUE' ? f.overdue : f.status === this.status())) &&
      (!q || (this.ctx.unitLabel(f.unitId) + ' ' + f.description).toLowerCase().includes(q)));
  });
  open = computed(() => this.filtered().filter(f => f.status === 'PENDING' || f.status === 'PARTIAL'));
  totalBalance = computed(() => this.open().reduce((s, f) => s + f.balance, 0));
  totalOverdue = computed(() => this.open().filter(f => f.overdue).reduce((s, f) => s + f.balance, 0));

  constructor() { effect(() => { const b = this.ctx.buildingId(); if (b) untracked(() => this.load()); }); }

  load() {
    this.loading.set(true);
    this.api.get<Fee[]>('/payments/fees', { buildingId: this.ctx.buildingId() }).subscribe({ next: f => { this.all.set(f); this.loading.set(false); }, error: () => this.loading.set(false) });
  }
  openGen() { this.result.set(null); this.tried.set(false); this.genOpen.set(true); }
  generate() {
    this.tried.set(true);
    if (!(this.g.amount && this.g.amount > 0) || !this.g.dueDate) return;
    this.saving.set(true);
    this.api.post<{ created: number; skipped: number; totalBilled: number }>('/payments/fees/generate', { ...this.g, buildingId: this.ctx.buildingId(), description: this.g.description.trim() || null })
      .subscribe({ next: r => { this.saving.set(false); this.result.set(r); this.load(); }, error: () => this.saving.set(false) });
  }
  async cancel(f: Fee) {
    if (!(await this.confirm.ask('Anular cobro', `Se anulará el cobro "${f.description}" de ${this.ctx.unitLabel(f.unitId)}.`, 'Anular', true))) return;
    this.api.put(`/payments/fees/${f.id}/cancel`).subscribe(() => { this.toast.success('Cobro anulada'); this.load(); });
  }

  cm = inject(ContextMenu);
  menu(f: Fee): MenuItem[] {
    const open = f.status === 'PENDING' || f.status === 'PARTIAL';
    return [
      ...(f.status !== 'CANCELLED' ? [{ label: 'Ver recibo', icon: 'description', run: () => this.receipt.set(f) }] : []),
      ...(open ? [{ label: this.auth.isAdmin() ? 'Registrar pago de propietario' : 'Registrar pago', icon: 'payments', run: () => this.payFee.set(f) }] : []),
      ...(this.auth.isAdmin() && f.status === 'PENDING' ? [{ label: 'Anular cobro', icon: 'block', danger: true, run: () => this.cancel(f) }] : [])
    ];
  }
}
