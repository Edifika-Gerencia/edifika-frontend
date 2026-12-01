import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../../../shared/services/api';
import { Auth } from '../../../auth/services/auth';
import { Ctx } from '../../../../core/services/context';
import { Toast } from '../../../../shared/services/toast';
import { User } from '../../model/user.model';
import { DmyPipe } from '../../../../shared/pipes/format';

const nameOk = (v: string) => /^[a-zA-ZáéíóúÁÉÍÓÚñÑ ]{3,}$/.test(v.trim());
const emailOk = (v: string) => /^[^@\s]+@[^@\s]+\.[a-zA-Z]{2,}$/.test(v);
const phoneOk = (v: string) => /^9\d{8}$/.test(v.replace(/[\s\-]/g, '').replace(/^\+?51/, ''));
const pwOk = (v: string) => v.length >= 8 && /[A-Z]/.test(v) && /[^A-Za-z0-9]/.test(v);

@Component({
  selector: 'app-profile',
  imports: [FormsModule, DmyPipe],
  template: `
    <div class="page-head"><div><h1>Mi perfil</h1><p>Actualiza tus datos de contacto y tu contraseña.</p></div></div>
    <div class="grid c-main">
      <div class="card card-pad">
        <h2 style="margin-bottom:14px">Datos personales</h2>
        @if (u(); as m) {
          <form (ngSubmit)="save()" novalidate>
            <div class="form-grid">
              <div class="field full"><label>Nombre completo</label><input class="input" name="fn" [(ngModel)]="m.fullName" />@if (tried() && !nameOk(m.fullName)) { <span class="err">Solo letras y espacios (mínimo 3).</span> }</div>
              <div class="field"><label>Correo</label><input class="input" name="em" type="email" [(ngModel)]="m.email" />@if (tried() && !emailOk(m.email)) { <span class="err">Correo inválido.</span> }</div>
              <div class="field"><label>Teléfono</label><input class="input" name="ph" [(ngModel)]="m.phone" />@if (tried() && !phoneOk(m.phone)) { <span class="err">9 dígitos, empezando con 9.</span> }</div>
              <div class="field full"><label>Nueva contraseña <span class="muted">(déjala vacía para no cambiarla)</span></label><input class="input" name="pw" type="password" [(ngModel)]="pw" autocomplete="new-password" />
                @if (tried() && pw && !pwOk(pw)) { <span class="err">Mínimo 8 caracteres, una mayúscula y un símbolo.</span> }</div>
            </div>
            <button class="btn primary" [disabled]="saving()">Guardar cambios</button>
          </form>
        }
      </div>
      <div class="card card-pad">
        <h2 style="margin-bottom:10px">Mis departamentos</h2>
        @for (m of ctx.myUnits(); track m.idUserUnit) { <div class="list-item" style="padding-left:0"><span class="material-icons muted">meeting_room</span><div style="flex:1"><strong>Depto. {{ m.unitNumber }}</strong><div class="small muted">{{ m.relationType === 'OWNER' ? 'Propietario' : m.relationType === 'TENANT' ? 'Inquilino' : 'Poseedor' }} · desde {{ m.startDate | dmy }}</div></div></div> }
        @empty { <p class="muted">{{ auth.isAdmin() ? 'Cuenta de administración.' : 'Aún no tienes un departamento asignado.' }}</p> }
      </div>
    </div>`
})
export class Profile implements OnInit {
  nameOk = nameOk; emailOk = emailOk; phoneOk = phoneOk; pwOk = pwOk;
  auth = inject(Auth); ctx = inject(Ctx);
  private api = inject(Api); private toast = inject(Toast);
  u = signal<User | null>(null); pw = ''; tried = signal(false); saving = signal(false);
  ngOnInit() { this.api.get<User>(`/users/${this.auth.userId()}`).subscribe(u => this.u.set(u)); }
  save() {
    this.tried.set(true);
    const m = this.u()!;
    const okPw = !this.pw || (this.pw.length >= 8 && /[A-Z]/.test(this.pw) && /[^A-Za-z0-9]/.test(this.pw));
    if (!/^[a-zA-ZáéíóúÁÉÍÓÚñÑ ]{3,}$/.test(m.fullName.trim()) || !/^[^@\s]+@[^@\s]+\.[a-zA-Z]{2,}$/.test(m.email) || !/^9\d{8}$/.test(m.phone.replace(/[\s\-]/g, '').replace(/^\+?51/, '')) || !okPw) return;
    this.saving.set(true);
    this.api.put<User>(`/users/${m.id}`, { fullName: m.fullName.trim(), email: m.email.trim(), phone: m.phone, documentType: m.documentType, documentNumber: m.documentNumber, password: this.pw || null }).subscribe({
      next: u => {
        this.saving.set(false); this.pw = ''; this.tried.set(false); this.u.set(u); this.toast.success('Perfil actualizado');
        const s = this.auth.session(); if (s) { const n = { ...s, fullName: u.fullName, email: u.email }; localStorage.setItem('edifika_session', JSON.stringify(n)); this.auth.session.set(n); }
      }, error: () => this.saving.set(false)
    });
  }
}
