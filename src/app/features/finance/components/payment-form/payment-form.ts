import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../../../shared/services/api';
import { Ctx } from '../../../../core/services/context';
import { Fee, Payment } from '../../model/finance.model';
import { Modal } from '../../../../shared/components/ui/ui';
import { METHODS, MoneyPipe, DmyPipe, keys, today } from '../../../../shared/pipes/format';
import { Toast } from '../../../../shared/services/toast';
import { HttpErrorResponse } from '@angular/common/http';

@Component({
  selector: 'app-payment-form',
  imports: [FormsModule, Modal, MoneyPipe, DmyPipe],
  template: `
    <app-modal title="Registrar pago" (closed)="closed.emit()">
      <form id="payform" (ngSubmit)="save()" novalidate>
        @if (!fee()) {
          <div class="field"><label>Cobro a pagar</label>
            <select class="input" name="fee" [(ngModel)]="feeId" (ngModelChange)="pick($event)">
              <option [ngValue]="null">Selecciona un cobro…</option>
              @for (f of fees(); track f.id) { <option [ngValue]="f.id">{{ ctx.unitLabel(f.unitId) }} · {{ f.description }} · saldo {{ f.balance | money }}</option> }
            </select>
            @if (tried() && !feeId) { <span class="err">Seleccional cobro.</span> }
          </div>
        }
        @if (current(); as f) {
          <div class="alert info"><span class="material-icons">info</span>
            <div><strong>{{ ctx.unitLabel(f.unitId) }}</strong> · {{ f.description }}<br>
            Total {{ f.amount | money }} · Pagado {{ f.paidAmount | money }} · <strong>Saldo {{ f.balance | money }}</strong> · Vence {{ f.dueDate | dmy }}</div></div>
        }
        <div class="form-grid">
          <div class="field"><label>Monto (S/)</label>
            <input class="input" name="amount" type="number" step="0.01" min="0.01" [(ngModel)]="amount" />
            @if (tried() && errAmount()) { <span class="err">{{ errAmount() }}</span> }
            @if (current(); as f) { <button type="button" class="btn sm ghost" style="align-self:flex-start" (click)="amount = f.balance">Pagar saldo completo</button> }</div>
          <div class="field"><label>Fecha de pago</label>
            <input class="input" name="date" type="date" [max]="todayStr" [(ngModel)]="date" />
            @if (tried() && (!date || date > todayStr)) { <span class="err">Fecha inválida (no puede ser futura).</span> }</div>
          <div class="field"><label>Método</label>
            <select class="input" name="method" [(ngModel)]="method">@for (k of keys(METHODS); track k) { <option [value]="k">{{ METHODS[k] }}</option> }</select></div>
          <div class="field"><label>N.º de operación @if (method === 'CASH') { <span class="muted">(opcional)</span> }</label>
            <input class="input" name="ref" [(ngModel)]="reference" maxlength="80" />
            @if (tried() && method !== 'CASH' && !reference.trim()) { <span class="err">Indica el número de operación.</span> }</div>
          <div class="field full"><label>Observaciones <span class="muted">(opcional)</span></label>
            <input class="input" name="notes" [(ngModel)]="notes" maxlength="300" /></div>
        </div>
      </form>
      <ng-container footer>
        <button class="btn" type="button" (click)="closed.emit()">Cancelar</button>
        <button class="btn primary" type="submit" form="payform" [disabled]="saving()">{{ saving() ? 'Guardando…' : 'Registrar pago' }}</button>
      </ng-container>
    </app-modal>`
})
export class PaymentForm implements OnInit {
  ctx = inject(Ctx);
  private api = inject(Api);
  private toast = inject(Toast);
  fee = input<Fee | null>(null);
  fees = input<Fee[]>([]);
  saved = output<Payment>();
  closed = output<void>();

  METHODS = METHODS; keys = keys; todayStr = today();
  feeId: number | null = null;
  amount: number | null = null;
  date = today();
  method = 'TRANSFER';
  reference = '';
  notes = '';
  tried = signal(false);
  saving = signal(false);

  ngOnInit() {
    const f = this.fee();
    if (f) { this.feeId = f.id; this.amount = f.balance; }
  }
  current(): Fee | null { return this.fee() ?? this.fees().find(f => f.id === this.feeId) ?? null; }
  pick(id: number | null) { const f = this.fees().find(x => x.id === id); this.amount = f ? f.balance : null; }
  errAmount(): string {
    const f = this.current();
    if (!this.amount || this.amount <= 0) return 'Ingresa un monto mayor a 0.';
    if (f && this.amount > f.balance + 0.0001) return 'El monto supera el saldo pendiente.';
    return '';
  }
  save() {
    this.tried.set(true);
    if (!this.feeId || this.errAmount() || !this.date || this.date > this.todayStr || (this.method !== 'CASH' && !this.reference.trim())) return;
    this.saving.set(true);
    this.api.post<Payment>('/payments', { feeId: this.feeId, amount: this.amount, method: this.method, reference: this.reference.trim() || null, paymentDate: this.date, notes: this.notes.trim() || null })
      .subscribe({
        next: p => { this.toast.success(`Pago registrado. Recibo ${p.receiptNumber}`); this.saved.emit(p); },
        error: (_: HttpErrorResponse) => this.saving.set(false)
      });
  }
}
