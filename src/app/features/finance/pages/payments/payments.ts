import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../../../shared/services/api';
import { Auth } from '../../../auth/services/auth';
import { Ctx } from '../../../../core/services/context';
import { Toast } from '../../../../shared/services/toast';
import { DepositAccount, Fee, Payment } from '../../model/finance.model';
import { Empty, Modal } from '../../../../shared/components/ui/ui';
import { PaymentForm } from '../../components/payment-form/payment-form';
import { DmyPipe, METHOD_LABELS, MoneyPipe, keys } from '../../../../shared/pipes/format';

import { ContextMenu, MenuItem } from '../../../../shared/services/context-menu';

@Component({
  selector: 'app-payments',
  imports: [FormsModule, Modal, Empty, PaymentForm, MoneyPipe, DmyPipe],
  template: `
    <div class="page-head">
      <div><h1>{{ auth.isAdmin() ? 'Pagos' : 'Mis pagos' }}</h1><p>Historial de pagos registrados y su estado de conciliación.</p></div>
      <div class="actions"><button class="btn primary" (click)="openNew()" [disabled]="!pendingFees().length"><span class="material-icons">add</span> Registrar pago</button></div>
    </div>
    <div class="alert info" style="align-items:center">
      <span class="material-icons">account_balance</span>
      <div style="flex:1">
        @if (account(); as a) {
          <div>Los pagos de los vecinos se depositan en: <strong>{{ a.bankName }}</strong> · <span class="mono">{{ a.accountNumberMasked }}</span> · {{ a.accountHolder }}</div>
          <div class="mono-caps" style="margin-top:2px">Cuenta del edificio {{ ctx.building()?.name }}</div>
        } @else { <div>Este edificio aún no tiene cuenta de depósito configurada: los vecinos no podrán pagar con tarjeta.</div> }
      </div>
      @if (auth.isAdmin()) { <button class="btn sm" (click)="editAccount()"><span class="material-icons">edit</span> {{ account() ? 'Editar' : 'Configurar' }}</button> }
    </div>
    <div class="card">
      <div class="toolbar">
        <div class="search"><span class="material-icons">search</span><input class="input" placeholder="Buscar por depto., recibo o referencia" [ngModel]="q()" (ngModelChange)="q.set($event)" /></div>
        <select class="input" [ngModel]="method()" (ngModelChange)="method.set($event)"><option value="">Todos los métodos</option>@for (k of keys(METHODS); track k) { <option [value]="k">{{ METHODS[k] }}</option> }</select>
        <select class="input" [ngModel]="status()" (ngModelChange)="status.set($event)"><option value="">Todos</option><option value="REGISTERED">Vigentes</option><option value="VOIDED">Anulados</option></select>
        <input class="input" type="date" [ngModel]="from()" (ngModelChange)="from.set($event)" title="Desde" />
        <input class="input" type="date" [ngModel]="to()" (ngModelChange)="to.set($event)" title="Hasta" />
      </div>
      @if (loading()) { <div class="spinner"></div> }
      @else if (!filtered().length) { <app-empty icon="payments" text="No hay pagos para mostrar." /> }
      @else {
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Fecha</th><th>Depto.</th><th>Recibo</th><th>Método</th><th>Referencia</th><th class="right">Monto</th><th>Estado</th><th></th></tr></thead>
          <tbody>@for (p of filtered(); track p.id) {
            <tr [style.opacity]="p.status === 'VOIDED' ? .55 : 1" (contextmenu)="cm.show($event, menu(p))">
              <td>{{ p.paymentDate | dmy }}</td><td><strong>{{ ctx.unitLabel(p.unitId) }}</strong></td>
              <td>{{ p.receiptNumber ?? '—' }}</td><td>{{ METHODS[p.method] ?? p.method }}@if (p.cardLastFour) { <div class="small muted">{{ p.cardBrand }} ****{{ p.cardLastFour }}</div> }</td><td>{{ p.reference ?? '—' }}@if (p.depositBankName) { <div class="small muted">Depositado en {{ p.depositBankName }} · {{ p.depositAccountMasked }}</div> }</td>
              <td class="right mono"><strong>{{ p.amount | money }}</strong></td>
              <td>@if (p.status === 'VOIDED') { <span class="badge red" [title]="p.voidReason ?? ''">Anulado</span> } @else if (p.reconciled) { <span class="badge green">Conciliado</span> } @else { <span class="badge amber">Registrado</span> }</td>
              <td class="right">@if (auth.isAdmin() && p.status === 'REGISTERED' && p.method !== 'CULQI') { <button class="btn sm ghost" (click)="voiding.set(p); reason = ''" title="Anular pago"><span class="material-icons">undo</span> Anular</button> }</td>
            </tr>}</tbody>
          <tfoot></tfoot></table></div>
        <div class="table-foot"><span>{{ filtered().length }} pago(s)</span><strong>Total vigente: {{ total() | money }}</strong></div>
      }
    </div>
    @if (newOpen()) { <app-payment-form [fees]="pendingFees()" (closed)="newOpen.set(false)" (saved)="newOpen.set(false); load()" /> }
    @if (voiding(); as p) {
      <app-modal title="Anular pago" (closed)="voiding.set(null)">
        <div class="alert warn"><span class="material-icons">warning</span><div>Se anulará el pago de <strong>{{ p.amount | money }}</strong> ({{ ctx.unitLabel(p.unitId) }}). El saldo volverá al cobro y se anulará el recibo {{ p.receiptNumber }}.</div></div>
        <div class="field"><label>Motivo de la anulación</label><input class="input" [(ngModel)]="reason" maxlength="300" placeholder="Ej.: monto mal digitado" />
          @if (voidTried() && !reason.trim()) { <span class="err">Indica el motivo.</span> }</div>
        <ng-container footer><button class="btn" (click)="voiding.set(null)">Cancelar</button><button class="btn danger" (click)="doVoid(p)">Anular pago</button></ng-container>
      </app-modal>
    }
    @if (accountForm(); as f) {
      <app-modal title="Cuenta de depósito del edificio" (closed)="accountForm.set(null)">
        <div class="alert info"><span class="material-icons">info</span><div>Los vecinos verán esta cuenta como destino de sus pagos.</div></div>
        <div class="field"><label>Banco</label><input class="input" [(ngModel)]="f.bankName" maxlength="80" /></div>
        <div class="field"><label>Titular</label><input class="input" [(ngModel)]="f.accountHolder" maxlength="150" placeholder="Junta de Propietarios Torre A" /></div>
        <div class="field"><label>N.º de cuenta</label><input class="input mono" [(ngModel)]="f.accountNumber" maxlength="30" /></div>
        <div class="field"><label>CCI <span class="muted">(opcional)</span></label><input class="input mono" [(ngModel)]="f.cci" maxlength="30" /></div>
        @if (accountTried() && (!f.bankName.trim() || !f.accountHolder.trim() || !f.accountNumber.trim())) { <span class="err">Completa banco, titular y número de cuenta.</span> }
        <ng-container footer><button class="btn" (click)="accountForm.set(null)">Cancelar</button><button class="btn primary" (click)="saveAccount(f)">Guardar</button></ng-container>
      </app-modal>
    }`
})
export class Payments {
  auth = inject(Auth);
  ctx = inject(Ctx);
  private api = inject(Api);
  private toast = inject(Toast);
  METHODS = METHOD_LABELS; keys = keys;
  account = signal<DepositAccount | null>(null);
  accountForm = signal<{ bankName: string; accountHolder: string; accountNumber: string; cci: string } | null>(null);
  accountTried = signal(false);
  all = signal<Payment[]>([]); fees = signal<Fee[]>([]);
  loading = signal(true); newOpen = signal(false); voiding = signal<Payment | null>(null); voidTried = signal(false);
  q = signal(''); method = signal(''); status = signal(''); from = signal(''); to = signal('');
  reason = '';

  filtered = computed(() => {
    const q = this.q().toLowerCase().trim();
    return this.all().filter(p =>
      (!this.method() || p.method === this.method()) && (!this.status() || p.status === this.status()) &&
      (!this.from() || p.paymentDate >= this.from()) && (!this.to() || p.paymentDate <= this.to()) &&
      (!q || (this.ctx.unitLabel(p.unitId) + ' ' + (p.receiptNumber ?? '') + ' ' + (p.reference ?? '')).toLowerCase().includes(q)));
  });
  total = computed(() => this.filtered().filter(p => p.status === 'REGISTERED').reduce((s, p) => s + p.amount, 0));
  pendingFees = computed(() => this.fees().filter(f => f.status === 'PENDING' || f.status === 'PARTIAL'));

  constructor() { effect(() => { const b = this.ctx.buildingId(); if (b) untracked(() => this.load()); }); }

  load() {
    this.loading.set(true);
    const b = this.ctx.buildingId();
    this.api.get<Payment[]>('/payments', { buildingId: b }).subscribe({ next: p => { this.all.set(p.filter(x => x.buildingId === b)); this.loading.set(false); }, error: () => this.loading.set(false) });
    this.api.get<Fee[]>('/payments/fees', { buildingId: b }).subscribe(f => this.fees.set(f));
    this.account.set(null);
    this.api.get<DepositAccount>(`/payments/deposit-accounts/buildings/${b}`).subscribe({ next: a => this.account.set(a), error: () => this.account.set(null) });
  }
  editAccount() {
    const a = this.account();
    this.accountTried.set(false);
    this.accountForm.set({ bankName: a?.bankName ?? '', accountHolder: a?.accountHolder ?? '', accountNumber: a?.accountNumber ?? '', cci: a?.cci ?? '' });
  }
  saveAccount(f: { bankName: string; accountHolder: string; accountNumber: string; cci: string }) {
    this.accountTried.set(true);
    if (!f.bankName.trim() || !f.accountHolder.trim() || !f.accountNumber.trim()) return;
    this.api.put<DepositAccount>(`/payments/deposit-accounts/buildings/${this.ctx.buildingId()}`,
      { bankName: f.bankName.trim(), accountHolder: f.accountHolder.trim(), accountNumber: f.accountNumber.trim(), cci: f.cci.trim(), currency: 'PEN' })
      .subscribe(a => { this.account.set(a); this.accountForm.set(null); this.toast.success('Cuenta de depósito guardada'); });
  }
  openNew() { this.newOpen.set(true); }
  doVoid(p: Payment) {
    this.voidTried.set(true);
    if (!this.reason.trim()) return;
    this.api.put(`/payments/${p.id}/void`, { reason: this.reason.trim() }).subscribe(() => { this.toast.success('Pago anulado'); this.voiding.set(null); this.voidTried.set(false); this.load(); });
  }

  cm = inject(ContextMenu);
  menu(p: Payment): MenuItem[] {
    return this.auth.isAdmin() && p.status === 'REGISTERED' && p.method !== 'CULQI' ? [{ label: 'Anular pago', icon: 'undo', danger: true, run: () => { this.reason = ''; this.voiding.set(p); } }] : [];
  }
}
