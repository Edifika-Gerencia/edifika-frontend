import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../../../../shared/services/api';
import { Ctx } from '../../../../core/services/context';
import { Toast } from '../../../../shared/services/toast';
import { messageOf } from '../../../../shared/interceptors/api.interceptor';
import { Confirm } from '../../../../shared/services/confirm';
import { DebtReason, DebtReasonSummary, Fee, FinanceSummary, Payment } from '../../model/finance.model'
import { Occupancy, UserUnit } from '../../../buildings/model/building.model';
import { Empty, Modal } from '../../../../shared/components/ui/ui';
import { CATEGORIES, DEBT_REASONS, DmyPipe, MoneyPipe, PeriodPipe, periodOptions, today } from '../../../../shared/pipes/format';

interface Balance { unitId: number; unitNumber: number; residents: { id: number; name: string }[]; amount: number; overdue: boolean; daysLate: number; partial: boolean; lastPayment: string | null; reason: DebtReasonSummary | null; }
const colors = ['c1', 'c2', 'c3', 'c4'];

@Component({
  selector: 'app-reports',
  imports: [FormsModule, RouterLink, Empty, Modal, MoneyPipe, DmyPipe, PeriodPipe],
  template: `
    <div class="page-head">
      <div><h1>Finanzas y reportes</h1><p>Estado financiero en tiempo real de {{ ctx.building()?.name }}.</p>
        @if (r()?.depositAccount; as a) { <p class="small" style="margin-top:4px"><span class="material-icons" style="font-size:15px;vertical-align:-3px">account_balance</span> Cuenta de depósito: <strong>{{ a.bankName }}</strong> · <span class="mono">{{ a.accountNumberMasked }}</span> · {{ a.accountHolder }} <span class="mono-caps">· Cuenta del edificio {{ ctx.building()?.name }}</span></p> }
        @if (r()?.collectedCulqi) { <p class="small muted" style="margin-top:2px">Cobrado con tarjeta (Culqi): {{ r()!.collectedCulqi! | money }} · pendiente de liquidar {{ (r()!.culqiPendingSettlement ?? 0) | money }}</p> }
      </div>
      <div class="actions no-print">
        <select class="input" style="width:auto" [ngModel]="from()" (ngModelChange)="from.set($event); load()" title="Desde"><option value="">Desde el inicio</option>@for (p of periods; track p) { <option [value]="p">{{ p | period }}</option> }</select>
        <select class="input" style="width:auto" [ngModel]="to()" (ngModelChange)="to.set($event); load()" title="Hasta"><option value="">Hasta hoy</option>@for (p of periods; track p) { <option [value]="p">{{ p | period }}</option> }</select>
        <button class="btn" (click)="print()"><span class="material-icons">download</span> Exportar PDF</button>
        <button class="btn" (click)="csv()" [disabled]="!r()"><span class="material-icons">grid_on</span> Excel (CSV)</button>
      </div>
    </div>
    @if (loading()) { <div class="spinner"></div> } @else if (r(); as s) {
      <div class="grid c3" style="margin-bottom:16px">
        <div class="card stat"><div class="icon"><span class="material-icons">account_balance_wallet</span></div><div><div class="label">Ingresos cobrados</div><div class="value mono">{{ s.totalCollected | money }}</div><div class="sub up">Cobranza {{ s.collectionRate }}%</div></div></div>
        <div class="card stat"><div class="icon"><span class="material-icons">pending_actions</span></div><div><div class="label">Cobros pendientes</div><div class="value mono">{{ s.totalPending | money }}</div><div class="sub muted">{{ balances().length }} departamento(s) con saldo</div></div></div>
        <div class="card stat"><div class="icon red"><span class="material-icons">warning_amber</span></div><div><div class="label" style="color:#b42318">Morosidad</div><div class="value mono">{{ s.totalOverdue | money }}</div><div class="sub" [class.down]="s.totalOverdue > 0">{{ s.totalOverdue > 0 ? 'Requiere atención' : 'Al día' }}</div></div></div>
      </div>

      <div class="grid c-main" style="margin-bottom:16px">
        <div class="card">
          <div class="card-head"><h2 style="font-size:18px">Facturado vs. cobrado</h2><div class="legend"><span><i style="background:#e6c3e8"></i>Facturado</span><span><i style="background:var(--primary)"></i>Cobrado</span><span><i style="background:#f59e0b"></i>Gastos</span></div></div>
          <div class="card-pad"><div class="bars" style="height:230px">
            @for (m of s.monthly; track m.period) {
              <div class="bar-group"><div class="bar-pair">
                <div class="bar" [style.height.%]="h(m.billed)" style="background:#e6c3e8" [title]="'Facturado ' + m.billed"></div>
                <div class="bar" [style.height.%]="h(m.collected)" style="background:var(--primary)" [title]="'Cobrado ' + m.collected"></div>
                <div class="bar" [style.height.%]="h(m.expenses)" style="background:#f59e0b" [title]="'Gastos ' + m.expenses"></div></div>
                <span class="mono-caps">{{ m.period | period }}</span></div> }
          </div></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:16px">
          <div class="card card-pad"><div style="display:flex;justify-content:space-between;margin-bottom:8px"><strong>Tasa de cobranza</strong><strong style="color:var(--primary)">{{ s.collectionRate }}%</strong></div>
            <div class="progress"><span [style.width.%]="s.collectionRate"></span></div><p class="mono-caps" style="margin-top:10px">Cobrado sobre lo facturado</p></div>
          <div class="card card-pad"><div style="display:flex;justify-content:space-between;margin-bottom:8px"><strong>Gastos sobre lo cobrado</strong><strong>{{ expenseRatio() }}%</strong></div>
            <div class="progress" [class.red]="expenseRatio() > 100"><span [style.width.%]="min(expenseRatio(), 100)" style="background:#6b5d6b"></span></div><p class="mono-caps" style="margin-top:10px">Gastos {{ s.totalExpenses | money }} · Balance {{ s.balance | money }}</p></div>
        </div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="card-head"><h2 style="font-size:18px">Residentes con saldos pendientes</h2><span class="muted">Mostrando {{ min(4, balances().length) }} de {{ balances().length }}</span></div>
        @if (reasonCounts().length) { <div class="small muted" style="padding:10px 20px 12px;border-bottom:1px solid var(--border)">Motivos de deuda: @for (c of reasonCounts(); track c.k) { <span class="badge grey" style="margin-right:6px">{{ c.label }} · {{ c.n }}</span> }</div> }
        @if (!balances().length) { <app-empty icon="verified" text="No hay saldos pendientes." /> } @else {
        <div class="table-wrap"><table class="table"><thead><tr><th>Departamento / residente</th><th>Estado</th><th>Último pago</th><th class="right">Monto adeudado</th><th class="right">Acciones</th></tr></thead>
          <tbody>@for (b of balances().slice(0, 4); track b.unitId) {
            <tr><td><strong>Depto. {{ b.unitNumber }}</strong><div class="small muted">{{ names(b) }}</div></td>
              <td>@if (b.overdue) { <span class="badge red">Vencida {{ b.daysLate }} días</span> } @else if (b.partial) { <span class="badge purple">Pago parcial</span> } @else { <span class="badge grey">Pendiente</span> }</td>
              <td>{{ b.lastPayment ? (b.lastPayment | dmy) : '—' }}</td><td class="right mono"><strong>{{ b.amount | money }}</strong></td>
              <td class="right nowrap"><button class="btn icon sm reason-btn" [class.has]="b.reason" (click)="openReason(b)" [title]="b.reason ? 'Motivo: ' + reasonLabel(b.reason.category) : 'Registrar motivo'" [attr.aria-label]="b.reason ? 'Motivo: ' + reasonLabel(b.reason.category) + '. Editar motivo' : 'Registrar motivo'"><span class="material-icons">{{ b.reason ? 'sticky_note_2' : 'edit_note' }}</span>@if (b.reason) { <span class="dot"></span> }</button> <button class="btn sm primary" (click)="notify(b)" [disabled]="!b.residents.length" [title]="b.residents.length ? 'Enviar aviso de pago' : 'Este departamento no tiene residente asignado'">Enviar aviso</button> <a class="btn sm" routerLink="/app/fees">Ver cobros</a></td></tr>}</tbody></table></div>
        <div style="text-align:center;padding:14px"><button class="btn ghost" style="color:var(--primary);font-weight:600" (click)="openAll()">Ver todos los saldos</button></div> }
      </div>

      <div class="grid c2">
        <div class="card"><div class="card-head"><h2>Gastos por categoría</h2></div>
          @if (cats().length) { <div class="table-wrap"><table class="table"><tbody>@for (c of cats(); track c.k) { <tr><td>{{ c.label }}</td><td class="right mono">{{ c.v | money }}</td><td style="width:38%"><div class="progress"><span [style.width.%]="c.pct"></span></div></td></tr> }</tbody></table></div> } @else { <app-empty icon="shopping_cart" text="Sin gastos en el periodo." /> }</div>
        <div class="card"><div class="card-head"><h2>Reservas e ingresos por áreas</h2><strong class="mono">{{ s.reservationIncome | money }}</strong></div>
          @if (s.areas?.length) { <div class="table-wrap"><table class="table"><thead><tr><th>Área</th><th class="right">Reservas</th><th class="right">Ingresos</th><th class="right">Penalidades</th></tr></thead>
            <tbody>@for (a of s.areas; track a.areaId) { <tr><td>{{ a.areaName }}</td><td class="right">{{ a.reservations }}</td><td class="right mono">{{ a.income | money }}</td><td class="right mono">{{ a.penalties | money }}</td></tr> }</tbody></table></div> } @else { <app-empty icon="deck" text="Sin áreas comunes." /> }</div>
        <div class="card"><div class="card-head"><h2>Agua y conciliación</h2></div><div class="card-pad">
          <p>Consumo registrado: <strong>{{ s.waterConsumptionM3 }} m³</strong> · facturado {{ s.waterBilled | money }}</p>
          <p style="margin-top:6px">Abonos conciliados: <strong>{{ s.bankMatched }}</strong> · pendientes: <strong>{{ s.bankUnmatched }}</strong> · pagos sin conciliar: <strong>{{ s.paymentsNotReconciled }}</strong></p></div></div>
        @if (occ(); as o) { <div class="card"><div class="card-head"><h2>Ocupación</h2></div><div class="card-pad">
          <div style="font-size:26px;font-weight:700">{{ o.occupancyRate }}%</div><div class="progress" style="margin:8px 0"><span [style.width.%]="o.occupancyRate"></span></div>
          <p class="muted">{{ o.occupiedUnits }}/{{ o.totalUnits }} ocupados · {{ o.availableUnits }} disponibles · {{ o.inactiveUnits }} inactivos</p>
          <p class="muted">{{ o.activeResidents }} residentes activos ({{ o.owners }} propietarios, {{ o.tenants }} inquilinos)</p></div></div> }
      </div>
    }

    @if (allOpen()) {
      <app-modal title="Residentes con saldos pendientes" [wide]="true" (closed)="allOpen.set(false)">
        <p class="muted" style="margin:-6px 0 14px">Gestiona las cuentas con deuda y envía avisos de pago.</p>
        <div class="toolbar" style="padding:0 0 14px;border:none">
          <div class="search" style="flex:1"><span class="material-icons">search</span><input class="input" style="width:100%" placeholder="Buscar residente o departamento…" [ngModel]="q()" (ngModelChange)="q.set($event); page.set(0)" /></div>
          <select class="input" [ngModel]="st()" (ngModelChange)="st.set($event); page.set(0)"><option value="">Todos los estados</option><option value="OVERDUE">Vencidas</option><option value="PARTIAL">Pago parcial</option><option value="PENDING">Pendientes</option></select>
          <select class="input" [ngModel]="sort()" (ngModelChange)="sort.set($event)"><option value="amount">Mayor monto</option><option value="late">Más atraso</option></select>
        </div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Residente</th><th>Depto.</th><th>Estado</th><th>Último pago</th><th class="right">Saldo</th><th></th></tr></thead>
          <tbody>@for (b of pageItems(); track b.unitId; let i = $index) {
            <tr><td><div style="display:flex;gap:10px;align-items:center"><span class="avatar sq" [class]="'avatar sq ' + color(i)" style="width:34px;height:34px;font-size:12px">{{ ini(b) }}</span><strong>{{ names(b) }}</strong></div></td>
              <td>Depto. {{ b.unitNumber }}</td>
              <td>@if (b.overdue) { <span class="badge red">Vencida {{ b.daysLate }} d</span> } @else if (b.partial) { <span class="badge purple">Parcial</span> } @else { <span class="badge grey">Pendiente</span> }</td>
              <td>{{ b.lastPayment ? (b.lastPayment | dmy) : '—' }}</td><td class="right mono" [style.color]="b.overdue ? '#b42318' : ''"><strong>{{ b.amount | money }}</strong></td>
              <td class="right nowrap"><button class="btn icon sm reason-btn" [class.has]="b.reason" (click)="openReason(b)" [title]="b.reason ? 'Motivo: ' + reasonLabel(b.reason.category) : 'Registrar motivo'" [attr.aria-label]="b.reason ? 'Motivo: ' + reasonLabel(b.reason.category) + '. Editar motivo' : 'Registrar motivo'"><span class="material-icons">{{ b.reason ? 'sticky_note_2' : 'edit_note' }}</span>@if (b.reason) { <span class="dot"></span> }</button> <button class="btn sm primary" (click)="notify(b)" [disabled]="!b.residents.length" [title]="b.residents.length ? 'Enviar aviso de pago' : 'Este departamento no tiene residente asignado'">Enviar aviso</button></td></tr>
          } @empty { <tr><td colspan="6"><app-empty icon="search_off" text="Sin resultados." /></td></tr> }</tbody></table></div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:14px">
          <span class="muted">Mostrando {{ pageItems().length }} de {{ filtered().length }} departamento(s) con saldo</span>
          <div class="pager"><button (click)="page.set(page() - 1)" [disabled]="page() === 0"><span class="material-icons" style="font-size:18px">chevron_left</span></button>
            @for (p of pages(); track p) { <button [class.on]="p === page()" (click)="page.set(p)">{{ p + 1 }}</button> }
            <button (click)="page.set(page() + 1)" [disabled]="page() >= pages().length - 1"><span class="material-icons" style="font-size:18px">chevron_right</span></button></div>
        </div>
        <ng-container footer><button class="btn primary" (click)="allOpen.set(false)">Cerrar</button></ng-container>
      </app-modal>
    }
    @if (reasonForm(); as f) {
      <app-modal [title]="(f.existing ? 'Motivo de la deuda' : 'Registrar motivo') + ' · Depto. ' + f.unitNumber" (closed)="reasonForm.set(null)">
        @if (f.existing; as e) {
          <div class="alert info"><span class="material-icons">history</span><div>Registrado por <strong>{{ e.source === 'RESIDENT' ? 'Residente' : 'Administrador' }}</strong> el {{ e.updatedAt | dmy }} a las {{ e.updatedAt.slice(11, 16) }}.</div></div>
        }
        <div class="field"><label>Categoría</label>
          <select class="input" [(ngModel)]="f.category"><option value="" disabled>Elige una categoría</option>
            @for (c of reasonOptions; track c.k) { <option [value]="c.k">{{ c.label }}</option> }</select>
          @if (reasonTried() && !f.category) { <span class="err">Elige una categoría.</span> }</div>
        <div class="field"><label>Comentario @if (f.category !== 'OTRO') { <span class="muted">(opcional)</span> }</label>
          <textarea class="input" rows="4" [(ngModel)]="f.comment" maxlength="500" placeholder="Ej.: indica que paga a fin de mes"></textarea>
          <div class="small muted" style="text-align:right">{{ f.comment.length }}/500</div>
          @if (reasonTried() && f.category === 'OTRO' && !f.comment.trim()) { <span class="err">Si eliges «Otro», explica el motivo.</span> }</div>
        @if (reasonError()) { <div class="alert warn"><span class="material-icons">error_outline</span><div>{{ reasonError() }}</div></div> }
        <ng-container footer><button class="btn" (click)="reasonForm.set(null)">Cancelar</button><button class="btn primary" [disabled]="reasonSaving()" (click)="saveReason(f)">{{ reasonSaving() ? 'Guardando…' : 'Guardar' }}</button></ng-container>
      </app-modal>
    }`,
  styles: [`
    .reason-btn { position: relative; color: var(--muted, #6b7280); vertical-align: middle; margin-right: 4px; }
    .reason-btn.has { color: var(--primary); background: var(--primary-50, #f6ebf7); }
    .reason-btn .dot { position: absolute; top: 3px; right: 3px; width: 7px; height: 7px; border-radius: 50%; background: var(--primary); border: 1.5px solid #fff; }
    .reason-btn .material-icons { font-size: 19px; }
  `]
})
export class Reports {
  ctx = inject(Ctx);
  private api = inject(Api); private toast = inject(Toast); private confirm = inject(Confirm);
  periods = periodOptions(36, 0);
  r = signal<FinanceSummary | null>(null); occ = signal<Occupancy | null>(null);
  fees = signal<Fee[]>([]); payments = signal<Payment[]>([]); residents = signal<UserUnit[]>([]);
  loading = signal(true); from = signal(this.periods.filter(p => p <= today().slice(0, 7)).sort().slice(-12)[0] ?? ''); to = signal('');
  reasonForm = signal<{ unitId: number; unitNumber: number; category: string; comment: string; existing: DebtReasonSummary | null } | null>(null);
  reasonTried = signal(false); reasonSaving = signal(false); reasonError = signal('');
  readonly reasonOptions = Object.entries(DEBT_REASONS).filter(([k]) => k !== 'SIN_MOTIVO').map(([k, label]) => ({ k, label }));
  reasonCounts = computed(() => Object.entries(this.r()?.debtorsByReason ?? {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, n, label: DEBT_REASONS[k] ?? k })));
  allOpen = signal(false); q = signal(''); st = signal(''); sort = signal('amount'); page = signal(0);
  readonly size = 5;

  cats = computed(() => {
    const e = this.r()?.expensesByCategory ?? {};
    const max = Math.max(1, ...Object.values(e));
    return Object.entries(e).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ k, label: CATEGORIES[k] ?? k, v, pct: Math.round(v * 100 / max) }));
  });
  private maxBar = computed(() => Math.max(1, ...(this.r()?.monthly ?? []).flatMap(m => [m.billed, m.collected, m.expenses])));
  expenseRatio = computed(() => { const s = this.r(); return !s || s.totalCollected <= 0 ? 0 : Math.round(s.totalExpenses * 100 / s.totalCollected); });

  balances = computed<Balance[]>(() => {
    const now = today();
    const map = new Map<number, Balance>();
    for (const f of this.fees().filter(x => x.status === 'PENDING' || x.status === 'PARTIAL')) {
      const unit = this.ctx.units().find(u => u.idUnit === f.unitId);
      const b = map.get(f.unitId) ?? { unitId: f.unitId, unitNumber: unit?.unitNumber ?? f.unitId, residents: [], amount: 0, overdue: false, daysLate: 0, partial: false, lastPayment: null, reason: null };
      b.amount += f.balance;
      if (f.debtReason && !b.reason) b.reason = f.debtReason;
      if (f.status === 'PARTIAL') b.partial = true;
      if (f.overdue) { b.overdue = true; b.daysLate = Math.max(b.daysLate, Math.floor((new Date(now).getTime() - new Date(f.dueDate).getTime()) / 86400000)); }
      map.set(f.unitId, b);
    }
    for (const b of map.values()) {
      b.residents = this.residents().filter(r => r.idUnit === b.unitId && r.status === 'ACTIVE').map(r => ({ id: r.idUser, name: this.ctx.userName(r.idUser) }));
      b.lastPayment = this.payments().filter(p => p.unitId === b.unitId && p.status === 'REGISTERED').map(p => p.paymentDate).sort().pop() ?? null;
    }
    return [...map.values()].sort((a, b) => b.amount - a.amount);
  });
  filtered = computed(() => {
    const q = this.q().toLowerCase().trim();
    const list = this.balances().filter(b => (!q || (this.names(b) + ' depto ' + b.unitNumber).toLowerCase().includes(q)) &&
      (!this.st() || (this.st() === 'OVERDUE' ? b.overdue : this.st() === 'PARTIAL' ? b.partial && !b.overdue : !b.overdue && !b.partial)));
    return this.sort() === 'late' ? [...list].sort((a, b) => b.daysLate - a.daysLate) : list;
  });
  pages = computed(() => Array.from({ length: Math.max(1, Math.ceil(this.filtered().length / this.size)) }, (_, i) => i));
  pageItems = computed(() => this.filtered().slice(this.page() * this.size, this.page() * this.size + this.size));

  constructor() { effect(() => { const b = this.ctx.buildingId(); if (b) untracked(() => this.load()); }); }

  h(v: number) { return Math.max(1, Math.round(v * 100 / this.maxBar())); }
  min(a: number, b: number) { return Math.min(a, b); }
  color(i: number) { return colors[i % colors.length]; }
  names(b: Balance) { return b.residents.length ? b.residents.map(r => r.name).join(', ') : 'Sin residente asignado'; }
  ini(b: Balance) { return (b.residents[0]?.name ?? 'D').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase(); }
  openAll() { this.q.set(''); this.st.set(''); this.page.set(0); this.allOpen.set(true); }

  load() {
    const b = this.ctx.buildingId();
    if (!b) return;
    this.loading.set(true);
    this.api.get<FinanceSummary>(`/reports/financial/buildings/${b}`, { from: this.from(), to: this.to() }).subscribe({ next: r => { this.r.set(r); this.loading.set(false); }, error: () => this.loading.set(false) });
    this.api.get<Occupancy>(`/reports/occupancy/buildings/${b}`).subscribe(o => this.occ.set(o));
    this.api.get<Fee[]>('/payments/fees', { buildingId: b }).subscribe(f => this.fees.set(f));
    this.api.get<Payment[]>('/payments', { buildingId: b }).subscribe(p => this.payments.set(p.filter(x => x.buildingId === b)));
    this.api.get<UserUnit[]>(`/residential/buildings/${b}/residents`).subscribe(r => this.residents.set(r));
  }

  /** Envía una notificación real a los residentes activos del departamento. */
  async notify(b: Balance) {
    if (!(await this.confirm.ask('Enviar aviso de pago', `Se notificará a ${this.names(b)} por un saldo de S/ ${b.amount.toFixed(2)}.`, 'Enviar aviso'))) return;
    let sent = 0;
    for (const r of b.residents) {
      this.api.post('/notifications', { userId: r.id, type: 'DEBT_REMINDER', unitId: b.unitId, title: b.overdue ? 'Aviso de pago vencido' : 'Recordatorio de pago', content: `Tu departamento ${b.unitNumber} tiene un saldo pendiente de S/ ${b.amount.toFixed(2)}. Revisa tus cobros para regularizarlo.` })
        .subscribe(() => { if (++sent === b.residents.length) this.toast.success(`Aviso enviado a ${sent} residente(s)`); });
    }
  }

  reasonLabel(k: string) { return DEBT_REASONS[k] ?? k; }

  openReason(b: Balance) {
    this.reasonTried.set(false); this.reasonError.set('');
    this.reasonForm.set({ unitId: b.unitId, unitNumber: b.unitNumber, category: b.reason?.category ?? '', comment: b.reason?.comment ?? '', existing: b.reason });
  }

  /** PUT /payments/debt-reasons/units/{unitId} y refresca la fila (y el conteo por motivo). */
  saveReason(f: { unitId: number; category: string; comment: string }) {
    this.reasonTried.set(true); this.reasonError.set('');
    if (!f.category || (f.category === 'OTRO' && !f.comment.trim())) return;
    this.reasonSaving.set(true);
    this.api.put<DebtReason>(`/payments/debt-reasons/units/${f.unitId}`, { category: f.category, comment: f.comment.trim() || null }).subscribe({
      next: saved => {
        const summary: DebtReasonSummary = { category: saved.category, comment: saved.comment, source: saved.source, updatedAt: saved.updatedAt };
        this.fees.update(list => list.map(x => x.unitId === f.unitId && x.balance > 0 ? { ...x, debtReason: summary } : x));
        this.reasonSaving.set(false); this.reasonForm.set(null);
        this.toast.success('Motivo guardado');
        const b = this.ctx.buildingId();
        if (b) this.api.get<FinanceSummary>(`/reports/financial/buildings/${b}`, { from: this.from(), to: this.to() }).subscribe(r => this.r.set(r));
      },
      error: e => { this.reasonSaving.set(false); this.reasonError.set(messageOf(e)); },
    });
  }

  csv() { this.api.download(`/reports/financial/buildings/${this.ctx.buildingId()}/export`, `reporte-financiero-${this.ctx.building()?.name ?? 'edificio'}.csv`, { from: this.from(), to: this.to() }); }
  print() { window.print(); }
}
