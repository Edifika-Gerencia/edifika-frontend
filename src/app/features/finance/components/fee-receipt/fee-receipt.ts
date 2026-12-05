import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { Api } from '../../../../shared/services/api';
import { Auth } from '../../../auth/services/auth';
import { Ctx } from '../../../../core/services/context';
import { Modal } from '../../../../shared/components/ui/ui';
import { DmyPipe, MoneyPipe, PeriodPipe } from '../../../../shared/pipes/format';
import { UserUnit } from '../../../buildings/model/building.model';
import { DepositAccount, Fee, WaterReading } from '../../model/finance.model';

/** Recibo de cobro de un departamento en un periodo: junta sus cobros, solo con datos que ya existen. */
@Component({
  selector: 'app-fee-receipt',
  imports: [Modal, MoneyPipe, DmyPipe, PeriodPipe],
  template: `
    <app-modal title="Recibo" [wide]="true" (closed)="closed.emit()">
      <div class="recibo">
        <div class="recibo-top">
          <div><h2>{{ ctx.building()?.name }}</h2><div class="muted">{{ ctx.building()?.address }} · {{ ctx.building()?.district }}</div></div>
          <table class="recibo-box"><tbody>
            @if (owners()) { <tr><td colspan="2"><strong>Responsable de pago:</strong> {{ owners() }}</td></tr> }
            <tr><td>{{ fee().period | period }}</td><td>{{ ctx.unitLabel(fee().unitId) }}</td></tr>
            <tr><td colspan="2">Vencimiento: <strong>{{ due() | dmy }}</strong></td></tr>
            <tr><th colspan="2">Total a pagar: {{ balance() | money }}</th></tr>
          </tbody></table>
        </div>
        <table class="recibo-box"><thead><tr><th>Descripción</th><th class="right">Importe</th></tr></thead>
          <tbody>
            @for (l of lines(); track l.id) {
              <tr><td>{{ l.description }}
                @if (water(l.id); as w) { <div class="small muted">Lectura actual: {{ w.currentReading }} · Lectura anterior: {{ w.previousReading }} · Consumo: {{ w.consumption }} m³</div> }</td>
                <td class="right mono">{{ l.amount | money }}</td></tr>
            }
            <tr><td><strong>Total del periodo</strong></td><td class="right mono"><strong>{{ total() | money }}</strong></td></tr>
            <tr><td>Pagado</td><td class="right mono">{{ total() - balance() | money }}</td></tr>
            <tr><th>Saldo por pagar</th><th class="right mono">{{ balance() | money }}</th></tr>
          </tbody></table>
        @if (unit(); as u) {
          <table class="recibo-box"><thead><tr><th>Unidad</th><th>Área techada</th><th>Área total</th><th>Participación</th></tr></thead>
            <tbody><tr><td>{{ u.unitNumber }}</td><td>{{ u.coveredArea }} m²</td><td>{{ u.totalArea }} m²</td><td>{{ u.participationPercentage }}%</td></tr></tbody></table>
        }
        @if (account(); as a) {
          <div class="recibo-note"><strong>Cuenta para el pago</strong><br>Titular: {{ a.accountHolder }}<br>Banco: {{ a.bankName }}<br>Cuenta: {{ a.accountNumber || a.accountNumberMasked }}@if (a.cci) { <br>CCI: {{ a.cci }} }</div>
        }
      </div>
      <ng-container footer><button class="btn" (click)="closed.emit()">Cerrar</button><button class="btn primary" (click)="print()"><span class="material-icons">print</span> Imprimir / PDF</button></ng-container>
    </app-modal>`
})
export class FeeReceipt implements OnInit {
  fee = input.required<Fee>();
  fees = input.required<Fee[]>();
  closed = output<void>();
  ctx = inject(Ctx);
  private auth = inject(Auth);
  private api = inject(Api);

  account = signal<DepositAccount | null>(null);
  private readings = signal<WaterReading[]>([]);
  private residents = signal<UserUnit[]>([]);

  lines = computed(() => this.fees().filter(f => f.unitId === this.fee().unitId && f.period === this.fee().period && f.status !== 'CANCELLED'));
  total = computed(() => this.lines().reduce((s, f) => s + f.amount, 0));
  balance = computed(() => this.lines().reduce((s, f) => s + f.balance, 0));
  due = computed(() => this.lines().filter(f => f.balance > 0).map(f => f.dueDate).sort()[0] ?? this.fee().dueDate);
  unit = computed(() => this.ctx.units().find(u => u.idUnit === this.fee().unitId) ?? null);
  owners = computed(() => this.residents().filter(r => r.idUnit === this.fee().unitId && r.status === 'ACTIVE').map(r => this.ctx.userName(r.idUser)).join(' / '));
  water = (feeId: number) => this.readings().find(r => r.feeId === feeId);

  ngOnInit() {
    const b = this.fee().buildingId;
    // datos complementarios: si alguno no esta disponible para el rol, el recibo se muestra sin esa parte
    this.api.get<DepositAccount>(`/payments/deposit-accounts/buildings/${b}`).subscribe({ next: a => this.account.set(a), error: () => {} });
    this.api.get<WaterReading[]>('/payments/water/readings', { buildingId: b }).subscribe({ next: r => this.readings.set(r), error: () => {} });
    if (this.auth.isAdmin()) this.api.get<UserUnit[]>(`/residential/buildings/${b}/residents`).subscribe({ next: r => this.residents.set(r), error: () => {} });
  }
  print() { window.print(); }
}
