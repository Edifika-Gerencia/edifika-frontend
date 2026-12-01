import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../../../shared/services/api';
import { Auth } from '../../../auth/services/auth';
import { Ctx } from '../../../../core/services/context';
import { Confirm } from '../../../../shared/services/confirm';
import { Toast } from '../../../../shared/services/toast';
import { CommonArea, Reservation } from '../../model/reservation.model'
import { Fee } from '../../../finance/model/finance.model';
import { Modal } from '../../../../shared/components/ui/ui';
import { DmyPipe, MoneyPipe, today } from '../../../../shared/pipes/format';

const RS: Record<string, { t: string; c: string }> = { ACTIVE: { t: 'Confirmada', c: 'purple' }, COMPLETED: { t: 'Completada', c: 'grey' }, CANCELLED: { t: 'Cancelada', c: 'red' } };
const DOW = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function iconFor(name: string): string {
  const n = name.toLowerCase();
  if (/piscina|pool/.test(n)) return 'pool';
  if (/gim|gym/.test(n)) return 'fitness_center';
  if (/parrilla|bbq|asador/.test(n)) return 'outdoor_grill';
  if (/fiesta|party|sal[oó]n|evento/.test(n)) return 'celebration';
  if (/cancha|deport/.test(n)) return 'sports_soccer';
  if (/juego|infantil|kids/.test(n)) return 'toys';
  return 'deck';
}

import { ContextMenu, MenuItem } from '../../../../shared/services/context-menu';

@Component({
  selector: 'app-reservations',
  imports: [FormsModule, Modal, MoneyPipe, DmyPipe],
  template: `
    <div class="res-layout">
      <!-- Calendario -->
      <div class="card">
        <div class="cal-head">
          <div><h1 style="font-size:22px">Calendario de reservas</h1>
            <p class="muted">{{ monthLabel() }}@if (areaFilterName()) { · {{ areaFilterName() }} <button class="btn sm ghost" (click)="areaF.set(0)">quitar filtro</button> }</p></div>
          <div class="actions">
            <button class="btn primary" (click)="openRes('')" [disabled]="!activeAreas().length"><span class="material-icons">add</span> Nueva reserva</button>
            <div class="cal-nav"><button (click)="shift(-1)" aria-label="Mes anterior"><span class="material-icons">chevron_left</span></button>
              <button class="today" (click)="goToday()">Hoy</button><button (click)="shift(1)" aria-label="Mes siguiente"><span class="material-icons">chevron_right</span></button></div>
          </div>
        </div>
        @if (loading()) { <div class="spinner"></div> } @else {
        <div class="cal-grid">
          @for (d of dow; track d) { <div class="cal-dow">{{ d }}</div> }
          @for (c of cells(); track c.date) {
            <div class="cal-cell" [class.out]="c.out" [class.today]="c.date === todayStr" (click)="openRes(c.date)">
              <span class="d">{{ c.day }}</span>
              @for (r of c.items.slice(0, 3); track r.id) {
                <button class="chip" [class]="'chip ' + r.status" (click)="$event.stopPropagation(); detail.set(r)" (contextmenu)="cm.show($event, resMenu(r))" [title]="r.commonAreaName">{{ r.startTime.substring(0,5) }} {{ r.commonAreaName }}</button>
              }
              @if (c.items.length > 3) { <span class="small muted" style="padding-left:4px">+{{ c.items.length - 3 }} más</span> }
            </div>
          }
        </div> }
        <div class="cal-legend"><span><i style="background:var(--primary)"></i>Confirmada</span><span><i style="background:#6b5d6b"></i>Completada</span><span><i style="background:#b42318"></i>Cancelada</span></div>
      </div>

      <!-- Áreas comunes -->
      <div>
        <div class="hero-card"><h2>{{ auth.isAdmin() ? 'Gestionar áreas' : 'Áreas comunes' }}</h2>
          <p>{{ auth.isAdmin() ? 'Configura reglas y disponibilidad de las áreas comunes.' : 'Reserva las áreas comunes de tu edificio sin cruces de horario.' }}</p></div>
        @for (a of areas(); track a.id) {
          <div class="card area-card" [style.opacity]="a.active ? 1 : .7" (contextmenu)="cm.show($event, areaMenu(a))">
            <div class="area-top">
              <span class="area-ico"><span class="material-icons">{{ icon(a.name) }}</span></span>
              <div style="flex:1;min-width:0"><strong style="font-size:16px">{{ a.name }}</strong>
                <div class="mono-caps">Aforo {{ a.capacity }} · {{ a.openTime.substring(0,5) }}–{{ a.closeTime.substring(0,5) }}</div></div>
              @if (auth.isAdmin()) { <label class="switch" [title]="a.active ? 'Activa' : 'Inactiva'"><input type="checkbox" [checked]="a.active" (change)="toggle(a)" /><span></span></label> }
            </div>
            <div class="mono-caps" style="margin-bottom:12px">{{ a.price > 0 ? (a.price | money) + ' / hora' : 'Uso gratuito' }}@if (a.penaltyAmount > 0) { · Penalidad {{ a.penaltyAmount | money }} }</div>
            <div class="area-actions">
              @if (auth.isAdmin()) { <button class="btn" (click)="editArea(a)">Editar reglas</button> }
              @else { <button class="btn" (click)="openRes('', a.id)" [disabled]="!a.active">Reservar</button> }
              <button class="btn icon" (click)="areaF.set(areaF() === a.id ? 0 : a.id)" [title]="areaF() === a.id ? 'Quitar filtro' : 'Ver solo las reservas de esta área'"><span class="material-icons">{{ areaF() === a.id ? 'filter_alt_off' : 'history' }}</span></button>
            </div>
          </div>
        } @empty { <div class="card card-pad muted">{{ auth.isAdmin() ? 'Aún no hay áreas comunes.' : 'El edificio no tiene áreas comunes habilitadas.' }}</div> }
        @if (auth.isAdmin()) { <button class="card card-pad" style="border-style:dashed;cursor:pointer;color:var(--primary);font:inherit;width:100%" (click)="newArea()"><span class="material-icons">add_circle_outline</span><br>Nueva área común</button> }
      </div>
    </div>

    <!-- Detalle de reserva -->
    @if (detail(); as r) {
      <app-modal title="Detalles de la reserva" (closed)="detail.set(null)">
        <span class="badge" [class]="'badge ' + RS[r.status]?.c" style="margin-bottom:18px">{{ RS[r.status]?.t ?? r.status }}</span>
        <div class="kv" style="margin-top:14px">
          <div><div class="k">Residente</div><div class="v">{{ ctx.userName(r.userId) }}</div><div class="muted">{{ ctx.unitLabel(r.unitId) }}</div></div>
          <div><div class="k">Área común</div><div class="v">{{ r.commonAreaName }}</div></div>
          <div><div class="k">Fecha y horario</div><div class="v">{{ r.reservationDate | dmy }}</div><div class="v" style="font-size:15px">{{ r.startTime.substring(0,5) }} – {{ r.endTime.substring(0,5) }}</div></div>
          <div><div class="k">Costo total</div><div class="v">{{ r.price | money }}</div>@if (r.penaltyApplied) { <div class="err">+ penalidad {{ r.penaltyAmount | money }}</div> }</div>
          @if (auth.isAdmin()) { <div><div class="k">Morosidad</div>
            @if (debtOf(r.unitId) > 0) { <div class="v" style="color:var(--danger)"><span class="material-icons" style="font-size:18px">warning</span> Debe {{ debtOf(r.unitId) | money }}</div> }
            @else { <div class="v" style="color:var(--success)"><span class="material-icons" style="font-size:18px">check_circle</span> Sin adeudos</div> }</div> }
          @if (r.notes) { <div><div class="k">Notas</div><div class="v" style="font-size:14px;font-weight:500">{{ r.notes }}</div></div> }
        </div>
        <ng-container footer>
          @if (r.status === 'ACTIVE' && canCancel(r) && isFuture(r)) { <button class="btn" style="color:#b42318;border-color:#b42318" (click)="cancel(r)">Cancelar reserva</button> }
          <button class="btn primary" (click)="detail.set(null)">Cerrar</button>
        </ng-container>
      </app-modal>
    }

    <!-- Nueva reserva -->
    @if (rForm(); as f) {
      <app-modal title="Nueva reserva" (closed)="rForm.set(null)">
        <form id="rf" (ngSubmit)="saveRes()" novalidate>
          <div class="form-grid">
            <div class="field full"><label>Área común</label><select class="input" name="a" [(ngModel)]="f.areaId" (ngModelChange)="loadSlots()"><option [ngValue]="0">Selecciona…</option>@for (a of activeAreas(); track a.id) { <option [ngValue]="a.id">{{ a.name }}</option> }</select>@if (tried() && !f.areaId) { <span class="err">Selecciona el área.</span> }</div>
            <div class="field"><label>Departamento</label><select class="input" name="u" [(ngModel)]="f.unitId"><option [ngValue]="0">Selecciona…</option>@for (u of unitOptions(); track u.id) { <option [ngValue]="u.id">{{ u.label }}</option> }</select>@if (tried() && !f.unitId) { <span class="err">Selecciona el departamento.</span> }</div>
            <div class="field"><label>Fecha</label><input class="input" name="d" type="date" [min]="todayStr" [(ngModel)]="f.date" (ngModelChange)="loadSlots()" /></div>
            <div class="field"><label>Hora inicio</label><input class="input" name="s" type="time" [(ngModel)]="f.start" /></div>
            <div class="field"><label>Hora fin</label><input class="input" name="e" type="time" [(ngModel)]="f.end" /></div>
          </div>
          @if (tried() && err()) { <div class="alert error"><span class="material-icons">error</span>{{ err() }}</div> }
          @if (area(); as a) {
            <div class="alert info"><span class="material-icons">info</span><div>Horario: {{ a.openTime.substring(0,5) }}–{{ a.closeTime.substring(0,5) }} · máx. {{ a.maxHours }} h.
              @if (cost() !== null) { <br>Costo estimado: <strong>{{ cost() | money }}</strong> }
              <br>@if (slots().length) { Ocupado ese día: @for (s of slots(); track s.startTime) { <span class="badge red" style="margin-right:4px">{{ s.startTime.substring(0,5) }}–{{ s.endTime.substring(0,5) }}</span> } } @else { Sin reservas ese día. }</div></div>
          }
          <div class="field"><label>Notas <span class="muted">(opcional)</span></label><input class="input" name="n" [(ngModel)]="f.notes" maxlength="300" /></div>
        </form>
        <ng-container footer><button class="btn" (click)="rForm.set(null)">Cancelar</button><button class="btn primary" type="submit" form="rf" [disabled]="saving()">Reservar</button></ng-container>
      </app-modal>
    }

    <!-- Editar área -->
    @if (aForm(); as f) {
      <app-modal [title]="f.id ? 'Editar área: ' + f.name : 'Nueva área común'" (closed)="aForm.set(null)">
        <form id="af" (ngSubmit)="saveArea()" novalidate><div class="form-grid">
          <div class="field full"><label>Nombre del área</label><input class="input" name="n" [(ngModel)]="f.name" maxlength="80" />@if (tried() && !f.name.trim()) { <span class="err">Requerido.</span> }</div>
          <div class="field"><label>Capacidad</label><input class="input" name="c" type="number" min="1" [(ngModel)]="f.capacity" /></div>
          <div class="field"><label>Tarifa por hora (S/)</label><input class="input" name="p" type="number" step="0.01" min="0" [(ngModel)]="f.price" /></div>
          <div class="field"><label>Hora de apertura</label><input class="input" name="o" type="time" [(ngModel)]="f.openTime" /></div>
          <div class="field"><label>Hora de cierre</label><input class="input" name="cl" type="time" [(ngModel)]="f.closeTime" />@if (tried() && f.closeTime <= f.openTime) { <span class="err">Debe ser posterior a la apertura.</span> }</div>
          <div class="field"><label>Máx. horas por reserva</label><input class="input" name="mh" type="number" min="1" max="24" [(ngModel)]="f.maxHours" /></div>
          <div class="field"><label>Penalidad por cancelación tardía (S/)</label><input class="input" name="pe" type="number" step="0.01" min="0" [(ngModel)]="f.penaltyAmount" /></div>
          <div class="field full"><label>Reglas y descripción</label><textarea class="input" rows="4" name="d" [(ngModel)]="f.description" maxlength="500"></textarea></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;background:#faf7fa;border-radius:10px;padding:14px 16px">
          <div><strong>Estado</strong><div class="small muted">Activa o inactiva (en mantenimiento)</div></div>
          <label class="switch"><input type="checkbox" name="act" [(ngModel)]="f.active" /><span></span></label></div></form>
        <ng-container footer><button class="btn" (click)="aForm.set(null)">Cancelar</button><button class="btn primary" type="submit" form="af" [disabled]="saving()">Guardar cambios</button></ng-container>
      </app-modal>
    }`
})
export class Reservations {
  auth = inject(Auth); ctx = inject(Ctx);
  private api = inject(Api); private toast = inject(Toast); private confirm = inject(Confirm);
  RS = RS; dow = DOW; todayStr = today();
  month = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  areas = signal<CommonArea[]>([]); list = signal<Reservation[]>([]); fees = signal<Fee[]>([]);
  slots = signal<{ startTime: string; endTime: string }[]>([]);
  loading = signal(true); saving = signal(false); tried = signal(false);
  areaF = signal(0); detail = signal<Reservation | null>(null);
  rForm = signal<{ areaId: number; unitId: number; date: string; start: string; end: string; notes: string } | null>(null);
  aForm = signal<{ id: number | null; name: string; description: string; capacity: number; maxHours: number; openTime: string; closeTime: string; price: number; penaltyAmount: number; active: boolean } | null>(null);

  activeAreas = computed(() => this.areas().filter(a => a.active));
  areaFilterName = computed(() => this.areas().find(a => a.id === this.areaF())?.name ?? '');
  monthLabel = computed(() => { const t = this.month().toLocaleDateString('es-PE', { month: 'long', year: 'numeric' }).replace(' de ', ' '); return t.charAt(0).toUpperCase() + t.slice(1); });
  cells = computed(() => {
    const m = this.month();
    const start = new Date(m.getFullYear(), m.getMonth(), 1 - m.getDay());
    const filtered = this.list().filter(r => !this.areaF() || r.commonAreaId === this.areaF());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const date = iso(d);
      return { date, day: d.getDate(), out: d.getMonth() !== m.getMonth(), items: filtered.filter(r => r.reservationDate === date).sort((a, b) => a.startTime.localeCompare(b.startTime)) };
    });
  });
  unitOptions = computed(() => {
    if (this.auth.isAdmin()) return this.ctx.activeUnits().map(u => ({ id: u.idUnit, label: `Depto. ${u.unitNumber}` }));
    return this.ctx.myUnits().filter(u => u.idBuilding === this.ctx.buildingId()).map(u => ({ id: u.idUnit, label: `Depto. ${u.unitNumber}` }));
  });

  constructor() { effect(() => { const b = this.ctx.buildingId(); if (b) untracked(() => this.load()); }); }

  icon(n: string) { return iconFor(n); }
  shift(n: number) { const m = this.month(); this.month.set(new Date(m.getFullYear(), m.getMonth() + n, 1)); }
  goToday() { const n = new Date(); this.month.set(new Date(n.getFullYear(), n.getMonth(), 1)); }
  private minutes(t: string) { const [h, m] = t.split(':').map(Number); return h * 60 + m; }
  area() { return this.areas().find(a => a.id === this.rForm()?.areaId) ?? null; }
  cost() {
    const f = this.rForm(), a = this.area();
    if (!f || !a || !f.start || !f.end) return null;
    const m = this.minutes(f.end) - this.minutes(f.start);
    return m > 0 ? a.price * m / 60 : null;
  }
  debtOf(unitId: number) { return this.fees().filter(f => f.unitId === unitId && f.overdue).reduce((s, f) => s + f.balance, 0); }
  canCancel(r: Reservation) { return this.auth.isAdmin() || r.userId === this.auth.userId(); }
  isFuture(r: Reservation) { return new Date(`${r.reservationDate}T${r.startTime}`).getTime() > Date.now(); }

  load() {
    this.loading.set(true);
    const b = this.ctx.buildingId();
    this.api.get<CommonArea[]>('/common-areas', { buildingId: b }).subscribe(a => this.areas.set(a));
    this.api.get<Reservation[]>('/reservations', { buildingId: b }).subscribe({ next: r => { this.list.set(r.filter(x => x.buildingId === b)); this.loading.set(false); }, error: () => this.loading.set(false) });
    if (this.auth.isAdmin()) this.api.get<Fee[]>('/payments/fees', { buildingId: b }).subscribe(f => this.fees.set(f));
  }

  // ---- reservas
  openRes(date: string, areaId = 0) {
    if (date && date < this.todayStr) return;
    if (!this.activeAreas().length) return;
    this.tried.set(false); this.slots.set([]);
    const units = this.unitOptions();
    this.rForm.set({ areaId: areaId || (this.areaF() || 0), unitId: units.length === 1 ? units[0].id : 0, date: date || today(), start: '', end: '', notes: '' });
    this.loadSlots();
  }
  loadSlots() {
    const f = this.rForm();
    if (f?.areaId && f.date) this.api.get<{ startTime: string; endTime: string }[]>(`/common-areas/${f.areaId}/availability`, { date: f.date }).subscribe(s => this.slots.set(s));
  }
  err(): string {
    const f = this.rForm(), a = this.area();
    if (!f || !a) return '';
    if (!f.start || !f.end) return 'Indica la hora de inicio y fin.';
    const s = this.minutes(f.start), e = this.minutes(f.end);
    if (e <= s) return 'La hora fin debe ser posterior al inicio.';
    if (s < this.minutes(a.openTime.substring(0, 5)) || e > this.minutes(a.closeTime.substring(0, 5))) return 'El horario está fuera del horario de atención del área.';
    if (e - s > a.maxHours * 60) return `La reserva no puede superar ${a.maxHours} hora(s).`;
    if (f.date === today() && s <= new Date().getHours() * 60 + new Date().getMinutes()) return 'La hora de inicio ya pasó.';
    if (this.slots().some(x => s < this.minutes(x.endTime.substring(0, 5)) && e > this.minutes(x.startTime.substring(0, 5)))) return 'El horario se superpone con otra reserva.';
    return '';
  }
  saveRes() {
    this.tried.set(true);
    const f = this.rForm()!;
    if (!f.areaId || !f.unitId || this.err()) return;
    this.saving.set(true);
    this.api.post('/reservations', { commonAreaId: f.areaId, unitId: f.unitId, reservationDate: f.date, startTime: f.start, endTime: f.end, notes: f.notes.trim() || null })
      .subscribe({ next: () => { this.saving.set(false); this.rForm.set(null); this.toast.success('Reserva confirmada'); this.load(); }, error: () => { this.saving.set(false); this.loadSlots(); } });
  }
  async cancel(r: Reservation) {
    const hours = (new Date(`${r.reservationDate}T${r.startTime}`).getTime() - Date.now()) / 3600000;
    if (!(await this.confirm.ask('Cancelar reserva', hours < 24 ? 'Faltan menos de 24 horas: se aplicará la penalidad del área.' : 'La reserva quedará cancelada y el horario se liberará.', 'Cancelar reserva', true))) return;
    this.api.put(`/reservations/${r.id}/cancel`).subscribe(() => { this.toast.success('Reserva cancelada'); this.detail.set(null); this.load(); });
  }

  // ---- áreas
  newArea() { this.tried.set(false); this.aForm.set({ id: null, name: '', description: '', capacity: 20, maxHours: 4, openTime: '08:00', closeTime: '22:00', price: 0, penaltyAmount: 0, active: true }); }
  editArea(a: CommonArea) { this.tried.set(false); this.aForm.set({ id: a.id, name: a.name, description: a.description ?? '', capacity: a.capacity, maxHours: a.maxHours, openTime: a.openTime.substring(0, 5), closeTime: a.closeTime.substring(0, 5), price: a.price, penaltyAmount: a.penaltyAmount, active: a.active }); }
  private body(f: { name: string; description: string; capacity: number; maxHours: number; openTime: string; closeTime: string; price: number; penaltyAmount: number; active: boolean }) {
    return { buildingId: this.ctx.buildingId(), name: f.name.trim(), description: f.description.trim() || null, capacity: f.capacity, openTime: f.openTime, closeTime: f.closeTime, maxHours: f.maxHours, price: f.price || 0, penaltyAmount: f.penaltyAmount || 0, active: f.active };
  }
  saveArea() {
    this.tried.set(true);
    const f = this.aForm()!;
    if (!f.name.trim() || f.closeTime <= f.openTime || !(f.capacity >= 1) || !(f.maxHours >= 1)) return;
    this.saving.set(true);
    const req = f.id ? this.api.put(`/common-areas/${f.id}`, this.body(f)) : this.api.post('/common-areas', this.body(f));
    req.subscribe({ next: () => { this.saving.set(false); this.aForm.set(null); this.toast.success('Área guardada'); this.load(); }, error: () => this.saving.set(false) });
  }
  toggle(a: CommonArea) {
    const f = { name: a.name, description: a.description ?? '', capacity: a.capacity, maxHours: a.maxHours, openTime: a.openTime.substring(0, 5), closeTime: a.closeTime.substring(0, 5), price: a.price, penaltyAmount: a.penaltyAmount, active: !a.active };
    this.api.put(`/common-areas/${a.id}`, this.body(f)).subscribe({ next: () => { this.toast.success(f.active ? 'Área activada' : 'Área desactivada'); this.load(); }, error: () => this.load() });
  }

  cm = inject(ContextMenu);
  resMenu(r: Reservation): MenuItem[] {
    return [
      { label: 'Ver detalle', icon: 'visibility', run: () => this.detail.set(r) },
      ...(r.status === 'ACTIVE' && this.canCancel(r) && this.isFuture(r) ? [{ label: 'Cancelar reserva', icon: 'event_busy', danger: true, run: () => this.cancel(r) }] : [])
    ];
  }
  areaMenu(a: CommonArea): MenuItem[] {
    return [
      ...(this.auth.isAdmin() ? [{ label: 'Editar reglas', icon: 'edit', run: () => this.editArea(a) }, { label: a.active ? 'Desactivar área' : 'Activar área', icon: 'power_settings_new', run: () => this.toggle(a) }]
        : (a.active ? [{ label: 'Reservar esta área', icon: 'event_available', run: () => this.openRes('', a.id) }] : [])),
      { label: this.areaF() === a.id ? 'Quitar filtro' : 'Ver solo sus reservas', icon: 'filter_alt', run: () => this.areaF.set(this.areaF() === a.id ? 0 : a.id) }
    ];
  }
}
