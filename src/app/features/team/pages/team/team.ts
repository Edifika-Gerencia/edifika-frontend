import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../../../shared/services/api';
import { Ctx } from '../../../../core/services/context';
import { Auth } from '../../../auth/services/auth';
import { Toast } from '../../../../shared/services/toast';
import { Confirm } from '../../../../shared/services/confirm';
import { Modal, Stat } from '../../../../shared/components/ui/ui';
import { temporaryPassword } from '../../../../shared/pipes/format';

@Component({
  selector: 'app-team',
  imports: [FormsModule, Modal, Stat],
  template: `
    @if (ctx.building(); as b) {
      <div class="page-head"><div><h1>Equipo y cupos</h1><p>Administradores y cupos de usuarios de {{ b.name }}.</p></div></div>
      <div class="grid c3" style="margin-bottom:16px">
        <app-stat label="Propietarios e inquilinos" [value]="b.residentsUsed + ' de ' + b.residentLimit" icon="group" [color]="b.residentsUsed >= b.residentLimit ? 'red' : 'blue'" />
        <app-stat label="Administradores" [value]="b.adminsUsed + ' de ' + b.adminLimit" icon="supervisor_account" [color]="b.adminsUsed >= b.adminLimit ? 'amber' : 'green'" />
        <app-stat label="Pago mensual" [value]="b.premium ? 'S/ ' + b.monthlyAmount : 'Gratis'" icon="payments" />
      </div>

      @if (!b.premium) { <div class="alert warn"><span class="material-icons">lock</span>Los co-administradores y las cuentas de residentes son del plan Premium de este edificio (S/ 250 al mes: 3 administradores y 30 usuarios).</div> }

      <div class="card" style="margin-bottom:16px">
        <div class="card-head"><h2 style="font-size:18px">Administradores</h2>
          @if (titular() && b.premium) { <button class="btn primary sm" (click)="openForm()" [disabled]="b.adminsUsed >= b.adminLimit"><span class="material-icons">person_add</span> Agregar co-administrador</button> }</div>
        @for (id of adminIds(); track id) {
          <div class="list-item"><div style="flex:1"><strong>{{ ctx.userName(id) }}</strong><div class="small muted">{{ id === b.adminId ? 'Titular: paga el plan y gestiona el equipo' : 'Co-administrador' }}</div></div>
            @if (titular() && id !== b.adminId) { <button class="btn sm" (click)="remove(id)">Quitar</button> }</div> }
      </div>

      @if (b.premium) {
        <div class="card card-pad">
          <h2 style="font-size:18px;margin-bottom:6px">¿Necesitas más usuarios?</h2>
          <p class="muted" style="margin-bottom:12px">Cada usuario extra (residente o administrador) cuesta S/ 15 al mes. El administrador de Edifika registra el cobro y los habilita.</p>
          @if (b.requestedResidents + b.requestedAdmins > 0) { <div class="alert info"><span class="material-icons">hourglass_top</span>Solicitud pendiente: {{ b.requestedResidents }} residente(s) y {{ b.requestedAdmins }} administrador(es) extra, S/ {{ (b.requestedResidents + b.requestedAdmins) * 15 }} al mes.</div> }
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
            <div class="field"><label>Residentes extra</label><input class="input" type="number" min="0" max="200" [(ngModel)]="extraResidents" /></div>
            <div class="field"><label>Administradores extra</label><input class="input" type="number" min="0" max="20" [(ngModel)]="extraAdmins" /></div>
            <button class="btn primary" (click)="request()" [disabled]="!(extraResidents + extraAdmins > 0)">Pedir (S/ {{ (extraResidents + extraAdmins) * 15 }} al mes)</button>
          </div>
        </div>
      }

      @if (form(); as f) {
        <app-modal title="Agregar co-administrador" (closed)="form.set(null)">
          <form id="co" (ngSubmit)="save()" novalidate><div class="form-grid">
            <div class="field full"><label>Nombre completo</label><input class="input" name="n" [(ngModel)]="f.fullName" /></div>
            <div class="field full"><label>Correo</label><input class="input" name="e" type="email" [(ngModel)]="f.email" /></div>
            <div class="field"><label>Celular</label><input class="input" name="p" [(ngModel)]="f.phone" placeholder="9XXXXXXXX" /></div>
            <div class="field"><label>DNI</label><input class="input" name="d" [(ngModel)]="f.documentNumber" /></div></div></form>
          <ng-container footer><button class="btn" (click)="form.set(null)">Cancelar</button><button class="btn primary" type="submit" form="co" [disabled]="saving()">Crear acceso</button></ng-container>
        </app-modal>
      }
      @if (created(); as c) {
        <app-modal title="Acceso creado" (closed)="created.set(null)">
          <p>Compártelo ahora; la contraseña no se vuelve a mostrar.</p>
          <p style="margin-top:10px">Correo: <strong>{{ c.email }}</strong><br />Contraseña: <strong class="mono">{{ c.password }}</strong></p>
          <ng-container footer><a class="btn" target="_blank" rel="noopener" [href]="'https://wa.me/51' + c.phone + '?text=' + share(c)">WhatsApp</a><button class="btn primary" (click)="created.set(null)">Listo</button></ng-container>
        </app-modal>
      }
    }`
})
export class Team {
  ctx = inject(Ctx);
  private auth = inject(Auth); private api = inject(Api); private toast = inject(Toast); private confirm = inject(Confirm);
  titular = computed(() => this.ctx.building()?.adminId === this.auth.userId());
  adminIds = signal<number[]>([]); saving = signal(false);
  form = signal<{ fullName: string; email: string; phone: string; documentNumber: string } | null>(null);
  created = signal<{ email: string; password: string; phone: string } | null>(null);
  extraResidents = 0; extraAdmins = 0;

  constructor() { effect(() => { const b = this.ctx.buildingId(); if (b) untracked(() => this.load()); }); }

  load() {
    this.api.get<number[]>(`/residential/buildings/${this.ctx.buildingId()}/admins`).subscribe(a => this.adminIds.set(a));
    this.ctx.loadUsers();
  }
  private refresh() { this.ctx.reloadBuildings(); this.load(); }

  openForm() { this.form.set({ fullName: '', email: '', phone: '', documentNumber: '' }); }
  save() {
    const f = this.form()!;
    const password = temporaryPassword();
    this.saving.set(true);
    const done = () => this.saving.set(false);
    this.api.post<{ id: number }>('/users', { ...f, documentType: 'DNI', password, roles: ['ADMIN'] }).subscribe({
      next: u => this.api.post(`/residential/buildings/${this.ctx.buildingId()}/admins`, { userId: u.id }).subscribe({
        next: () => { done(); this.form.set(null); this.created.set({ email: f.email, password, phone: f.phone }); this.refresh(); },
        error: done
      }),
      error: done
    });
  }
  share(c: { email: string; password: string }) { return encodeURIComponent(`Tu acceso de administrador en Edifika:\nCorreo: ${c.email}\nContraseña: ${c.password}`); }

  async remove(id: number) {
    if (!(await this.confirm.ask('Quitar co-administrador', `${this.ctx.userName(id)} dejará de ver este edificio.`, 'Quitar', true))) return;
    this.api.delete(`/residential/buildings/${this.ctx.buildingId()}/admins/${id}`).subscribe(() => { this.toast.success('Co-administrador retirado'); this.refresh(); });
  }
  request() {
    this.api.post(`/residential/buildings/${this.ctx.buildingId()}/extras-request`, { residents: this.extraResidents, admins: this.extraAdmins })
      .subscribe(() => { this.toast.success('Solicitud enviada'); this.extraResidents = 0; this.extraAdmins = 0; this.ctx.reloadBuildings(); });
  }
}
