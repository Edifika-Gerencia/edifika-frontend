import { Component, computed, effect, inject, OnDestroy, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Api } from '../../../../shared/services/api';
import { Auth } from '../../../auth/services/auth';
import { Ctx } from '../../../../core/services/context';
import { Toast } from '../../../../shared/services/toast';
import { Confirm } from '../../../../shared/services/confirm';
import { Empty } from '../../../../shared/components/ui/ui';
import { CATEGORIES, MoneyPipe, PeriodPipe } from '../../../../shared/pipes/format';
import { Expense } from '../../../finance/model/finance.model';
import { categoryShares } from '../../model/split';
import { Prediction, TrainStatus } from '../../model/forecast.model';

const W = 860, H = 300, PL = 64, PR = 38, PT = 18, PB = 38;

@Component({
  selector: 'app-forecast',
  imports: [FormsModule, Empty, MoneyPipe, PeriodPipe],
  template: `
    <div class="page-head">
      <div><h1>Proyección de gastos con IA</h1><p>Estimación de gastos recurrentes de {{ ctx.building()?.name }} a partir de su historial, con una red neuronal LSTM.</p></div>
      <div class="actions">
        <select class="input" style="width:auto" [ngModel]="horizon()" (ngModelChange)="horizon.set(+$event); load()" title="Meses a proyectar">
          @for (h of [1, 2, 3, 4, 5, 6]; track h) { <option [value]="h">{{ h }} {{ h === 1 ? 'mes' : 'meses' }}</option> }
        </select>
        <button class="btn" (click)="demoMode() ? exitDemo() : showDemo()"><span class="material-icons">{{ demoMode() ? 'arrow_back' : 'science' }}</span> {{ demoMode() ? 'Volver a mi edificio' : 'Ver demostración' }}</button>
        @if (auth.isSuperAdmin()) { <button class="btn primary" (click)="retrain()" [disabled]="training()"><span class="material-icons">model_training</span> {{ training() ? 'Entrenando…' : 'Reentrenar modelo' }}</button> }
      </div>
    </div>

    @if (loading()) { <div class="spinner"></div> }
    @else if (p(); as d) {
      <div class="alert info"><span class="material-icons">info</span><span>{{ d.disclaimer }}</span></div>
      @for (w of d.warnings; track w) { <div class="alert warn"><span class="material-icons">warning_amber</span><span>{{ w }}</span></div> }

      <div class="grid c3" style="margin-bottom:16px">
        <div class="card stat"><div class="icon"><span class="material-icons">trending_up</span></div><div><div class="label">Próximo mes estimado ({{ d.forecast[0].period | period }})</div><div class="value mono">{{ d.forecast[0].predictedExpense | money }}</div><div class="sub muted">Rango probable {{ d.forecast[0].lower | money }} – {{ d.forecast[0].upper | money }}</div></div></div>
        <div class="card stat"><div class="icon"><span class="material-icons">history</span></div><div><div class="label">Último mes real ({{ last().period | period }})</div><div class="value mono">{{ last().amount | money }}</div><div class="sub" [class.down]="change() > 0" [class.up]="change() < 0">{{ change() > 0 ? '▲' : change() < 0 ? '▼' : '' }} {{ abs(change()) }}% la estimación frente al último mes</div></div></div>
        <div class="card stat"><div class="icon"><span class="material-icons">savings</span></div><div><div class="label">Total proyectado ({{ d.forecast.length }} {{ d.forecast.length === 1 ? 'mes' : 'meses' }})</div><div class="value mono">{{ total() | money }}</div><div class="sub muted">Útil para el presupuesto</div></div></div>
      </div>

      <div class="card" style="margin-bottom:16px">
        <div class="card-head"><h2 style="font-size:18px">Gastos reales vs. estimados</h2>
          <div class="legend"><span><i style="background:var(--primary)"></i>Real</span><span><i style="background:#f59e0b"></i>Estimado (IA)</span><span><i style="background:#fde7c2"></i>Rango probable</span></div></div>
        <div class="card-pad">
          <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" style="width:100%;height:auto;display:block" role="img" aria-label="Gráfico de gastos reales y proyectados">
            @for (t of yTicks(); track t.v) {
              <line [attr.x1]="PL" [attr.x2]="W - PR" [attr.y1]="t.y" [attr.y2]="t.y" stroke="#eee6ec" />
              <text [attr.x]="PL - 8" [attr.y]="t.y + 4" text-anchor="end" font-size="11" fill="#847280">{{ t.label }}</text>
            }
            <rect [attr.x]="divX()" [attr.y]="PT" [attr.width]="W - PR - divX()" [attr.height]="H - PT - PB" fill="#fff8ec" />
            <polygon [attr.points]="band()" fill="#fde7c2" opacity=".7" />
            <polyline [attr.points]="histLine()" fill="none" stroke="#8B088F" stroke-width="2.6" stroke-linejoin="round" />
            <polyline [attr.points]="fcLine()" fill="none" stroke="#f59e0b" stroke-width="2.6" stroke-dasharray="7 5" stroke-linejoin="round" />
            @for (pt of histPts(); track pt.label) {
              <circle [attr.cx]="pt.x" [attr.cy]="pt.y" r="3.4" fill="#8B088F"><title>{{ pt.label }} · real · {{ pt.value | money }}</title></circle>
            }
            @for (pt of fcPts(); track pt.label) {
              <circle [attr.cx]="pt.x" [attr.cy]="pt.y" r="4.4" fill="#fff" stroke="#f59e0b" stroke-width="2.4"><title>{{ pt.label }} · estimado · {{ pt.value | money }}</title></circle>
            }
            @for (x of xTicks(); track x.label) {
              <text [attr.x]="x.x" [attr.y]="H - 14" text-anchor="middle" font-size="11" fill="#847280">{{ x.label }}</text>
            }
          </svg>
          <p class="mono-caps" style="margin-top:6px">Datos reales hasta {{ d.dataUpToPeriod | period }} · la zona sombreada es la proyección</p>
        </div>
      </div>

      @if (!d.demo && shares().length) {
        <div class="card" style="margin-bottom:16px">
          <div class="card-head"><h2 style="font-size:18px">¿En qué se gastará? (aproximado)</h2></div>
          <div class="table-wrap"><table class="table"><thead><tr><th>Categoría</th><th class="right">Peso</th>@for (f of d.forecast; track f.period) { <th class="right">{{ f.period | period }}</th> }<th class="right">Total</th></tr></thead>
            <tbody>@for (c of shares(); track c.category) {
              <tr><td>{{ CATS[c.category] ?? c.category }}</td><td class="right">{{ percent(c.share) }}%</td>@for (f of d.forecast; track f.period) { <td class="right mono">{{ f.predictedExpense * c.share | money }}</td> }<td class="right mono"><strong>{{ total() * c.share | money }}</strong></td></tr> }</tbody></table></div>
          <div class="card-pad small muted">La IA predice el total de cada mes; el reparto por categoría sigue cómo se gastó en los últimos 12 meses con datos. Es una guía, no una predicción por categoría.</div>
        </div>
      }

      <div class="grid c2">
        <div class="card"><div class="card-head"><h2 style="font-size:18px">Proyección por mes</h2></div>
          <div class="table-wrap"><table class="table"><thead><tr><th>Periodo</th><th class="right">Estimado</th><th class="right">Mínimo probable</th><th class="right">Máximo probable</th></tr></thead>
            <tbody>@for (f of d.forecast; track f.period) { <tr><td>{{ f.period | period }}</td><td class="right mono"><strong>{{ f.predictedExpense | money }}</strong></td><td class="right mono">{{ f.lower | money }}</td><td class="right mono">{{ f.upper | money }}</td></tr> }</tbody></table></div></div>

        <div class="card"><div class="card-head"><h2 style="font-size:18px">Calidad del modelo</h2>
            @if (d.metrics.improves_on_best_baseline) { <span class="badge green">Supera a la referencia</span> } @else { <span class="badge grey">No supera a la referencia</span> }</div>
          <div class="table-wrap"><table class="table"><thead><tr><th>Modelo</th><th class="right"><abbr title="Error promedio: cuántos soles se equivoca el modelo, en promedio, por cada mes. Cuanto más bajo, mejor." style="cursor:help">MAE</abbr></th><th class="right"><abbr title="Parecido al MAE, pero castiga más las equivocaciones grandes. Cuanto más bajo, mejor. Si es mucho mayor que el MAE, hubo meses con errores fuertes." style="cursor:help">RMSE</abbr></th><th class="right"><abbr title="Qué tanto explica el modelo las subidas y bajadas del gasto. 1 es perfecto; 0 equivale a usar siempre el promedio; negativo es peor que el promedio. Cuanto más alto, mejor." style="cursor:help">R²</abbr></th></tr></thead>
            <tbody>
              <tr><td><strong>LSTM</strong></td><td class="right mono">{{ d.metrics.lstm.mae | money }}</td><td class="right mono">{{ d.metrics.lstm.rmse | money }}</td><td class="right mono">{{ r2(d.metrics.lstm.r2) }}</td></tr>
              <tr><td class="muted">Último valor observado</td><td class="right mono">{{ d.metrics.baselines.last_value.mae | money }}</td><td class="right mono">{{ d.metrics.baselines.last_value.rmse | money }}</td><td class="right mono">{{ r2(d.metrics.baselines.last_value.r2) }}</td></tr>
              <tr><td class="muted">Promedio de 12 meses</td><td class="right mono">{{ d.metrics.baselines.moving_average_12.mae | money }}</td><td class="right mono">{{ d.metrics.baselines.moving_average_12.rmse | money }}</td><td class="right mono">{{ r2(d.metrics.baselines.moving_average_12.r2) }}</td></tr>
              <tr><td class="muted">Mismo mes del año anterior</td><td class="right mono">{{ d.metrics.baselines.seasonal_naive.mae | money }}</td><td class="right mono">{{ d.metrics.baselines.seasonal_naive.rmse | money }}</td><td class="right mono">{{ r2(d.metrics.baselines.seasonal_naive.r2) }}</td></tr>
            </tbody></table></div>
          <div class="card-pad small muted">Error medido sobre el 30 % más reciente del historial de entrenamiento (valores en {{ d.currency }}). Modelo entrenado el {{ trained(d.modelTrainedAt) }} · respuesta en {{ d.latencyMs }} ms.</div></div>
      </div>
    }
    @else if (error(); as e) {
      <div class="card"><app-empty icon="query_stats" [text]="e" />
        <div style="text-align:center;padding-bottom:22px"><button class="btn" (click)="showDemo()"><span class="material-icons">science</span> Ver cómo se vería (datos de demostración)</button></div></div>
    }`
})
export class Forecast implements OnDestroy {
  ctx = inject(Ctx); auth = inject(Auth);
  private api = inject(Api); private toast = inject(Toast); private confirm = inject(Confirm);
  readonly W = W; readonly H = H; readonly PL = PL; readonly PR = PR; readonly PT = PT; readonly PB = PB;
  readonly CATS = CATEGORIES;
  expenses = signal<Expense[]>([]);
  shares = computed(() => categoryShares(this.expenses(), this.p()?.history.slice(-12).map(h => h.period) ?? []));
  percent = (v: number) => Math.round(v * 100);
  p = signal<Prediction | null>(null); error = signal(''); loading = signal(true);
  horizon = signal(3); demoMode = signal(false); training = signal(false);
  private poll?: ReturnType<typeof setInterval>;
  private retry?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => { this.ctx.buildingId(); untracked(() => { if (!this.demoMode()) this.load(); }); });
  }
  ngOnDestroy() { clearInterval(this.poll); clearTimeout(this.retry); }

  load() {
    const id = this.ctx.buildingId();
    if (!id) return;
    this.expenses.set([]);
    this.api.get<Expense[]>('/payments/expenses', { buildingId: id }).subscribe(e => this.expenses.set(e));
    clearTimeout(this.retry);
    this.loading.set(true); this.error.set('');
    this.api.get<Prediction>(`/reports/forecast/buildings/${id}`, { horizon: this.horizon() }).subscribe({
      next: r => { this.p.set(r); this.loading.set(false); },
      error: (e: HttpErrorResponse) => this.fail(e)
    });
  }
  showDemo() {
    this.demoMode.set(true); this.loading.set(true); this.error.set('');
    this.api.get<Prediction>('/reports/forecast/demo', { horizon: this.horizon() }).subscribe({
      next: r => { this.p.set(r); this.loading.set(false); },
      error: (e: HttpErrorResponse) => { this.demoMode.set(false); this.fail(e); }
    });
  }
  exitDemo() { this.demoMode.set(false); this.p.set(null); this.load(); }

  private fail(e: HttpErrorResponse) {
    this.p.set(null); this.loading.set(false);
    const msg = e.error?.message as string | undefined;
    // el modelo se entrena solo: se vuelve a consultar hasta que este listo
    if (e.status === 503 && msg?.startsWith('Estamos')) this.retry = setTimeout(() => this.load(), 10000);
    this.error.set(e.status === 422 ? `${msg ?? 'No hay datos suficientes.'} Registra gastos mensuales en «Gastos» para habilitar la proyección.`
      : e.status === 503 ? (msg ?? 'El servicio de IA no está disponible.')
      : msg ?? 'No se pudo obtener la proyección.');
  }

  async retrain() {
    if (!await this.confirm.ask('Reentrenar el modelo', 'Se entrenará con los gastos reales registrados en Edifika. Puede tardar un minuto y no afecta a las consultas actuales. Si aún no hay historial suficiente, no se podrá entrenar.', 'Entrenar')) return;
    this.api.post('/reports/forecast/model/train', {}, { synthetic: false }).subscribe({
      next: () => { this.training.set(true); this.toast.success('Entrenamiento iniciado'); this.watch(); },
      error: (e: HttpErrorResponse) => this.toast.error(e.error?.message ?? 'No se pudo iniciar el entrenamiento')
    });
  }
  private watch() {
    clearInterval(this.poll);
    this.poll = setInterval(() => this.api.get<TrainStatus>('/reports/forecast/model/train/status').subscribe(s => {
      if (s.status === 'running') return;
      clearInterval(this.poll); this.training.set(false);
      if (s.status === 'done') { this.toast.success('Modelo actualizado'); this.demoMode() ? this.showDemo() : this.load(); }
      else this.toast.error(s.error ?? 'El entrenamiento falló');
    }), 3000);
  }

  // ---------- datos derivados ----------
  last = computed(() => this.p()!.history[this.p()!.history.length - 1]);
  change = computed(() => { const d = this.p()!; const l = this.last().amount; return l ? Math.round(((d.forecast[0].predictedExpense - l) / l) * 1000) / 10 : 0; });
  total = computed(() => this.p()!.forecast.reduce((a, f) => a + f.predictedExpense, 0));
  abs = Math.abs;
  r2 = (v: number | null) => v === null ? '—' : v.toFixed(2);
  trained = (iso: string) => new Date(iso).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short' });

  private n = computed(() => this.p()!.history.length + this.p()!.forecast.length);
  private nice(v: number, up: boolean) { const st = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1)))) / 2; return (up ? Math.ceil(v / st) : Math.floor(v / st)) * st; }
  private max = computed(() => { const d = this.p()!; return this.nice(Math.max(...d.history.map(x => x.amount), ...d.forecast.map(x => x.upper)) * 1.03, true); });
  private min = computed(() => { const d = this.p()!; return Math.max(0, this.nice(Math.min(...d.history.map(x => x.amount), ...d.forecast.map(x => x.lower)) * 0.85, false)); });
  private X = (i: number) => PL + (i / Math.max(1, this.n() - 1)) * (W - PL - PR);
  private Y = (v: number) => PT + (1 - (v - this.min()) / (this.max() - this.min())) * (H - PT - PB);
  divX = computed(() => this.X(this.p()!.history.length - 1));
  histPts = computed(() => this.p()!.history.map((h, i) => ({ x: this.X(i), y: this.Y(h.amount), label: this.lbl(h.period), value: h.amount })));
  fcPts = computed(() => this.p()!.forecast.map((f, i) => ({ x: this.X(this.p()!.history.length + i), y: this.Y(f.predictedExpense), label: this.lbl(f.period), value: f.predictedExpense })));
  histLine = computed(() => this.histPts().map(p => `${p.x},${p.y}`).join(' '));
  fcLine = computed(() => { const h = this.histPts(); return [h[h.length - 1], ...this.fcPts()].map(p => `${p.x},${p.y}`).join(' '); });
  band = computed(() => {
    const d = this.p()!; const k = d.history.length; const l = d.history[k - 1].amount;
    const up = [[this.X(k - 1), this.Y(l)], ...d.forecast.map((f, i) => [this.X(k + i), this.Y(f.upper)])];
    const lo = [[this.X(k - 1), this.Y(l)], ...d.forecast.map((f, i) => [this.X(k + i), this.Y(f.lower)])].reverse();
    return [...up, ...lo].map(p => p.join(',')).join(' ');
  });
  yTicks = computed(() => Array.from({ length: 5 }, (_, i) => { const v = this.min() + ((this.max() - this.min()) / 4) * i; return { v, y: this.Y(v), label: v >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0) + 'k' : String(Math.round(v)) }; }));
  xTicks = computed(() => {
    const all = [...this.p()!.history.map(h => h.period), ...this.p()!.forecast.map(f => f.period)];
    const every = Math.ceil(all.length / 9), hl = this.p()!.history.length;
    const keep = [hl, all.length - 1];                          // siempre se rotulan el primer y el ultimo mes estimados
    for (let i = 0; i < all.length; i += every) if (keep.every(k => Math.abs(k - i) >= 3)) keep.push(i);
    return [...new Set(keep)].sort((x, y) => x - y).map(i => ({ x: this.X(i), label: this.lbl(all[i]), i }));
  });
  private lbl(p: string) { return new PeriodPipe().transform(p + (p.length === 7 ? '-01' : '')); }
}
