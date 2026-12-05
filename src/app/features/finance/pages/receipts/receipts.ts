import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../../../shared/services/api';
import { Ctx } from '../../../../core/services/context';
import { Receipt } from '../../model/finance.model';
import { Empty, Modal } from '../../../../shared/components/ui/ui';
import { DmyPipe, METHOD_LABELS, MoneyPipe, PeriodPipe } from '../../../../shared/pipes/format';

import { ContextMenu, MenuItem } from '../../../../shared/services/context-menu';

@Component({
  selector: 'app-receipts',
  imports: [FormsModule, Modal, Empty, MoneyPipe, DmyPipe, PeriodPipe],
  template: `
    <div class="page-head"><div><h1>Recibos</h1><p>Se emiten automáticamente al registrar cada pago.</p></div></div>
    <div class="card">
      <div class="toolbar"><div class="search"><span class="material-icons">search</span><input class="input" placeholder="Buscar por número, depto. o concepto" [ngModel]="q()" (ngModelChange)="q.set($event)" /></div></div>
      @if (loading()) { <div class="spinner"></div> }
      @else if (!filtered().length) { <app-empty icon="description" text="Aún no hay recibos emitidos." /> }
      @else {
        <div class="table-wrap"><table class="table">
          <thead><tr><th>N.º</th><th>Fecha</th><th>Depto.</th><th>Concepto</th><th class="right">Monto</th><th>Estado</th><th></th></tr></thead>
          <tbody>@for (r of filtered(); track r.id) {
            <tr (contextmenu)="cm.show($event, menu(r))"><td><strong>{{ r.number }}</strong></td><td>{{ r.issuedAt | dmy }}</td><td>{{ ctx.unitLabel(r.unitId) }}</td><td>{{ r.concept }}</td>
              <td class="right mono">{{ r.amount | money }}</td>
              <td>@if (r.status === 'VOIDED') { <span class="badge red">Anulado</span> } @else { <span class="badge green">Emitido</span> }</td>
              <td class="right"><button class="btn sm" (click)="view.set(r)"><span class="material-icons">visibility</span> Ver</button></td></tr>}</tbody></table></div>
      }
    </div>
    @if (view(); as r) {
      <app-modal title="Recibo de pago" (closed)="view.set(null)">
        <div style="text-align:center;margin-bottom:14px"><div style="font-size:12px;letter-spacing:.1em" class="muted">EDIFIKA · {{ ctx.building()?.name }}</div><h1 style="margin:4px 0">{{ r.number }}</h1>
          @if (r.status === 'VOIDED') { <span class="badge red">ANULADO</span> }</div>
        <table class="table"><tbody>
          <tr><td class="muted">Departamento</td><td class="right"><strong>{{ ctx.unitLabel(r.unitId) }}</strong></td></tr>
          <tr><td class="muted">Concepto</td><td class="right">{{ r.concept }}</td></tr>
          <tr><td class="muted">Periodo</td><td class="right">{{ r.period | period }}</td></tr>
          <tr><td class="muted">Método de pago</td><td class="right">{{ METHODS[r.method] ?? r.method }}</td></tr>
          <tr><td class="muted">Fecha de emisión</td><td class="right">{{ r.issuedAt | dmy }}</td></tr>
          <tr><td class="muted">Saldo restante del cobro</td><td class="right mono">{{ r.balanceAfter | money }}</td></tr>
          @if (r.depositBankName) {
            <tr><td class="muted">Depositado en</td><td class="right">{{ r.depositBankName }} · <span class="mono">{{ r.depositAccountMasked }}</span> · {{ r.depositAccountHolder }}<div class="mono-caps">Cuenta del edificio {{ ctx.building()?.name }}</div></td></tr>
          }
          <tr><td><strong>Monto pagado</strong></td><td class="right mono" style="font-size:18px"><strong>{{ r.amount | money }}</strong></td></tr></tbody></table>
        <ng-container footer><button class="btn" (click)="view.set(null)">Cerrar</button><button class="btn primary" (click)="print()"><span class="material-icons">print</span> Imprimir</button></ng-container>
      </app-modal>
    }`
})
export class Receipts {
  ctx = inject(Ctx);
  private api = inject(Api);
  METHODS = METHOD_LABELS;
  all = signal<Receipt[]>([]); loading = signal(true); q = signal(''); view = signal<Receipt | null>(null);
  filtered = computed(() => {
    const q = this.q().toLowerCase().trim();
    return this.all().filter(r => !q || (r.number + ' ' + this.ctx.unitLabel(r.unitId) + ' ' + r.concept).toLowerCase().includes(q));
  });
  constructor() {
    effect(() => {
      const b = this.ctx.buildingId();
      if (b) untracked(() => { this.loading.set(true); this.api.get<Receipt[]>('/payments/receipts', { buildingId: b }).subscribe({ next: r => { this.all.set(r.filter(x => x.buildingId === b)); this.loading.set(false); }, error: () => this.loading.set(false) }); });
    });
  }
  print() { window.print(); }

  cm = inject(ContextMenu);
  menu(r: Receipt): MenuItem[] {
    return [
      { label: 'Ver recibo', icon: 'visibility', run: () => this.view.set(r) },
      { label: 'Imprimir', icon: 'print', run: () => { this.view.set(r); setTimeout(() => window.print(), 350); } }
    ];
  }
}
