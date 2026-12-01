import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '../../services/auth';
import { HttpErrorResponse } from '@angular/common/http';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="auth">
      <section class="auth-hero">
        <div class="brand" style="padding:0"><span class="brand-name" style="color:#fff">Edifika</span><span class="brand-sub" style="color:#f3d9f5">Residential Platform</span></div>
        <div>
          <h2>La administración de tu edificio, en un solo lugar.</h2>
          <ul>
            <li><span class="material-icons">check_circle</span> Cobros, pagos y recibos al día</li>
            <li><span class="material-icons">check_circle</span> Reservas de áreas comunes sin cruces</li>
            <li><span class="material-icons">check_circle</span> Comunicados y reportes claros</li>
          </ul>
        </div>
        <span class="small" style="opacity:.7">© Edifika</span>
      </section>
      <section class="auth-form">
        <form class="box" #f="ngForm" (ngSubmit)="submit(f.valid)" [class.was-submitted]="f.submitted" novalidate>
          <h1>Iniciar sesión</h1>
          <p class="muted" style="margin-bottom:22px">Ingresa con tu correo y contraseña.</p>
          @if (error()) { <div class="alert error"><span class="material-icons">error</span>{{ error() }}</div> }
          <div class="field">
            <label for="email">Correo electrónico</label>
            <input id="email" class="input" name="email" type="email" [(ngModel)]="email" required email autocomplete="username" placeholder="tu@correo.com" />
            @if (f.submitted && !email) { <span class="err">Ingresa tu correo.</span> }
          </div>
          <div class="field">
            <label for="password">Contraseña</label>
            <input id="password" class="input" name="password" [type]="show() ? 'text' : 'password'" [(ngModel)]="password" required autocomplete="current-password" />
            @if (f.submitted && !password) { <span class="err">Ingresa tu contraseña.</span> }
            <label class="check small muted"><input type="checkbox" [checked]="show()" (change)="show.set(!show())" /> Mostrar contraseña</label>
          </div>
          <button class="btn primary" style="width:100%;justify-content:center;padding:10px" [disabled]="loading()">{{ loading() ? 'Ingresando…' : 'Ingresar' }}</button>
          <p class="muted" style="margin-top:18px;text-align:center">¿Administras un edificio en San Miguel? <a routerLink="/register">Crea tu cuenta</a></p>
        </form>
      </section>
    </div>`
})
export class Login {
  private auth = inject(Auth);
  private router = inject(Router);
  email = '';
  password = '';
  loading = signal(false);
  show = signal(false);
  error = signal('');

  submit(valid: boolean | null) {
    this.error.set('');
    if (!valid || !this.email || !this.password) return;
    this.loading.set(true);
    this.auth.signIn(this.email.trim(), this.password).subscribe({
      next: () => this.router.navigate([this.auth.isSuperAdmin() ? '/app/admins' : '/app/dashboard']),
      error: (e: HttpErrorResponse) => {
        this.loading.set(false);
        if (e.message === 'MOBILE_ONLY') { this.error.set('Tu cuenta es de propietario o inquilino: ingresa desde la aplicación móvil de Edifika (próximamente).'); return; }
        const m = typeof e.error === 'string' ? e.error : e.error?.message;
        this.error.set(e.status === 0 ? 'No se pudo conectar con el servidor.' : (m && m.includes('desactivada') ? m : 'Correo o contraseña incorrectos.'));
      }
    });
  }
}
