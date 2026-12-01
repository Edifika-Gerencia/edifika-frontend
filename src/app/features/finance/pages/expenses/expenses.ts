import { Component, Input, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../../../shared/services/api';
import { Ctx } from '../../../../core/services/context';
import { Confirm } from '../../../../shared/services/confirm';
import { Toast } from '../../../../shared/services/toast';
import { DocumentItem, Expense } from '../../model/finance.model';
import { Empty, Modal } from '../../../../shared/components/ui/ui';
import { CATEGORIES, DmyPipe, MoneyPipe, keys, today } from '../../../../shared/pipes/format';

import { ContextMenu, MenuItem } from '../../../../shared/services/context-menu';

@Component({
  selector: 'app-expenses',
  imports: [FormsModule, Modal, Empty, MoneyPipe, DmyPipe],
  template: `
    <div class="page-head"><div><h1>Gastos</h1><p>Registra y clasifica los gastos del edificio. Se reflejan en los reportes.</p></div>
      <div class="actions"><button class="btn primary" (click)="openForm()"><span class="material-icons">add</span> Registrar gasto</button></div></div>
    <div class="grid c3" style="margin-bottom:16px">
      <div class="card stat"><div><div class="label">Total listado</div><div class="value mono">{{ total() | money }}</div></div></div>
      @for (c of top(); track c.k) { <div class="card stat"><div><div class="label">{{ CATS[c.k] }}</div><div class="value mono">{{ c.v | money }}</div></div></div> }
    </div>
    @if (cat() && detail().length) {
      <div class="card" style="margin-bottom:16px">
        <div class="card-head"><h2>¿En qué se va «{{ CATS[cat()] }}»?</h2></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Concepto</th><th>Proveedor</th><th class="right">Pagos</th><th class="right">Promedio por pago</th><th class="right">Total</th></tr></thead>
          <tbody>@for (g of detail(); track g.key) { <tr><td>{{ g.description }}</td><td>{{ g.supplier }}</td><td class="right">{{ g.count }}</td><td class="right mono">{{ g.total / g.count | money }}</td><td class="right mono"><strong>{{ g.total | money }}</strong></td></tr> }</tbody></table></div>
        <div class="card-pad small muted">Del {{ range().from | dmy }} al {{ range().to | dmy }}. Usa las fechas de abajo para ver un periodo.</div>
      </div>
    }
    <div class="card">
      <div class="toolbar">
        <div class="search"><span class="material-icons">search</span><input class="input" placeholder="Buscar por descripción o proveedor" [ngModel]="q()" (ngModelChange)="q.set($event)" /></div>
        <select class="input" [ngModel]="cat()" (ngModelChange)="cat.set($event)"><option value="">Todas las categorías</option>@for (k of keys(CATS); track k) { <option [value]="k">{{ CATS[k] }}</option> }</select>
        <input class="input" type="date" [ngModel]="from()" (ngModelChange)="from.set($event)" title="Desde" /><input class="input" type="date" [ngModel]="to()" (ngModelChange)="to.set($event)" title="Hasta" />
      </div>
      @if (loading()) { <div class="spinner"></div> } @else if (!filtered().length) { <app-empty icon="shopping_cart" text="No hay gastos registrados." /> } @else {
      <div class="table-wrap"><table class="table"><thead><tr><th>Fecha</th><th>Categoría</th><th>Descripción</th><th>Proveedor</th><th class="right">Monto</th><th></th></tr></thead>
        <tbody>@for (e of filtered(); track e.id) {
          <tr (contextmenu)="cm.show($event, menu(e))"><td>{{ e.expenseDate | dmy }}</td><td><span class="badge purple">{{ CATS[e.category] ?? e.category }}</span></td><td>{{ e.description }}</td><td>{{ e.supplier ?? '—' }}</td>
            <td class="right mono"><strong>{{ e.amount | money }}</strong></td>
            <td class="right nowrap"><button class="btn sm ghost" (click)="edit(e)"><span class="material-icons">edit</span></button><button class="btn sm ghost" (click)="remove(e)"><span class="material-icons">delete</span></button></td></tr>}</tbody></table></div> }
    </div>
    @if (form(); as f) {
      <app-modal [title]="f.id ? 'Editar gasto' : 'Registrar gasto'" (closed)="form.set(null)">
        <form id="ef" (ngSubmit)="save()" novalidate>
          <div class="form-grid">
            <div class="field"><label>Categoría</label><select class="input" name="c" [(ngModel)]="f.category">@for (k of keys(CATS); track k) { <option [value]="k">{{ CATS[k] }}</option> }</select></div>
            <div class="field"><label>Fecha</label><input class="input" name="d" type="date" [max]="todayStr" [(ngModel)]="f.expenseDate" />@if (tried() && (!f.expenseDate || f.expenseDate > todayStr)) { <span class="err">Fecha inválida (no puede ser futura).</span> }</div>
            <div class="field full"><label>Descripción</label><input class="input" name="ds" [(ngModel)]="f.description" maxlength="250" />@if (tried() && !f.description.trim()) { <span class="err">Describe el gasto.</span> }</div>
            <div class="field"><label>Proveedor <span class="muted">(opcional)</span></label><input class="input" name="sp" [(ngModel)]="f.supplier" maxlength="120" /></div>
            <div class="field"><label>Monto (S/)</label><input class="input" name="am" type="number" step="0.01" min="0.01" [(ngModel)]="f.amount" />@if (tried() && !(f.amount && f.amount > 0)) { <span class="err">Ingresa un monto mayor a 0.</span> }</div>
            <div class="field full"><label>Comprobante <span class="muted">(opcional, de Documentos)</span></label>
              <select class="input" name="doc" [(ngModel)]="f.documentId"><option [ngValue]="null">Sin comprobante</option>@for (d of docs(); track d.id) { <option [ngValue]="d.id">{{ d.name }}</option> }</select></div>
          </div>
        </form>
        <ng-container footer><button class="btn" (click)="form.set(null)">Cancelar</button><button class="btn primary" type="submit" form="ef" [disabled]="saving()">Guardar</button></ng-container>
      </app-modal>
    }`
})
export class Expenses {
  ctx = inject(Ctx);
  private api = inject(Api); private toast = inject(Toast); private confirm = inject(Confirm);
  CATS = CATEGORIES; keys = keys; todayStr = today();
  all = signal<Expense[]>([]); docs = signal<DocumentItem[]>([]);
  loading = signal(true); saving = signal(false); tried = signal(false);
  q = signal(''); cat = signal(''); from = signal(''); to = signal('');
  form = signal<{ id: number | null; category: string; expenseDate: string; description: string; supplier: string; amount: number | null; documentId: number | null } | null>(null);

  filtered = computed(() => {
    const q = this.q().toLowerCase().trim();
    return this.all().filter(e => (!this.cat() || e.category === this.cat()) && (!this.from() || e.expenseDate >= this.from()) && (!this.to() || e.expenseDate <= this.to()) &&
      (!q || (e.description + ' ' + (e.supplier ?? '')).toLowerCase().includes(q)));
  });
  /** llega desde el panel: /app/expenses?category=SALARIES */
  @Input() set category(v: string | undefined) { this.cat.set(v ?? ''); }
  @Input('from') set since(v: string | undefined) { this.from.set(v ?? ''); }
  detail = computed(() => {
    const groups = new Map<string, { key: string; description: string; supplier: string; count: number; total: number }>();
    for (const x of this.filtered()) {
      const key = `${x.description}|${x.supplier ?? ''}`;
      const g = groups.get(key) ?? { key, description: x.description, supplier: x.supplier ?? '—', count: 0, total: 0 };
      g.count++; g.total += x.amount; groups.set(key, g);
    }
    return [...groups.values()].sort((a, b) => b.total - a.total);
  });
  range = computed(() => {
    const d = this.filtered().map(x => x.expenseDate).sort();
    return { from: d[0], to: d[d.length - 1] };
  });
  total = computed(() => this.filtered().reduce((s, e) => s + e.amount, 0));
  top = computed(() => {
    const m = new Map<string, number>();
    this.filtered().forEach(e => m.set(e.category, (m.get(e.category) ?? 0) + e.amount));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => ({ k, v }));
  });

  constructor() { effect(() => { const b = this.ctx.buildingId(); if (b) untracked(() => this.load()); }); }

  load() {
    this.loading.set(true);
    const b = this.ctx.buildingId();
    this.api.get<Expense[]>('/payments/expenses', { buildingId: b }).subscribe({ next: e => { this.all.set(e); this.loading.set(false); }, error: () => this.loading.set(false) });
    this.api.get<DocumentItem[]>('/payments/documents', { buildingId: b }).subscribe(d => this.docs.set(d));
  }
  openForm() { this.tried.set(false); this.form.set({ id: null, category: 'MAINTENANCE', expenseDate: today(), description: '', supplier: '', amount: null, documentId: null }); }
  edit(e: Expense) { this.tried.set(false); this.form.set({ id: e.id, category: e.category, expenseDate: e.expenseDate, description: e.description, supplier: e.supplier ?? '', amount: e.amount, documentId: e.documentId }); }
  save() {
    this.tried.set(true);
    const f = this.form()!;
    if (!f.description.trim() || !(f.amount && f.amount > 0) || !f.expenseDate || f.expenseDate > this.todayStr) return;
    this.saving.set(true);
    const body = { buildingId: this.ctx.buildingId(), category: f.category, description: f.description.trim(), supplier: f.supplier.trim() || null, amount: f.amount, expenseDate: f.expenseDate, documentId: f.documentId };
    const req = f.id ? this.api.put(`/payments/expenses/${f.id}`, body) : this.api.post('/payments/expenses', body);
    req.subscribe({ next: () => { this.saving.set(false); this.form.set(null); this.toast.success('Gasto guardado'); this.load(); }, error: () => this.saving.set(false) });
  }
  async remove(e: Expense) {
    if (!(await this.confirm.ask('Eliminar gasto', `Se eliminará "${e.description}". Esto cambiará los reportes.`, 'Eliminar', true))) return;
    this.api.delete(`/payments/expenses/${e.id}`).subscribe(() => { this.toast.success('Gasto eliminado'); this.load(); });
  }

  cm = inject(ContextMenu);
  menu(e: Expense): MenuItem[] {
    return [
      { label: 'Editar gasto', icon: 'edit', run: () => this.edit(e) },
      { label: 'Eliminar gasto', icon: 'delete', danger: true, run: () => this.remove(e) }
    ];
  }
}
