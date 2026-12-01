import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../../../../shared/services/api';
import { Ctx } from '../../../../core/services/context';
import { Confirm } from '../../../../shared/services/confirm';
import { Toast } from '../../../../shared/services/toast';
import { Auth } from '../../../auth/services/auth';
import { User } from '../../model/user.model';
import { Empty, Modal } from '../../../../shared/components/ui/ui';

const RL: Record<string, string> = { ADMIN: 'Administrador', OWNER: 'Propietario', TENANT: 'Inquilino' };

import { ContextMenu, MenuItem } from '../../../../shared/services/context-menu';

@Component({
  selector: 'app-users',
  imports: [FormsModule, RouterLink, Modal, Empty],
  template: `
    <div class="page-head"><div><h1>Residentes</h1><p>Cuentas de propietarios e inquilinos. Ingresarán desde la app móvil. @if (ctx.building(); as b) { <strong>{{ b.name }}: {{ b.residentsUsed }} de {{ b.residentLimit }} cupos usados</strong> (el cupo se ocupa al asignar un departamento). }</p></div>
      <div class="actions">@if (ctx.premium()) { <button class="btn primary" (click)="open()"><span class="material-icons">person_add</span> Nuevo residente</button> }
        @else { <a class="btn" routerLink="/app/premium"><span class="material-icons">lock</span> Crear residentes es Premium (por edificio)</a> }</div></div>
    <div class="card">
      <div class="toolbar">
        <div class="search"><span class="material-icons">search</span><input class="input" placeholder="Buscar por nombre, correo o documento" [ngModel]="q()" (ngModelChange)="q.set($event)" /></div>
        <select class="input" [ngModel]="role()" (ngModelChange)="role.set($event)"><option value="">Todos los roles</option><option value="OWNER">Propietarios</option><option value="TENANT">Inquilinos</option></select>
      </div>
      @if (!filtered().length) { <app-empty icon="group" text="No hay usuarios para mostrar." /> } @else {
      <div class="table-wrap"><table class="table"><thead><tr><th>Nombre</th><th>Correo</th><th>Teléfono</th><th>Documento</th><th>Rol</th><th>Estado</th><th></th></tr></thead>
        <tbody>@for (u of filtered(); track u.id) {
          <tr (contextmenu)="cm.show($event, menu(u))"><td><strong>{{ u.fullName }}</strong></td><td>{{ u.email }}</td><td>{{ u.phone }}</td><td>{{ u.documentType }} {{ u.documentNumber }}</td>
            <td>@for (r of u.roles; track r) { <span class="badge purple">{{ RL[r] }}</span> }</td>
            <td>@if (u.status === 'INACTIVE') { <span class="badge red">Inactivo</span> } @else { <span class="badge green">Activo</span> }</td>
            <td class="right nowrap">@if (u.id !== auth.userId()) {
              <button class="btn sm" (click)="toggle(u)">{{ u.status === 'INACTIVE' ? 'Activar' : 'Desactivar' }}</button> }</td></tr>}</tbody></table></div> }
      <div class="table-foot"><span>{{ filtered().length }} usuario(s)</span></div>
    </div>
    @if (form(); as f) {
      <app-modal title="Nuevo usuario" (closed)="form.set(null)">
        <form id="uf" (ngSubmit)="save()" novalidate>
          <div class="form-grid">
            <div class="field full"><label>Nombre completo</label><input class="input" name="fn" [(ngModel)]="f.fullName" />@if (tried() && err().fullName) { <span class="err">{{ err().fullName }}</span> }</div>
            <div class="field full"><label>Correo electrónico</label><input class="input" name="em" type="email" [(ngModel)]="f.email" />@if (tried() && err().email) { <span class="err">{{ err().email }}</span> }</div>
            <div class="field"><label>Teléfono</label><input class="input" name="ph" [(ngModel)]="f.phone" placeholder="9XXXXXXXX" />@if (tried() && err().phone) { <span class="err">{{ err().phone }}</span> }</div>
            <div class="field"><label>Rol</label><select class="input" name="rl" [(ngModel)]="f.role"><option value="TENANT">Inquilino</option><option value="OWNER">Propietario</option></select></div>
            <div class="field"><label>Documento</label><select class="input" name="dt" [(ngModel)]="f.documentType"><option value="DNI">DNI</option><option value="CE">CE</option><option value="PASAPORTE">Pasaporte</option></select></div>
            <div class="field"><label>N.º</label><input class="input" name="dn" [(ngModel)]="f.documentNumber" />@if (tried() && err().documentNumber) { <span class="err">{{ err().documentNumber }}</span> }</div>
            <div class="field full"><label>Contraseña inicial</label><input class="input" name="pw" type="password" [(ngModel)]="f.password" autocomplete="new-password" /><span class="hint">8+ caracteres, una mayúscula y un símbolo. No debe contener el nombre ni el correo.</span>@if (tried() && err().password) { <span class="err">{{ err().password }}</span> }</div>
          </div>
        </form>
        <ng-container footer><button class="btn" (click)="form.set(null)">Cancelar</button><button class="btn primary" type="submit" form="uf" [disabled]="saving()">Crear usuario</button></ng-container>
      </app-modal>
    }`
})
export class Users {
  ctx = inject(Ctx); auth = inject(Auth);
  private api = inject(Api); private toast = inject(Toast); private confirm = inject(Confirm);
  RL = RL;
  q = signal(''); role = signal('');
  tried = signal(false); saving = signal(false);
  form = signal<{ fullName: string; email: string; phone: string; role: string; documentType: string; documentNumber: string; password: string } | null>(null);

  filtered = computed(() => {
    const q = this.q().toLowerCase().trim();
    return this.ctx.users().filter(u => u.id !== this.auth.userId() && !u.roles.includes('ADMIN') && (!this.role() || u.roles.includes(this.role() as never)) && (!q || (u.fullName + u.email + u.documentNumber).toLowerCase().includes(q)));
  });
  open() { this.tried.set(false); this.form.set({ fullName: '', email: '', phone: '', role: 'TENANT', documentType: 'DNI', documentNumber: '', password: '' }); }
  err() {
    const m = this.form(); const r: Record<string, string> = {};
    if (!m) return r;
    if (!/^[a-zA-ZáéíóúÁÉÍÓÚñÑ ]{3,}$/.test(m.fullName.trim())) r['fullName'] = 'Solo letras y espacios (mínimo 3).';
    if (!/^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/.test(m.email.trim())) r['email'] = 'Correo inválido.';
    if (!/^9\d{8}$/.test(m.phone.replace(/[\s\-]/g, '').replace(/^\+?51/, ''))) r['phone'] = '9 dígitos, empezando con 9.';
    const d = m.documentNumber.trim();
    if (m.documentType === 'DNI' ? !/^\d{8}$/.test(d) : m.documentType === 'CE' ? !/^[a-zA-Z0-9]{9,12}$/.test(d) : !/^[a-zA-Z0-9]{6,12}$/.test(d)) r['documentNumber'] = 'Número de documento inválido.';
    const p = m.password;
    if (p.length < 8 || !/[A-Z]/.test(p) || !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(p)) r['password'] = 'Mínimo 8 caracteres, una mayúscula y un símbolo.';
    else if (m.fullName.trim() && p.toLowerCase().includes(m.fullName.trim().split(' ')[0].toLowerCase())) r['password'] = 'No puede contener el nombre.';
    else if (m.email.includes('@') && p.toLowerCase().includes(m.email.split('@')[0].toLowerCase())) r['password'] = 'No puede contener el correo.';
    return r;
  }
  save() {
    this.tried.set(true);
    if (Object.keys(this.err()).length) return;
    const m = this.form()!;
    this.saving.set(true);
    this.api.post('/users', { fullName: m.fullName.trim(), email: m.email.trim(), password: m.password, phone: m.phone, documentType: m.documentType, documentNumber: m.documentNumber.trim(), roles: [m.role] })
      .subscribe({ next: () => { this.saving.set(false); this.form.set(null); this.toast.success('Usuario creado'); this.ctx.loadUsers(); }, error: () => this.saving.set(false) });
  }
  async toggle(u: User) {
    const off = u.status !== 'INACTIVE';
    if (off && !(await this.confirm.ask('Desactivar usuario', `${u.fullName} no podrá iniciar sesión.`, 'Desactivar', true))) return;
    this.api.patch(`/users/${u.id}/status`, {}, { active: !off }).subscribe(() => { this.toast.success(off ? 'Usuario desactivado' : 'Usuario activado'); this.ctx.loadUsers(); });
  }

  cm = inject(ContextMenu);
  menu(u: User): MenuItem[] {
    if (u.id === this.auth.userId()) return [];
    const off = u.status !== 'INACTIVE';
    return [{ label: off ? 'Desactivar usuario' : 'Activar usuario', icon: off ? 'person_off' : 'person', danger: off, run: () => this.toggle(u) }];
  }
}
