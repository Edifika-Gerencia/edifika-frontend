import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Auth } from '../../services/auth';
import { Toast } from '../../../../shared/services/toast';

@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="auth">
      <section class="auth-hero">
        <div class="brand" style="padding:0"><span class="brand-name" style="color:#fff">Edifika</span><span class="brand-sub" style="color:#f3d9f5">Residential Platform</span></div>
        <div><h2>Administra tu edificio en San Miguel.</h2>
          <ul><li><span class="material-icons">check_circle</span> Carga tus datos desde Excel</li>
          <li><span class="material-icons">check_circle</span> Controla los gastos y envía comunicados</li>
          <li><span class="material-icons">check_circle</span> Con Premium: cobros, conciliación, reservas y proyección IA</li></ul></div>
        <span class="small" style="opacity:.7">Cuenta para administradores de edificios. Empiezas con el plan Gratis.</span>
      </section>
      <section class="auth-form">
        <form class="box" style="max-width:460px" (ngSubmit)="submit()" novalidate>
          <h1>Registro</h1>
          <p class="muted" style="margin-bottom:18px">Completa tus datos de administrador.</p>
          @if (serverError()) { <div class="alert error"><span class="material-icons">error</span>{{ serverError() }}</div> }
          <div class="form-grid">
            <div class="field full"><label>Nombre completo</label>
              <input class="input" name="fullName" [(ngModel)]="m.fullName" />
              @if (touched() && e().fullName) { <span class="err">{{ e().fullName }}</span> }</div>
            <div class="field full"><label>Correo electrónico</label>
              <input class="input" name="email" type="email" [(ngModel)]="m.email" />
              @if (touched() && e().email) { <span class="err">{{ e().email }}</span> }</div>
            <div class="field"><label>Teléfono (celular)</label>
              <input class="input" name="phone" [(ngModel)]="m.phone" placeholder="9XXXXXXXX" inputmode="numeric" />
              @if (touched() && e().phone) { <span class="err">{{ e().phone }}</span> }</div>
            <div class="field"><label>Tipo de documento</label>
              <select class="input" name="dt" [(ngModel)]="m.documentType"><option value="DNI">DNI</option><option value="CE">Carné de extranjería</option><option value="PASAPORTE">Pasaporte</option></select></div>
            <div class="field"><label>N.º de documento</label>
              <input class="input" name="dn" [(ngModel)]="m.documentNumber" />
              @if (touched() && e().documentNumber) { <span class="err">{{ e().documentNumber }}</span> }</div>
            <div class="field full"><label>Contraseña</label>
              <input class="input" name="pw" type="password" [(ngModel)]="m.password" autocomplete="new-password" />
              <span class="hint">Mínimo 8 caracteres, una mayúscula y un símbolo (!&#64;#$…). No debe contener tu nombre ni tu correo.</span>
              @if (touched() && e().password) { <span class="err">{{ e().password }}</span> }</div>
            <div class="field full"><label>Confirmar contraseña</label>
              <input class="input" name="pw2" type="password" [(ngModel)]="m.confirm" autocomplete="new-password" />
              @if (touched() && e().confirm) { <span class="err">{{ e().confirm }}</span> }</div>
          </div>
          <button class="btn primary" style="width:100%;justify-content:center;padding:10px" [disabled]="loading()">{{ loading() ? 'Creando cuenta…' : 'Crear cuenta' }}</button>
          <p class="muted" style="margin-top:16px;text-align:center">¿Ya tienes cuenta? <a routerLink="/login">Inicia sesión</a></p>
        </form>
      </section>
    </div>`
})
export class Register {
  private auth = inject(Auth);
  private router = inject(Router);
  private toast = inject(Toast);
  m = { fullName: '', email: '', phone: '', documentType: 'DNI', documentNumber: '', password: '', confirm: '' };
  loading = signal(false);
  touched = signal(false);
  serverError = signal('');

  e() {
    const m = this.m, r: Record<string, string> = {};
    if (m.fullName.trim().length < 3) r['fullName'] = 'Ingresa tu nombre completo (mínimo 3 letras).';
    else if (!/^[a-zA-ZáéíóúÁÉÍÓÚñÑ ]+$/.test(m.fullName)) r['fullName'] = 'El nombre solo puede tener letras y espacios.';
    if (!/^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$/.test(m.email.trim())) r['email'] = 'Ingresa un correo válido.';
    const ph = m.phone.replace(/[\s\-]/g, '').replace(/^\+?51/, '');
    if (!/^9\d{8}$/.test(ph)) r['phone'] = 'El celular debe tener 9 dígitos y empezar con 9.';
    const d = m.documentNumber.trim();
    if (!d) r['documentNumber'] = 'Ingresa tu número de documento.';
    else if (m.documentType === 'DNI' && !/^\d{8}$/.test(d)) r['documentNumber'] = 'El DNI debe tener 8 dígitos.';
    else if (m.documentType === 'CE' && !/^[a-zA-Z0-9]{9,12}$/.test(d)) r['documentNumber'] = 'El CE debe tener entre 9 y 12 caracteres.';
    else if (m.documentType === 'PASAPORTE' && !/^[a-zA-Z0-9]{6,12}$/.test(d)) r['documentNumber'] = 'El pasaporte debe tener entre 6 y 12 caracteres.';
    const p = m.password;
    if (p.length < 8) r['password'] = 'Mínimo 8 caracteres.';
    else if (!/[A-Z]/.test(p)) r['password'] = 'Incluye al menos una mayúscula.';
    else if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(p)) r['password'] = 'Incluye al menos un símbolo especial.';
    else if (m.fullName.trim() && p.toLowerCase().includes(m.fullName.trim().split(' ')[0].toLowerCase())) r['password'] = 'La contraseña no puede contener tu nombre.';
    else if (m.email.includes('@') && p.toLowerCase().includes(m.email.split('@')[0].toLowerCase())) r['password'] = 'La contraseña no puede contener tu correo.';
    if (m.confirm !== p) r['confirm'] = 'Las contraseñas no coinciden.';
    return r;
  }

  submit() {
    this.touched.set(true);
    this.serverError.set('');
    if (Object.keys(this.e()).length) return;
    this.loading.set(true);
    const m = this.m;
    this.auth.signUp({ fullName: m.fullName.trim(), email: m.email.trim(), password: m.password, phone: m.phone, documentType: m.documentType, documentNumber: m.documentNumber.trim() })
      .subscribe({
        next: () => { this.toast.success('Cuenta creada. Ya puedes iniciar sesión.'); this.router.navigate(['/login']); },
        error: (e: HttpErrorResponse) => { this.loading.set(false); this.serverError.set(typeof e.error === 'string' ? e.error : (e.error?.message ?? 'No se pudo crear la cuenta.')); }
      });
  }
}
