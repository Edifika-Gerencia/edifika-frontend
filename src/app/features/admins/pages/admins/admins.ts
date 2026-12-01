import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Api } from '../../../../shared/services/api';
import { Toast } from '../../../../shared/services/toast';
import { Confirm } from '../../../../shared/services/confirm';
import { Empty, Stat } from '../../../../shared/components/ui/ui';
import { DmyPipe, MoneyPipe, today } from '../../../../shared/pipes/format';
import { User } from '../../../users/model/user.model';
import { Building, Unit } from '../../../buildings/model/building.model';

interface Overview { buildingId: number; billed: number; collected: number; overdue: number; expenses: number; expenseCount: number; lastExpense: string; }
interface Charge { id: number; buildingId: number; adminId: number; concept: string; amount: number; createdAt: string; }
type Row = Building & { units: number; occupied: number; data?: Overview; daysLeft: number | null };
interface Data { users?: User[]; buildings?: Building[]; units?: Unit[]; overview?: Overview[]; charges?: Charge[]; }

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

@Component({
  selector: 'app-admins',
  imports: [Empty, Stat, MoneyPipe, DmyPipe],
  template: `
    <div class="page-head"><div><h1>Panel de Edifika · San Miguel</h1><p>Ingresos, clientes y estado de cada edificio. Solo cifras totales, sin datos personales de residentes.</p></div>
      <div class="actions"><button class="btn" (click)="train()" [disabled]="training()"><span class="material-icons">model_training</span> {{ training() ? 'Entrenando…' : 'Entrenar modelo de IA' }}</button></div></div>

    @if (loading()) { <div class="spinner"></div> } @else {
      <div class="grid c4" style="margin-bottom:16px">
        <app-stat label="Cobrado este mes" [value]="(collectedThisMonth() | money)" icon="savings" color="green" />
        <app-stat label="Ingreso mensual esperado" [value]="(monthly() | money)" icon="trending_up" color="blue" />
        <app-stat label="Edificios Premium" [value]="premiumCount() + ' de ' + rows().length" icon="workspace_premium" />
        <app-stat label="Administradores" [value]="titulars().length" icon="supervisor_account" [sub]="newThisMonth() + ' nuevo(s) este mes'" />
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="card-head"><h2 style="font-size:18px">Alertas</h2></div>
        @for (a of alerts(); track a.text) { <div class="list-item"><span class="material-icons" [style.color]="a.color">{{ a.icon }}</span><div style="flex:1">{{ a.text }}</div></div> }
        @empty { <div class="card-pad muted">Nada pendiente.</div> }
      </div>

      @for (t of titulars(); track t.id) {
        <div class="card" style="margin-bottom:14px">
          <div class="card-head">
            <div><h2 style="font-size:18px">{{ t.fullName }}</h2><div class="small muted">{{ t.email }} · {{ t.phone }} · último ingreso: {{ t.lastLoginAt ? (t.lastLoginAt.substring(0, 10) | dmy) : 'sin registro' }}</div></div>
            <div class="actions">@if (t.status === 'INACTIVE') { <span class="badge red">Cuenta suspendida</span> }
              <button class="btn sm ghost" (click)="toggle(t)">{{ t.status === 'INACTIVE' ? 'Reactivar cuenta' : 'Suspender cuenta' }}</button></div>
          </div>
          @for (b of buildingsOf(t.id); track b.idBuilding) {
            <div class="card-pad" style="border-top:1px solid var(--border)">
              <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
                <div><strong>{{ b.name }}</strong> <span class="muted">· {{ b.address }}</span>
                  @if (!b.premium) { <span class="badge amber">Gratis</span> }
                  @else if (b.daysLeft! < 0) { <span class="badge red">En gracia (venció {{ b.premiumUntil | dmy }})</span> }
                  @else { <span class="badge green">Premium {{ b.annual ? 'anual' : 'mensual' }} hasta {{ b.premiumUntil | dmy }}</span> }</div>
                <div class="actions">
                  <button class="btn sm" (click)="charge(b, false)" [disabled]="saving()">Cobrar mes</button>
                  <button class="btn sm primary" (click)="charge(b, true)" [disabled]="saving()">Cobrar año</button>
                  @if (b.premium) {
                    @if (b.requestedResidents + b.requestedAdmins > 0) { <button class="btn sm primary" (click)="extras(b, b.requestedResidents, b.requestedAdmins)">Aprobar extras (S/ {{ (b.requestedResidents + b.requestedAdmins) * 15 }})</button> }
                    <button class="btn sm" (click)="extras(b, 1, 0)">+1 residente</button><button class="btn sm" (click)="extras(b, 0, 1)">+1 admin</button>
                    <button class="btn sm ghost" (click)="cancel(b)">Quitar Premium</button> }
                </div>
              </div>
              <div class="small muted" style="margin-top:8px">
                {{ b.units }} departamentos ({{ b.occupied }} ocupados) · usuarios {{ b.residentsUsed }}/{{ b.residentLimit }} · administradores {{ b.adminsUsed }}/{{ b.adminLimit }}
                · cobranza {{ rate(b) }} · morosidad {{ b.data?.overdue ?? 0 | money }} · gastos {{ b.data?.expenses ?? 0 | money }} ({{ b.data?.expenseCount ?? 0 }}) · último gasto: {{ b.data?.lastExpense ? (b.data!.lastExpense | dmy) : '—' }}
              </div>
            </div>
          } @empty { <div class="card-pad muted">Todavía no registró su edificio.</div> }
        </div>
      } @empty { <div class="card"><app-empty icon="person_search" text="Aún no se registró ningún administrador." /></div> }

      <div class="card">
        <div class="card-head"><h2 style="font-size:18px">Historial de cobros (simulados)</h2></div>
        @if (!charges().length) { <div class="card-pad muted">Aún no hay cobros.</div> } @else {
        <div class="table-wrap"><table class="table"><thead><tr><th>Fecha</th><th>Administrador</th><th>Edificio</th><th>Concepto</th><th class="right">Monto</th></tr></thead>
          <tbody>@for (c of charges().slice(0, 30); track c.id) { <tr><td>{{ c.createdAt.substring(0, 10) | dmy }}</td><td>{{ name(c.adminId) }}</td><td>{{ buildingName(c.buildingId) }}</td><td>{{ c.concept }}</td><td class="right mono">{{ c.amount | money }}</td></tr> }</tbody></table></div> }
      </div>
    }`
})
export class Admins implements OnDestroy {
  private api = inject(Api); private toast = inject(Toast); private confirm = inject(Confirm);
  private data = signal<Data>({});
  loading = computed(() => Object.keys(this.data()).length < 5);
  saving = signal(false); training = signal(false);
  private poll?: ReturnType<typeof setInterval>;

  constructor() { this.load(); }
  ngOnDestroy() { clearInterval(this.poll); }

  load() {
    const put = <K extends keyof Data>(k: K) => (v: NonNullable<Data[K]>) => this.data.update(d => ({ ...d, [k]: v }));
    this.api.get<User[]>('/users').subscribe(put('users'));
    this.api.get<Building[]>('/residential/buildings').subscribe(put('buildings'));
    this.api.get<Unit[]>('/residential/units').subscribe(put('units'));
    this.api.get<Overview[]>('/payments/overview').subscribe(put('overview'));
    this.api.get<Charge[]>('/residential/charges').subscribe(put('charges'));
  }

  charges = computed(() => this.data().charges ?? []);
  rows = computed<Row[]>(() => (this.data().buildings ?? []).map(b => {
    const units = (this.data().units ?? []).filter(u => u.idBuilding === b.idBuilding);
    return { ...b, units: units.length, occupied: units.filter(u => u.status === 'OCCUPIED').length,
      data: this.data().overview?.find(o => o.buildingId === b.idBuilding), daysLeft: b.premiumUntil ? daysBetween(today(), b.premiumUntil) : null };
  }));
  /** administradores titulares (los co-administradores los gestiona cada titular) */
  titulars = computed(() => (this.data().users ?? []).filter(u => u.roles.includes('ADMIN') && !u.createdBy));
  premiumCount = computed(() => this.rows().filter(r => r.premium).length);
  monthly = computed(() => this.rows().filter(r => r.premium).reduce((s, r) => s + r.monthlyAmount, 0));
  collectedThisMonth = computed(() => this.charges().filter(c => c.createdAt.startsWith(today().slice(0, 7))).reduce((s, c) => s + c.amount, 0));
  newThisMonth = computed(() => this.titulars().filter(u => (u.createdAt ?? '').startsWith(today().slice(0, 7))).length);
  alerts = computed(() => {
    const list: { icon: string; color: string; text: string }[] = [];
    for (const b of this.rows()) {
      const who = `${b.name} (${this.name(b.adminId)})`;
      if (b.requestedResidents + b.requestedAdmins > 0) list.push({ icon: 'person_add', color: '#8B088F', text: `${who} pide ${b.requestedResidents} residente(s) y ${b.requestedAdmins} administrador(es) extra.` });
      if (b.premium && b.daysLeft! < 0) list.push({ icon: 'error', color: '#dc2626', text: `${who}: venció y está en días de gracia.` });
      else if (b.premium && b.daysLeft! <= 7) list.push({ icon: 'schedule', color: '#d97706', text: `${who}: vence en ${b.daysLeft} día(s).` });
      if (!b.premium && b.premiumUntil) list.push({ icon: 'event_busy', color: '#dc2626', text: `${who}: suscripción vencida.` });
      if (b.premium && b.residentsUsed >= b.residentLimit * 0.9) list.push({ icon: 'group', color: '#d97706', text: `${who}: ${b.residentsUsed} de ${b.residentLimit} usuarios usados.` });
      if (!b.premium && (b.data?.expenseCount ?? 0) >= 50) list.push({ icon: 'sell', color: '#059669', text: `${who}: usa mucho el plan Gratis (${b.data!.expenseCount} gastos). Posible venta.` });
    }
    for (const u of this.titulars()) if (u.lastLoginAt && daysBetween(u.lastLoginAt.slice(0, 10), today()) >= 30) list.push({ icon: 'bedtime', color: '#847280', text: `${u.fullName}: sin entrar hace 30 días o más.` });
    return list;
  });

  buildingsOf(id: number) { return this.rows().filter(r => r.adminId === id); }
  name(id: number | undefined) { return this.data().users?.find(u => u.id === id)?.fullName ?? `Usuario #${id}`; }
  buildingName(id: number) { return this.data().buildings?.find(b => b.idBuilding === id)?.name ?? `#${id}`; }
  rate(b: Row) { return b.data?.billed ? Math.round((b.data.collected / b.data.billed) * 100) + '%' : '—'; }

  async charge(b: Row, annual: boolean) {
    const extra = (b.residentLimit - 30 + b.adminLimit - 3) * 15 * (annual ? 12 : 1);
    const total = (annual ? 2800 : 250) + extra;
    if (!(await this.confirm.ask('Registrar pago de Premium', `Cobro SIMULADO a ${this.name(b.adminId)} por ${b.name}: S/ ${total} (${annual ? 'un año' : 'un mes'}${extra ? ', incluye usuarios extra' : ''}). No se mueve dinero real.`, 'Registrar cobro'))) return;
    this.send(`/residential/buildings/${b.idBuilding}/subscription?annual=${annual}`, {}, 'Premium activado');
  }
  async extras(b: Row, residents: number, admins: number) {
    if (!(await this.confirm.ask('Habilitar usuarios extra', `${b.name}: ${residents} residente(s) y ${admins} administrador(es). Cobro SIMULADO de S/ ${(residents + admins) * 15} al mes.`, 'Habilitar y cobrar'))) return;
    this.send(`/residential/buildings/${b.idBuilding}/extras`, { residents, admins }, 'Usuarios extra habilitados');
  }
  private send(url: string, body: unknown, ok: string) {
    this.saving.set(true);
    this.api.post(url, body).subscribe({ next: () => { this.saving.set(false); this.toast.success(ok); this.load(); }, error: () => this.saving.set(false) });
  }
  async cancel(b: Row) {
    if (!(await this.confirm.ask('Quitar Premium', `${b.name} volverá al plan Gratis. No se borra ningún dato.`, 'Quitar', true))) return;
    this.api.delete(`/residential/buildings/${b.idBuilding}/subscription`).subscribe(() => { this.toast.success('Premium retirado'); this.load(); });
  }
  async toggle(u: User) {
    const off = u.status !== 'INACTIVE';
    if (off && !(await this.confirm.ask('Suspender cuenta', `${u.fullName} no podrá iniciar sesión.`, 'Suspender', true))) return;
    this.api.patch(`/users/${u.id}/status`, {}, { active: !off }).subscribe(() => this.load());
  }

  train() {
    this.api.post('/reports/forecast/model/train', {}, { synthetic: false }).subscribe({
      next: () => {
        this.training.set(true);
        this.poll = setInterval(() => this.api.get<{ status: string; error?: string }>('/reports/forecast/model/train/status').subscribe(s => {
          if (s.status === 'running') return;
          clearInterval(this.poll); this.training.set(false);
          if (s.status === 'done') this.toast.success('Modelo entrenado'); else this.toast.error(s.error ?? 'El entrenamiento falló');
        }), 3000);
      },
      error: (e: HttpErrorResponse) => this.toast.error(e.error?.message ?? 'No se pudo entrenar')
    });
  }
}
