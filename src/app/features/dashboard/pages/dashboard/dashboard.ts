import { Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../../../shared/services/api';
import { Auth } from '../../../auth/services/auth';
import { Ctx } from '../../../../core/services/context';
import { Announcement } from '../../../communications/model/communication.model'
import { Fee, FinanceSummary, MySummary } from '../../../finance/model/finance.model'
import { Occupancy } from '../../../buildings/model/building.model'
import { Reservation } from '../../../reservations/model/reservation.model';
import { CATEGORIES, DmyPipe, FEE_TYPES, MoneyPipe, PeriodPipe, today as todayLocal } from '../../../../shared/pipes/format';
import { Empty, Stat } from '../../../../shared/components/ui/ui';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, MoneyPipe, DmyPipe, PeriodPipe, Stat, Empty],
  template: `
    <div class="page-head">
      <div><h1>Hola, {{ firstName() }}</h1><p>{{ auth.isAdmin() ? 'Resumen financiero y operativo de ' + (ctx.building()?.name ?? 'tu edificio') : 'Tu resumen de cobros, reservas y comunicados' }}</p></div>
      @if (ctx.premium()) { <div class="actions"><a class="btn" routerLink="/app/fees"><span class="material-icons">add</span> Generar cobros</a><a class="btn primary" routerLink="/app/payments"><span class="material-icons">payments</span> Registrar pago</a></div> }
      @else { <div class="actions"><a class="btn primary" routerLink="/app/import"><span class="material-icons">upload_file</span> Cargar datos</a></div> }
    </div>

    @if (auth.isAdmin()) {
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px">
        <select class="input" style="width:auto" [value]="period()" (change)="setPeriod($any($event.target).value)" aria-label="Periodo">
          @for (o of PERIODS; track o.id) { <option [value]="o.id" [selected]="o.id === period()">{{ o.label }}</option> }
        </select>
        <span class="small muted">{{ periodText() }}. Las deudas, la ocupación y los pendientes son la situación de hoy.</span>
      </div>
    }

    @if (loading()) { <div class="spinner"></div> }
    @else if (auth.isAdmin() && sum(); as s) {
      @if (!ctx.premium()) {
        <div class="grid c3" style="margin-bottom:16px"><app-stat label="Gastos registrados" [value]="(s.totalExpenses | money)" icon="shopping_cart" color="amber" /></div>
      } @else {
      <div class="grid c4" style="margin-bottom:16px">
        <app-stat label="Facturado" [value]="(s.totalBilled | money)" icon="receipt_long" />
        <app-stat label="Cobrado" [value]="(s.totalCollected | money)" icon="savings" color="green" [sub]="'Cobranza ' + s.collectionRate + '%'" />
        <app-stat label="Por cobrar" [value]="(s.totalPending | money)" icon="hourglass_top" color="amber" [sub]="'Vencido: ' + (s.totalOverdue | money)" />
        <app-stat label="Balance del periodo (cobrado − gastos)" [value]="(s.balance | money)" icon="account_balance_wallet" [color]="s.balance >= 0 ? 'blue' : 'red'" [sub]="'Gastos: ' + (s.totalExpenses | money)" />
      </div>
      }
      <div class="grid c-main">
        <div class="card">
          <div class="card-head"><h2>{{ ctx.premium() ? 'Facturado vs. cobrado vs. gastos (6 meses)' : 'Gastos de los últimos 6 meses' }}</h2>
            @if (ctx.premium()) { <div class="legend"><span><i style="background:#e6c3e8"></i>Facturado</span><span><i style="background:#059669"></i>Cobrado</span><span><i style="background:#f59e0b"></i>Gastos</span></div> }</div>
          <div class="card-pad">
            <div class="bars">
              @for (m of s.monthly; track m.period) {
                <div class="bar-group">
                  <div class="bar-pair">
                    <div class="bar" [style.height.%]="h(m.billed)" style="background:#e6c3e8" [title]="'Facturado ' + m.billed"></div>
                    <div class="bar" [style.height.%]="h(m.collected)" style="background:#059669" [title]="'Cobrado ' + m.collected"></div>
                    <div class="bar" [style.height.%]="h(m.expenses)" style="background:#f59e0b" [title]="'Gastos ' + m.expenses"></div>
                  </div>
                  <span class="small muted">{{ m.period | period }}</span>
                </div>
              }
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><h2>Gastos por categoría · {{ periodLabel() }}</h2></div>
          <div class="card-pad">
            @for (c of cats(); track c.k) {
              <a routerLink="/app/expenses" [queryParams]="{ category: c.k, from: fromDate() }" title="Ver el detalle" style="display:block;margin-bottom:12px;color:inherit;text-decoration:none"><div style="display:flex;justify-content:space-between"><span>{{ c.label }} ›</span><strong class="mono">{{ c.v | money }}</strong></div>
              <div class="progress"><span [style.width.%]="c.pct"></span></div></a>
            } @empty { <app-empty icon="shopping_cart" text="Aún no registraste gastos." /> }
          </div>
        </div>
      </div>
      @if (ctx.premium()) {
      <div class="grid c3" style="margin-top:16px">
        <div class="card"><div class="card-head"><h2>Mayores deudas vencidas (hoy)</h2></div>
          @for (d of s.topDebtors; track d.unitId) { <div class="list-item"><div style="flex:1">{{ ctx.unitLabel(d.unitId) }}</div><strong class="mono" style="color:var(--danger)">{{ d.overdueAmount | money }}</strong></div> }
          @empty { <app-empty icon="verified" text="Sin deudas vencidas." /> }</div>
        <div class="card"><div class="card-head"><h2>Ocupación</h2></div>
          @if (occ(); as o) { <div class="card-pad"><div style="font-size:28px;font-weight:700">{{ o.occupancyRate }}%</div>
            <div class="progress" style="margin:8px 0 12px"><span [style.width.%]="o.occupancyRate"></span></div>
            <p class="muted">{{ o.occupiedUnits }} de {{ o.totalUnits }} departamentos ocupados</p><p class="muted">{{ o.owners }} propietarios · {{ o.tenants }} inquilinos</p></div> }</div>
        <div class="card"><div class="card-head"><h2>Pendientes</h2></div><div class="card-pad">
          <p><span class="badge amber">{{ s.bankUnmatched }}</span> movimientos bancarios sin conciliar</p>
          <p style="margin-top:8px"><span class="badge blue">{{ s.paymentsNotReconciled }}</span> pagos sin conciliar</p>
          <p style="margin-top:8px"><span class="badge purple">{{ s.waterConsumptionM3 }} m³</span> consumo de agua registrado</p>
          <a routerLink="/app/bank" style="display:inline-block;margin-top:12px">Ir a conciliación →</a></div></div>
      </div>
      }
    } @else if (!auth.isAdmin() && mine(); as m) {
      <div class="grid c4" style="margin-bottom:16px">
        <app-stat label="Saldo pendiente" [value]="(m.totalPending | money)" icon="hourglass_top" color="amber" [sub]="m.openFees + ' cobro(s) abiertas'" />
        <app-stat label="Vencido" [value]="(m.totalOverdue | money)" icon="warning" [color]="m.totalOverdue > 0 ? 'red' : 'green'" />
        <app-stat label="Próximo vencimiento" [value]="m.nextDueDate ? (m.nextDueDate | dmy) : '—'" icon="event" color="blue" />
        <app-stat label="Total pagado" [value]="(m.totalPaid | money)" icon="check_circle" color="green" />
      </div>
      <div class="grid c2">
        <div class="card"><div class="card-head"><h2>Cobros por pagar</h2><a routerLink="/app/fees">Ver todas</a></div>
          @for (f of openFees(); track f.id) { <div class="list-item"><div style="flex:1"><strong>{{ f.description }}</strong><div class="small muted">{{ ctx.unitLabel(f.unitId) }} · vence {{ f.dueDate | dmy }}</div></div>
            <div class="right"><strong class="mono">{{ f.balance | money }}</strong>@if (f.overdue) { <div><span class="badge red">Vencido</span></div> }</div></div> }
          @empty { <app-empty icon="celebration" text="¡Estás al día!" /> }</div>
        <div class="card"><div class="card-head"><h2>Últimos comunicados</h2><a routerLink="/app/announcements">Ver todos</a></div>
          @for (a of news(); track a.id) { <div class="list-item"><div style="flex:1"><strong>{{ a.title }}</strong><div class="small muted">{{ a.description }}</div></div><span class="badge" [class.red]="a.priority==='URGENT'||a.priority==='HIGH'">{{ a.createdAt | dmy }}</span></div> }
          @empty { <app-empty icon="campaign" text="No hay comunicados." /> }</div>
      </div>
    }
    @if (reservations().length) {
      <div class="card" style="margin-top:16px"><div class="card-head"><h2>Próximas reservas</h2><a routerLink="/app/reservations">Ver reservas</a></div>
        @for (r of reservations(); track r.id) { <div class="list-item"><span class="material-icons muted">event</span><div style="flex:1"><strong>{{ r.commonAreaName }}</strong><div class="small muted">{{ r.reservationDate | dmy }} · {{ r.startTime.substring(0,5) }} – {{ r.endTime.substring(0,5) }} · {{ ctx.unitLabel(r.unitId) }}</div></div></div> }
      </div>
    }`
})
export class Dashboard implements OnInit {
  auth = inject(Auth);
  ctx = inject(Ctx);
  private api = inject(Api);
  loading = signal(true);
  sum = signal<FinanceSummary | null>(null);
  occ = signal<Occupancy | null>(null);
  mine = signal<MySummary | null>(null);
  fees = signal<Fee[]>([]);
  news = signal<Announcement[]>([]);
  reservations = signal<Reservation[]>([]);

  readonly PERIODS = [{ id: 'month', label: 'Este mes' }, { id: 'm12', label: 'Últimos 12 meses' }, { id: 'year', label: 'Este año' }, { id: 'all', label: 'Todo el historial' }];
  period = signal('m12');
  periodLabel = computed(() => this.PERIODS.find(o => o.id === this.period())!.label.toLowerCase());
  /** primer mes (aaaa-mm) del periodo elegido; vacio = todo el historial */
  fromMonth = computed(() => {
    const now = todayLocal(), y = +now.slice(0, 4), m = +now.slice(5, 7);
    if (this.period() === 'all') return '';
    if (this.period() === 'month') return now.slice(0, 7);
    if (this.period() === 'year') return `${y}-01`;
    const first = new Date(y, m - 12, 1);
    return `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}`;
  });
  fromDate = computed(() => this.fromMonth() ? this.fromMonth() + '-01' : null);
  periodText = computed(() => {
    const p = new PeriodPipe(), to = todayLocal().slice(0, 7);
    return this.fromMonth() ? `Cifras de ${p.transform(this.fromMonth())} a ${p.transform(to)}` : 'Cifras de todo el historial cargado';
  });
  setPeriod(id: string) { this.period.set(id); const b = this.ctx.buildingId(); if (b) this.load(b); }

  openFees = computed(() => this.fees().filter(f => f.status === 'PENDING' || f.status === 'PARTIAL').slice(0, 5));
  cats = computed(() => {
    const e = this.sum()?.expensesByCategory ?? {};
    const max = Math.max(1, ...Object.values(e));
    return Object.entries(e).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ k, label: CATEGORIES[k] ?? k, v, pct: Math.round(v * 100 / max) }));
  });
  private maxBar = computed(() => Math.max(1, ...(this.sum()?.monthly ?? []).flatMap(m => [m.billed, m.collected, m.expenses])));
  h(v: number) { return Math.max(1, Math.round(v * 100 / this.maxBar())); }
  firstName() { return (this.auth.session()?.fullName ?? '').split(' ')[0]; }
  FEE_TYPES = FEE_TYPES;

  constructor() {
    effect(() => { const b = this.ctx.buildingId(); if (b) untracked(() => this.load(b)); else this.loading.set(false); });
  }
  ngOnInit() {}

  private load(buildingId: number) {
    this.loading.set(true);
    const done = () => this.loading.set(false);
    const today = todayLocal();
    if (this.ctx.premium()) this.api.get<Reservation[]>('/reservations', { buildingId }).subscribe(r =>
      this.reservations.set(r.filter(x => x.status === 'ACTIVE' && x.reservationDate >= today).sort((a, b) => a.reservationDate.localeCompare(b.reservationDate)).slice(0, 5)));
    if (this.auth.isAdmin()) {
      this.api.get<FinanceSummary>('/payments/summary', { buildingId, from: this.fromMonth(), to: this.fromMonth() ? today.slice(0, 7) : '' }).subscribe({ next: s => { this.sum.set(s); done(); }, error: done });
      if (this.ctx.premium()) this.api.get<Occupancy>(`/reports/occupancy/buildings/${buildingId}`).subscribe(o => this.occ.set(o));
    } else {
      this.api.get<MySummary>('/payments/summary/me').subscribe({ next: s => { this.mine.set(s); done(); }, error: done });
      this.api.get<Fee[]>('/payments/fees').subscribe(f => this.fees.set(f));
      this.api.get<Announcement[]>('/announcements', { buildingId }).subscribe(a => this.news.set(a.slice(0, 4)));
    }
  }
}
