import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../../../shared/services/api';
import { Auth } from '../../../auth/services/auth';
import { Ctx } from '../../../../core/services/context';
import { Toast } from '../../../../shared/services/toast';
import { WaterReading, WaterTariff } from '../../model/finance.model';
import { Empty, Modal } from '../../../../shared/components/ui/ui';
import { MoneyPipe, PeriodPipe, currentPeriod, periodOptions } from '../../../../shared/pipes/format';

@Component({
  selector: 'app-water',
  imports: [FormsModule, Modal, Empty, MoneyPipe, PeriodPipe],
  template: `
    <div class="page-head"><div><h1>{{ auth.isAdmin() ? 'Consumo de agua' : 'Mi consumo de agua' }}</h1><p>Consumo = lectura actual − lectura anterior. Se general cobro de agua automáticamente.</p></div>
      @if (auth.isAdmin()) { <div class="actions"><button class="btn" (click)="openTariff()"><span class="material-icons">tune</span> Tarifa</button><button class="btn primary" (click)="openReading()"><span class="material-icons">add</span> Registrar lectura</button></div> }</div>
    @if (tariff(); as t) { <div class="alert info"><span class="material-icons">info</span>Tarifa vigente: <strong>{{ t.pricePerM3 | money }} por m³</strong> + cargo fijo <strong>{{ t.fixedCharge | money }}</strong>.</div> }
    @else if (auth.isAdmin()) { <div class="alert warn"><span class="material-icons">warning</span>Configura la tarifa del edificio antes de registrar lecturas.</div> }
    <div class="card">
      <div class="toolbar">
        <select class="input" [ngModel]="period()" (ngModelChange)="period.set($event)"><option value="">Todos los periodos</option>@for (p of periods; track p) { <option [value]="p">{{ p | period }}</option> }</select>
        @if (auth.isAdmin()) { <select class="input" [ngModel]="unit()" (ngModelChange)="unit.set($event)"><option [ngValue]="0">Todos los deptos.</option>@for (u of ctx.units(); track u.idUnit) { <option [ngValue]="u.idUnit">Depto. {{ u.unitNumber }}</option> }</select> }
      </div>
      @if (loading()) { <div class="spinner"></div> } @else if (!filtered().length) { <app-empty icon="water_drop" text="No hay lecturas registradas." /> } @else {
      <div class="table-wrap"><table class="table"><thead><tr><th>Periodo</th><th>Depto.</th><th class="right">Anterior</th><th class="right">Actual</th><th class="right">Consumo</th><th class="right">Importe</th></tr></thead>
        <tbody>@for (r of filtered(); track r.id) {
          <tr><td>{{ r.period | period }}</td><td><strong>{{ ctx.unitLabel(r.unitId) }}</strong></td><td class="right mono">{{ r.previousReading }}</td><td class="right mono">{{ r.currentReading }}</td>
            <td class="right mono"><strong>{{ r.consumption }} m³</strong></td><td class="right mono">{{ r.amount | money }}</td></tr>}</tbody></table></div>
      <div class="table-foot"><span>{{ filtered().length }} lectura(s)</span><strong>Consumo total: {{ totalM3() }} m³ · {{ totalAmount() | money }}</strong></div> }
    </div>

    @if (rForm(); as f) {
      <app-modal title="Registrar lectura de agua" (closed)="rForm.set(null)">
        <form id="rf" (ngSubmit)="saveReading()" novalidate>
          <div class="form-grid">
            <div class="field"><label>Departamento</label><select class="input" name="u" [(ngModel)]="f.unitId" (ngModelChange)="onUnit($event)"><option [ngValue]="0">Selecciona…</option>@for (u of ctx.activeUnits(); track u.idUnit) { <option [ngValue]="u.idUnit">Depto. {{ u.unitNumber }}</option> }</select>@if (tried() && !f.unitId) { <span class="err">Selecciona el departamento.</span> }</div>
            <div class="field"><label>Periodo</label><select class="input" name="p" [(ngModel)]="f.period">@for (p of periods; track p) { <option [value]="p">{{ p | period }}</option> }</select></div>
            <div class="field"><label>Lectura anterior (m³)</label>
              <input class="input" name="pr" type="number" step="0.001" min="0" [(ngModel)]="f.previous" [disabled]="hasPrev()" />
              <span class="hint">{{ hasPrev() ? 'Tomada de la última lectura registrada.' : 'Primera lectura del departamento: ingrésala (0 si es nuevo).' }}</span></div>
            <div class="field"><label>Lectura actual (m³)</label><input class="input" name="cu" type="number" step="0.001" min="0" [(ngModel)]="f.current" />
              @if (tried() && (f.current === null || f.current < (f.previous ?? 0))) { <span class="err">Debe ser mayor o igual a la anterior.</span> }</div>
          </div>
          @if (preview(); as p) { <div class="alert info"><span class="material-icons">calculate</span>Consumo: <strong>{{ p.m3 }} m³</strong> → Importe estimado: <strong>{{ p.amount | money }}</strong></div> }
        </form>
        <ng-container footer><button class="btn" (click)="rForm.set(null)">Cancelar</button><button class="btn primary" type="submit" form="rf" [disabled]="saving()">Registrar</button></ng-container>
      </app-modal>
    }
    @if (tForm(); as t) {
      <app-modal title="Tarifa de agua del edificio" (closed)="tForm.set(null)">
        <form id="tf" (ngSubmit)="saveTariff()" novalidate>
          <div class="form-grid">
            <div class="field"><label>Precio por m³ (S/)</label><input class="input" name="pm" type="number" step="0.0001" min="0.0001" [(ngModel)]="t.price" />@if (tried() && !(t.price && t.price > 0)) { <span class="err">Debe ser mayor a 0.</span> }</div>
            <div class="field"><label>Cargo fijo mensual (S/)</label><input class="input" name="fx" type="number" step="0.01" min="0" [(ngModel)]="t.fixed" /></div>
          </div>
        </form>
        <ng-container footer><button class="btn" (click)="tForm.set(null)">Cancelar</button><button class="btn primary" type="submit" form="tf" [disabled]="saving()">Guardar</button></ng-container>
      </app-modal>
    }`
})
export class Water {
  auth = inject(Auth); ctx = inject(Ctx);
  private api = inject(Api); private toast = inject(Toast);
  periods = periodOptions(24, 0);
  all = signal<WaterReading[]>([]); tariff = signal<WaterTariff | null>(null);
  loading = signal(true); saving = signal(false); tried = signal(false); hasPrev = signal(false);
  period = signal(''); unit = signal(0);
  rForm = signal<{ unitId: number; period: string; previous: number | null; current: number | null } | null>(null);
  tForm = signal<{ price: number | null; fixed: number | null } | null>(null);

  filtered = computed(() => this.all().filter(r => (!this.period() || r.period === this.period()) && (!this.unit() || r.unitId === this.unit())));
  totalM3 = computed(() => Math.round(this.filtered().reduce((s, r) => s + r.consumption, 0) * 1000) / 1000);
  totalAmount = computed(() => this.filtered().reduce((s, r) => s + r.amount, 0));
  preview() {
    const f = this.rForm(), t = this.tariff();
    if (!f || !t || f.current === null || f.current < (f.previous ?? 0)) return null;
    const m3 = Math.round((f.current - (f.previous ?? 0)) * 1000) / 1000;
    return { m3, amount: m3 * t.pricePerM3 + t.fixedCharge };
  }

  constructor() { effect(() => { const b = this.ctx.buildingId(); if (b) untracked(() => this.load()); }); }

  load() {
    this.loading.set(true);
    const b = this.ctx.buildingId();
    this.api.get<WaterReading[]>('/payments/water/readings', { buildingId: b }).subscribe({ next: r => { this.all.set(r); this.loading.set(false); }, error: () => this.loading.set(false) });
    this.api.get<WaterTariff>(`/payments/water/tariffs/${b}`).subscribe({ next: t => this.tariff.set(t ?? null), error: () => this.tariff.set(null) });
  }
  openTariff() { this.tried.set(false); this.tForm.set({ price: this.tariff()?.pricePerM3 ?? null, fixed: this.tariff()?.fixedCharge ?? 0 }); }
  saveTariff() {
    this.tried.set(true);
    const f = this.tForm()!;
    if (!(f.price && f.price > 0)) return;
    this.saving.set(true);
    this.api.put('/payments/water/tariffs', { buildingId: this.ctx.buildingId(), pricePerM3: f.price, fixedCharge: f.fixed ?? 0 })
      .subscribe({ next: () => { this.saving.set(false); this.tForm.set(null); this.toast.success('Tarifa guardada'); this.load(); }, error: () => this.saving.set(false) });
  }
  openReading() { this.tried.set(false); this.hasPrev.set(false); this.rForm.set({ unitId: 0, period: currentPeriod(), previous: null, current: null }); }
  onUnit(id: number) {
    const f = this.rForm(); if (!f || !id) return;
    this.api.get<{ previousReading: number | null }>('/payments/water/readings/last', { unitId: id }).subscribe(r => {
      this.hasPrev.set(r.previousReading !== null);
      this.rForm.update(x => x ? { ...x, previous: r.previousReading ?? 0 } : x);
    });
  }
  saveReading() {
    this.tried.set(true);
    const f = this.rForm()!;
    if (!f.unitId || f.current === null || f.current < (f.previous ?? 0)) return;
    this.saving.set(true);
    this.api.post('/payments/water/readings', { unitId: f.unitId, period: f.period, previousReading: this.hasPrev() ? null : (f.previous ?? 0), currentReading: f.current })
      .subscribe({ next: () => { this.saving.set(false); this.rForm.set(null); this.toast.success('Lectura registrada y cobro de agua generado'); this.load(); }, error: () => this.saving.set(false) });
  }
}
