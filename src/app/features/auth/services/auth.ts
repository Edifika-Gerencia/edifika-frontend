import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { Api } from '../../../shared/services/api';
import { Role, Session } from '../model/session.model';

const KEY = 'edifika_session';

@Injectable({ providedIn: 'root' })
export class Auth {
  private api = inject(Api);
  private router = inject(Router);

  readonly session = signal<Session | null>(this.restore());
  readonly isAdmin = computed(() => !!this.session()?.roles?.includes('ADMIN'));
  readonly isSuperAdmin = computed(() => !!this.session()?.roles?.includes('SUPERADMIN'));
  readonly userId = computed(() => this.session()?.id ?? 0);

  private restore(): Session | null {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null;
      if (!s || this.expired(s.token)) { localStorage.removeItem(KEY); return null; }
      return s;
    } catch { return null; }
  }

  private expired(token: string): boolean {
    try {
      const exp = JSON.parse(atob(token.split('.')[1])).exp;
      return !!exp && Date.now() >= exp * 1000;
    } catch { return true; }
  }

  isLoggedIn(): boolean {
    const s = this.session();
    if (!s) return false;
    if (this.expired(s.token)) { this.clear(); return false; }
    return true;
  }
  token(): string | null { return this.session()?.token ?? null; }
  hasRole(r: Role): boolean { return !!this.session()?.roles?.includes(r); }

  signIn(email: string, password: string) {
    return this.api.post<Session>('/authentication/sign-in', { email, password }).pipe(tap(s => {
      // la web es solo para administradores; propietarios e inquilinos usaran la app movil
      if (!s.roles.some(r => r === 'ADMIN' || r === 'SUPERADMIN')) throw new Error('MOBILE_ONLY');
      localStorage.setItem(KEY, JSON.stringify(s));
      this.session.set(s);
    }));
  }
  signUp(payload: unknown) { return this.api.post('/authentication/sign-up', payload); }

  clear() { localStorage.removeItem(KEY); this.session.set(null); }
  logout() { this.clear(); this.router.navigate(['/login']); }
}
