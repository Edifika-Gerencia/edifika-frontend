import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../../../shared/services/api';
import { Ctx } from '../../../../core/services/context';
import { Confirm } from '../../../../shared/services/confirm';
import { Toast } from '../../../../shared/services/toast';
import { BankMovement, Fee, Payment, PaymentNotice } from '../../model/finance.model';
import { Empty, Modal, Stat } from '../../../../shared/components/ui/ui';
import { DmyPipe, METHODS, MoneyPipe, today } from '../../../../shared/pipes/format';

import { ContextMenu, MenuItem } from '../../../../shared/services/context-menu';

@Component({
  selector: 'app-bank',
  imports: [FormsModule, Modal, Empty, Stat, MoneyPipe, DmyPipe],
  template: `
    <div class="page-head"><div><h1>Conciliación bancaria</h1><p>Compara los abonos del banco con los pagos registrados en Edifika.</p></div>
      <div class="actions"><button class="btn" (click)="openImport()"><span class="material-icons">upload_file</span> Importar movimientos</button>
        <button class="btn" (click)="openForm()"><span class="material-icons">add</span> Agregar abono</button>
        <button class="btn primary" (click)="reconcile()" [disabled]="running()"><span class="material-icons">sync</span> Conciliar automáticamente</button></div></div>
    <div class="grid c3" style="margin-bottom:16px">
      <app-stat label="Movimientos sin conciliar" [value]="unmatched().length" icon="help" color="amber" [sub]="(unmatchedTotal() | money)" />
      <app-stat label="Movimientos conciliados" [value]="matched().length" icon="task_alt" color="green" />
      <app-stat label="Pagos sin conciliar (no efectivo)" [value]="pendingPayments().length" icon="pending_actions" color="blue" [sub]="(pendingTotal() | money)" />
    </div>
    @if (pendingNotices().length) {
      <div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Avisos de pago de residentes</h2><span class="badge amber">{{ pendingNotices().length }} por revisar</span></div>
        @for (n of pendingNotices(); track n.id) {
          <div class="list-item"><div style="flex:1"><strong>{{ ctx.unitLabel(n.unitId) }}</strong> · {{ feeLabel(n.feeId) }}
            <div class="small muted">{{ n.paidDate | dmy }} · Op. {{ n.operationNumber }} · {{ methodLabel(n.method) }}@if (n.note) { · {{ n.note }} }</div>
            <div class="small" [style.color]="bankHit(n) ? '#047857' : '#92400e'">{{ bankHit(n) ? 'Hay un abono en el banco con ese N.º de operación y monto.' : 'Aún no hay un abono del banco con ese N.º de operación.' }}</div></div>
            <strong class="mono">{{ n.amount | money }}</strong>
            <div class="actions"><button class="btn sm primary" (click)="confirmNotice(n)" [disabled]="saving()">Confirmar</button><button class="btn sm" (click)="rejecting.set(n); rejectNote = ''">Rechazar</button></div></div> }
      </div>
    }
    <div class="grid c2">
      <div class="card"><div class="card-head"><h2>Abonos del banco</h2></div>
        @if (loading()) { <div class="spinner"></div> } @else if (!movements().length) { <app-empty icon="account_balance" text="Importa o agrega los abonos del estado de cuenta." /> } @else {
        <div class="table-wrap scroll-y"><table class="table compact"><thead><tr><th>Descripción</th><th class="right">Monto</th><th></th></tr></thead>
          <tbody>@for (m of movements(); track m.id) {
            <tr (contextmenu)="cm.show($event, menu(m))"><td class="wrap">{{ m.description }}<div class="small muted">{{ m.movementDate | dmy }}{{ m.reference ? ' · Ref. ' + m.reference : '' }}</div></td><td class="right mono"><strong>{{ m.amount | money }}</strong><div>@if (m.status === 'MATCHED') { <span class="badge green">Conciliado</span> } @else { <span class="badge amber">Pendiente</span> }</div></td>
              <td class="right nowrap">@if (m.status === 'UNMATCHED') { <div class="stack"><button class="btn sm" (click)="startMatch(m)">Emparejar</button><button class="btn sm primary" (click)="startRegister(m)">Registrar pago</button><button class="btn sm ghost" (click)="remove(m)"><span class="material-icons">delete</span></button></div> }
                @else { <button class="btn sm ghost" (click)="unmatch(m)" title="Deshacer"><span class="material-icons">link_off</span></button> }</td></tr>}</tbody></table></div> }
      </div>
      <div class="card"><div class="card-head"><h2>Pagos pendientes de conciliar</h2></div>
        @if (!pendingPayments().length) { <app-empty icon="verified" text="Todos los pagos están conciliados." /> } @else {
        <div class="scroll-y">@for (p of pendingPayments(); track p.id) { <div class="list-item"><div style="flex:1"><strong>{{ ctx.unitLabel(p.unitId) }}</strong> · {{ p.receiptNumber }}<div class="small muted">{{ p.paymentDate | dmy }} · Ref. {{ p.reference ?? '—' }}</div></div><strong class="mono">{{ p.amount | money }}</strong></div> }</div> }
      </div>
    </div>

    @if (rejecting(); as n) {
      <app-modal title="Rechazar aviso de pago" (closed)="rejecting.set(null)">
        <p class="muted">Aviso de {{ n.amount | money }} (operación {{ n.operationNumber }}). El residente verá el motivo.</p>
        <div class="field"><label>Motivo</label><input class="input" maxlength="300" [(ngModel)]="rejectNote" placeholder="Ej.: no encontramos el abono en el banco" /></div>
        <ng-container footer><button class="btn" (click)="rejecting.set(null)">Cancelar</button><button class="btn primary" (click)="rejectNotice(n)" [disabled]="!rejectNote.trim() || saving()">Rechazar</button></ng-container>
      </app-modal>
    }
    @if (form(); as f) {
      <app-modal title="Agregar abono bancario" (closed)="form.set(null)">
        <form id="bf" (ngSubmit)="saveForm()" novalidate><div class="form-grid">
          <div class="field"><label>Fecha</label><input class="input" name="d" type="date" [max]="todayStr" [(ngModel)]="f.movementDate" />@if (tried() && !f.movementDate) { <span class="err">Requerido.</span> }</div>
          <div class="field"><label>Monto (S/)</label><input class="input" name="a" type="number" step="0.01" min="0.01" [(ngModel)]="f.amount" />@if (tried() && !(f.amount && f.amount > 0)) { <span class="err">Mayor a 0.</span> }</div>
          <div class="field full"><label>Descripción</label><input class="input" name="ds" [(ngModel)]="f.description" maxlength="250" />@if (tried() && !f.description.trim()) { <span class="err">Requerido.</span> }</div>
          <div class="field full"><label>N.º de operación <span class="muted">(ayuda a conciliar)</span></label><input class="input" name="rf" [(ngModel)]="f.reference" maxlength="80" /></div></div></form>
        <ng-container footer><button class="btn" (click)="form.set(null)">Cancelar</button><button class="btn primary" type="submit" form="bf" [disabled]="saving()">Guardar</button></ng-container>
      </app-modal>
    }
    @if (imp(); as i) {
      <app-modal title="Importar movimientos" [wide]="true" (closed)="imp.set(null)">
        <p class="muted" style="margin-bottom:8px">Pega una línea por abono con el formato: <code>fecha;descripción;referencia;monto</code> (fecha AAAA-MM-DD). También puedes cargar un CSV.</p>
        <input type="file" accept=".csv,.txt" (change)="onFile($event)" style="margin-bottom:8px" />
        <textarea class="input" rows="8" [(ngModel)]="i.text" placeholder="2026-11-05;Transferencia Juan Perez;OP123;425.00"></textarea>
        @if (i.errors.length) { <div class="alert error" style="margin-top:10px"><span class="material-icons">error</span><div>@for (e of i.errors; track e) { <div>{{ e }}</div> }</div></div> }
        <ng-container footer><button class="btn" (click)="imp.set(null)">Cancelar</button><button class="btn primary" (click)="doImport()" [disabled]="saving()">Importar</button></ng-container>
      </app-modal>
    }
    @if (regFor(); as m) {
      <app-modal title="Registrar pago desde el abono" (closed)="regFor.set(null)">
        <div class="alert info"><span class="material-icons">info</span><div>Se creará un pago con los datos del abono: <strong>{{ m.amount | money }}</strong> del {{ m.movementDate | dmy }}@if (m.reference) { , operación <strong>{{ m.reference }}</strong> }. Se actualizará el saldo del cobro, se emitirá el recibo y el abono quedará conciliado.</div></div>
        <div class="field"><label>Cobro que se está pagando</label>
          <select class="input" [(ngModel)]="regFee"><option [ngValue]="0">Seleccional cobro…</option>
            @for (f of regFees(); track f.id) { <option [ngValue]="f.id">{{ ctx.unitLabel(f.unitId) }} · {{ f.description }} · saldo {{ f.balance | money }}</option> }</select>
          @if (regTried() && !regFee) { <span class="err">Seleccional cobro.</span> }
          @if (!regFees().length) { <span class="err">No hay cobros con saldo suficiente (≥ {{ m.amount | money }}). General cobro en Cobros o revisa el monto.</span> }</div>
        <div class="field"><label>Método de pago</label>
          <select class="input" [(ngModel)]="regMethod"><option value="TRANSFER">Transferencia</option><option value="DEPOSIT">Depósito</option><option value="YAPE_PLIN">Yape / Plin</option><option value="CARD">Tarjeta</option></select></div>
        <ng-container footer><button class="btn" (click)="regFor.set(null)">Cancelar</button><button class="btn primary" (click)="doRegister(m)" [disabled]="saving()">{{ saving() ? 'Registrando…' : 'Registrar pago' }}</button></ng-container>
      </app-modal>
    }
    @if (matchFor(); as m) {
      <app-modal title="Emparejar abono con un pago" (closed)="matchFor.set(null)">
        <div class="alert info"><span class="material-icons">info</span>Abono de <strong>{{ m.amount | money }}</strong> del {{ m.movementDate | dmy }} ({{ m.description }}). Solo se pueden emparejar pagos por el mismo monto.</div>
        @for (p of candidates(m); track p.id) { <div class="list-item" style="padding-left:0"><div style="flex:1"><strong>{{ ctx.unitLabel(p.unitId) }}</strong> · {{ p.receiptNumber }}<div class="small muted">{{ p.paymentDate | dmy }} · Ref. {{ p.reference ?? '—' }}</div></div><button class="btn sm primary" (click)="doMatch(m, p)">Emparejar</button></div> }
        @empty { <app-empty icon="search_off" text="No hay pagos registrados por este monto. Puedes registrarlo como un pago nuevo." /> }
        <ng-container footer><button class="btn" (click)="matchFor.set(null)">Cerrar</button><button class="btn primary" (click)="matchFor.set(null); startRegister(m)">Registrar como pago nuevo</button></ng-container>
      </app-modal>
    }`
})
export class Bank {
  ctx = inject(Ctx);
  private api = inject(Api); private toast = inject(Toast); private confirm = inject(Confirm);
  todayStr = today();
  movements = signal<BankMovement[]>([]); payments = signal<Payment[]>([]);
  loading = signal(true); saving = signal(false); running = signal(false); tried = signal(false);
  form = signal<{ movementDate: string; amount: number | null; description: string; reference: string } | null>(null);
  imp = signal<{ text: string; errors: string[] } | null>(null);
  matchFor = signal<BankMovement | null>(null);
  regFor = signal<BankMovement | null>(null); fees = signal<Fee[]>([]); regFee = 0; regMethod = 'TRANSFER'; regTried = signal(false);
  regFees = computed(() => { const m = this.regFor(); return m ? this.fees().filter(f => (f.status === 'PENDING' || f.status === 'PARTIAL') && f.balance + 0.005 >= m.amount) : []; });

  notices = signal<PaymentNotice[]>([]); rejecting = signal<PaymentNotice | null>(null); rejectNote = '';
  pendingNotices = computed(() => this.notices().filter(n => n.status === 'PENDING'));
  feeLabel(id: number) { return this.fees().find(f => f.id === id)?.description ?? 'Cobro #' + id; }
  methodLabel(m: string) { return ({ TRANSFER: 'Transferencia', DEPOSIT: 'Depósito', YAPE_PLIN: 'Yape / Plin' } as Record<string, string>)[m] ?? m; }
  /** el abono del banco ya esta cargado (misma referencia y monto) */
  bankHit(n: PaymentNotice) { return this.movements().some(m => m.status === 'UNMATCHED' && (m.reference ?? '').toLowerCase() === n.operationNumber.toLowerCase() && Math.abs(m.amount - n.amount) < 0.005); }
  confirmNotice(n: PaymentNotice) {
    this.saving.set(true);
    this.api.post<PaymentNotice>(`/payments/notices/${n.id}/confirm`, {}).subscribe({
      next: r => { this.saving.set(false); this.toast.success(r.reconciled ? 'Pago confirmado y conciliado con el banco' : 'Pago confirmado. Queda por conciliar cuando llegue el abono'); this.load(); },
      error: () => this.saving.set(false) });
  }
  rejectNotice(n: PaymentNotice) {
    this.saving.set(true);
    this.api.post(`/payments/notices/${n.id}/reject`, { note: this.rejectNote.trim() }).subscribe({
      next: () => { this.saving.set(false); this.rejecting.set(null); this.toast.success('Aviso rechazado'); this.load(); }, error: () => this.saving.set(false) });
  }

  unmatched = computed(() => this.movements().filter(m => m.status === 'UNMATCHED'));
  matched = computed(() => this.movements().filter(m => m.status === 'MATCHED'));
  unmatchedTotal = computed(() => this.unmatched().reduce((s, m) => s + m.amount, 0));
  pendingPayments = computed(() => this.payments().filter(p => p.status === 'REGISTERED' && !p.reconciled && p.method !== 'CASH'));
  pendingTotal = computed(() => this.pendingPayments().reduce((s, p) => s + p.amount, 0));

  constructor() { effect(() => { const b = this.ctx.buildingId(); if (b) untracked(() => this.load()); }); }

  load() {
    this.loading.set(true);
    const b = this.ctx.buildingId();
    this.api.get<BankMovement[]>('/payments/bank/movements', { buildingId: b }).subscribe({ next: m => { this.movements.set(m); this.loading.set(false); }, error: () => this.loading.set(false) });
    this.api.get<Payment[]>('/payments', { buildingId: b }).subscribe(p => this.payments.set(p.filter(x => x.buildingId === b)));
    this.api.get<Fee[]>('/payments/fees', { buildingId: b }).subscribe(f => this.fees.set(f));
    this.api.get<PaymentNotice[]>('/payments/notices', { buildingId: b }).subscribe(n => this.notices.set(n));
  }
  openForm() { this.tried.set(false); this.form.set({ movementDate: today(), amount: null, description: '', reference: '' }); }
  saveForm() {
    this.tried.set(true);
    const f = this.form()!;
    if (!f.movementDate || !(f.amount && f.amount > 0) || !f.description.trim()) return;
    this.saving.set(true);
    this.api.post('/payments/bank/movements', { buildingId: this.ctx.buildingId(), movementDate: f.movementDate, description: f.description.trim(), reference: f.reference.trim() || null, amount: f.amount })
      .subscribe({ next: () => { this.saving.set(false); this.form.set(null); this.toast.success('Abono agregado'); this.load(); }, error: () => this.saving.set(false) });
  }
  openImport() { this.imp.set({ text: '', errors: [] }); }
  onFile(ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    file.text().then(t => this.imp.update(i => i ? { ...i, text: t } : i));
  }
  doImport() {
    const i = this.imp()!;
    const errors: string[] = [], lines: unknown[] = [];
    i.text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach((l, n) => {
      const c = l.split(/[;,\t]/).map(x => x.trim());
      if (n === 0 && isNaN(Date.parse(c[0]))) return; // encabezado
      const amount = parseFloat((c[3] ?? '').replace(',', '.'));
      if (c.length < 4 || isNaN(Date.parse(c[0])) || !(amount > 0) || !c[1]) errors.push(`Línea ${n + 1}: formato inválido`);
      else lines.push({ movementDate: c[0], description: c[1], reference: c[2] || null, amount });
    });
    if (!lines.length && !errors.length) errors.push('No hay líneas para importar.');
    this.imp.set({ ...i, errors });
    if (errors.length || !lines.length) return;
    this.saving.set(true);
    this.api.post<{ created: number; duplicated: number }>('/payments/bank/movements/import', { buildingId: this.ctx.buildingId(), lines })
      .subscribe({ next: r => { this.saving.set(false); this.imp.set(null); this.toast.success(`${r.created} abono(s) importado(s)` + (r.duplicated ? `, ${r.duplicated} duplicado(s) omitido(s)` : '')); this.load(); }, error: () => this.saving.set(false) });
  }
  reconcile() {
    this.running.set(true);
    this.api.post<{ matched: number; pendingMovements: number; pendingPayments: number }>('/payments/bank/reconcile', {}, { buildingId: this.ctx.buildingId() })
      .subscribe({ next: r => { this.running.set(false); this.toast.success(r.matched ? `${r.matched} abono(s) conciliado(s)` : 'No se encontraron coincidencias nuevas'); this.load(); }, error: () => this.running.set(false) });
  }
  startMatch(m: BankMovement) { this.matchFor.set(m); }
  startRegister(m: BankMovement) { this.regFee = 0; this.regMethod = 'TRANSFER'; this.regTried.set(false); this.regFor.set(m); }
  doRegister(m: BankMovement) {
    this.regTried.set(true);
    if (!this.regFee) return;
    this.saving.set(true);
    this.api.post(`/payments/bank/movements/${m.id}/register-payment`, { feeId: this.regFee, method: this.regMethod })
      .subscribe({ next: () => { this.saving.set(false); this.regFor.set(null); this.toast.success('Pago registrado y abono conciliado'); this.load(); }, error: () => this.saving.set(false) });
  }
  candidates(m: BankMovement) { return this.pendingPayments().filter(p => Math.abs(p.amount - m.amount) < 0.005); }
  doMatch(m: BankMovement, p: Payment) {
    this.api.put(`/payments/bank/movements/${m.id}/match`, { paymentId: p.id }).subscribe(() => { this.toast.success('Abono conciliado'); this.matchFor.set(null); this.load(); });
  }
  unmatch(m: BankMovement) { this.api.put(`/payments/bank/movements/${m.id}/unmatch`).subscribe(() => { this.toast.success('Conciliación deshecha'); this.load(); }); }
  async remove(m: BankMovement) {
    if (!(await this.confirm.ask('Eliminar abono', `Se eliminará el abono de ${m.amount} (${m.description}).`, 'Eliminar', true))) return;
    this.api.delete(`/payments/bank/movements/${m.id}`).subscribe(() => { this.toast.success('Abono eliminado'); this.load(); });
  }

  cm = inject(ContextMenu);
  menu(m: BankMovement): MenuItem[] {
    return m.status === 'UNMATCHED' ? [
      { label: 'Emparejar con un pago', icon: 'link', run: () => this.startMatch(m) },
      { label: 'Registrar pago', icon: 'add_card', run: () => this.startRegister(m) },
      { label: 'Eliminar abono', icon: 'delete', danger: true, run: () => this.remove(m) }
    ] : [{ label: 'Deshacer conciliación', icon: 'link_off', run: () => this.unmatch(m) }];
  }
}
