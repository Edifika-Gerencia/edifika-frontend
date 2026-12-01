import { Component, OnInit, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from '../../../features/auth/services/auth';
import { Ctx } from '../../services/context';
import { Api } from '../../../shared/services/api';
import { AppNotification } from '../../../features/communications/model/communication.model';

interface NavItem { path: string; label: string; icon: string; premium?: boolean; }

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="shell">
      @if (open()) { <div class="scrim" (click)="open.set(false)"></div> }
      <aside class="sidebar" [class.open]="open()">
        <div class="brand"><span class="brand-name">Edifika</span><span class="brand-sub">Residential Platform</span></div>
        <nav class="nav" (click)="closeIfLink($event)">
          @for (g of groups(); track g.title) {
            @if (g.flat) {
              @for (i of g.items; track i.path) {
                <a [routerLink]="'/app/' + i.path" routerLinkActive="active"><span class="material-icons">{{ i.icon }}</span>{{ i.label }}@if (locked(i)) { <span class="material-icons" style="margin-left:auto;font-size:15px;opacity:.6" title="Plan Premium">lock</span> }</a>
              }
            } @else {
              <button type="button" class="nav-group" [class.open]="isOpen(g.title)" [class.has-active]="hasActive(g)" (click)="toggle(g.title)" [attr.aria-expanded]="isOpen(g.title)">
                <span class="material-icons">{{ g.icon }}</span><span class="g-title">{{ g.title }}</span>
                <span class="material-icons chev">expand_more</span>
              </button>
              <div class="nav-sub" [class.open]="isOpen(g.title)"><div class="nav-sub-inner">
                @for (i of g.items; track i.path) {
                  <a [routerLink]="'/app/' + i.path" routerLinkActive="active"><span class="material-icons">{{ i.icon }}</span>{{ i.label }}@if (locked(i)) { <span class="material-icons" style="margin-left:auto;font-size:15px;opacity:.6" title="Plan Premium">lock</span> }</a>
                }
              </div></div>
            }
          }
        </nav>
        <div class="sidebar-foot">
          <a routerLink="/app/profile" routerLinkActive="active"><span class="material-icons">settings</span>Mi perfil</a>
          <button (click)="auth.logout()"><span class="material-icons">logout</span>Cerrar sesión</button>
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <button class="btn icon menu-btn" (click)="open.set(!open())" aria-label="Menú"><span class="material-icons">menu</span></button>
          @if (auth.isAdmin() && ctx.buildings().length) {
            <span class="material-icons muted">domain</span>
            <select class="input" style="width:auto;max-width:260px" [value]="ctx.buildingId()" (change)="ctx.select(+$any($event.target).value)" aria-label="Edificio">
              @for (b of ctx.buildings(); track b.idBuilding) { <option [value]="b.idBuilding" [selected]="b.idBuilding === ctx.buildingId()">{{ b.name }}</option> }
            </select>
          } @else if (ctx.building(); as b) {
            <span class="material-icons muted">domain</span><strong>{{ b.name }}</strong>
          }
          <span class="spacer"></span>
          @if (auth.isAdmin() && ctx.building()) { <a routerLink="/app/premium" class="badge" [class.green]="ctx.premium()" [class.amber]="!ctx.premium()">{{ ctx.premium() ? 'Premium' : 'Plan Gratis' }}</a> }
          <a class="btn ghost icon" routerLink="/app/notifications" title="Notificaciones" style="position:relative">
            <span class="material-icons">notifications</span>
            @if (unread() > 0) { <span style="position:absolute;top:4px;right:5px;width:9px;height:9px;border-radius:50%;background:#dc2626"></span> }
          </a>
          <a class="avatar" routerLink="/app/profile" [title]="auth.session()?.fullName ?? ''">{{ initials() }}</a>
        </header>
        <main class="content">
          @if (!ctx.ready() && auth.isAdmin()) { <div class="spinner"></div> }
          @else if (auth.isAdmin() && !ctx.buildingId() && needsBuilding()) {
            <div class="card card-pad">
              <h2>Aún no registraste tu edificio</h2>
              <p class="muted" style="margin:6px 0 14px">Regístralo para cargar tus departamentos, residentes y gastos.</p>
              <a class="btn primary" routerLink="/app/properties">Registrar mi edificio</a>
            </div>
          } @else if (paywall()) {
            <div class="card card-pad">
              <h2><span class="material-icons" style="vertical-align:middle">lock</span> Función Premium</h2>
              <p class="muted" style="margin:8px 0 14px">{{ ctx.building()?.name }} está en el plan Gratis. Premium se paga por edificio: S/ 250 al mes o S/ 2,800 al año.</p>
              <a class="btn primary" routerLink="/app/premium">Ver mi plan</a>
            </div>
          } @else {
            @if (auth.isAdmin() && expiresIn() !== null && expiresIn()! <= 7) {
              <div class="alert" [class.warn]="expiresIn()! >= 0" [class.error]="expiresIn()! < 0"><span class="material-icons">schedule</span>
                {{ expiresIn()! >= 0 ? 'El Premium de este edificio vence en ' + expiresIn() + ' día(s). Coordina la renovación.' : 'El Premium venció. Tienes 5 días de gracia; renueva para no perder las funciones.' }}</div>
            }
            <router-outlet />
          }
        </main>
      </div>
    </div>`
})
export class Shell implements OnInit {
  auth = inject(Auth);
  ctx = inject(Ctx);
  private api = inject(Api);
  private router = inject(Router);
  open = signal(false);
  private openGroups = signal<Record<string, boolean>>(this.loadGroups());
  private url = signal(this.router.url);
  private loadGroups(): Record<string, boolean> { try { return JSON.parse(localStorage.getItem('edifika_nav') ?? '{}'); } catch { return {}; } }
  isOpen(t: string) { return !!this.openGroups()[t]; }
  toggle(t: string) {
    const v = { ...this.openGroups(), [t]: !this.openGroups()[t] };
    this.openGroups.set(v);
    try { localStorage.setItem('edifika_nav', JSON.stringify(v)); } catch { /* sin almacenamiento */ }
  }
  hasActive(g: { items: NavItem[] }) { return g.items.some(i => this.url().includes('/app/' + i.path)); }
  /** Cierra el menú móvil solo al elegir una pantalla (no al abrir/cerrar un módulo). */
  closeIfLink(e: Event) { if ((e.target as HTMLElement).closest('a')) this.open.set(false); }
  unread = signal(0);

  private nav: { title: string; icon: string; flat?: boolean; items: NavItem[] }[] = [
    { title: 'General', icon: 'dashboard', flat: true, items: [{ path: 'dashboard', label: 'Panel', icon: 'dashboard' }, { path: 'import', label: 'Carga de datos', icon: 'upload_file' }] },
    {
      title: 'Administración', icon: 'admin_panel_settings', items: [
        { path: 'properties', label: 'Edificios y unidades', icon: 'apartment' },
        { path: 'users', label: 'Residentes', icon: 'group' },
        { path: 'team', label: 'Equipo y cupos', icon: 'badge' },
        { path: 'premium', label: 'Mi plan', icon: 'workspace_premium' }
      ]
    },
    {
      title: 'Finanzas', icon: 'account_balance_wallet', items: [
        { path: 'expenses', label: 'Gastos', icon: 'shopping_cart' },
        { path: 'fees', label: 'Cobros', icon: 'receipt_long', premium: true },
        { path: 'payments', label: 'Pagos', icon: 'payments', premium: true },
        { path: 'receipts', label: 'Recibos', icon: 'description', premium: true },
        { path: 'water', label: 'Agua', icon: 'water_drop', premium: true },
        { path: 'bank', label: 'Conciliación', icon: 'account_balance', premium: true },
        { path: 'reports', label: 'Reportes', icon: 'bar_chart', premium: true },
        { path: 'forecast', label: 'Proyección IA', icon: 'insights', premium: true }
      ]
    },
    {
      title: 'Comunidad', icon: 'groups', items: [
        { path: 'announcements', label: 'Comunicados', icon: 'campaign' },
        { path: 'community', label: 'Muro de comunidad', icon: 'forum', premium: true },
        { path: 'reservations', label: 'Reservas', icon: 'event', premium: true },
        { path: 'documents', label: 'Documentos', icon: 'folder', premium: true }
      ]
    }
  ];
  private superNav: { title: string; icon: string; flat?: boolean; items: NavItem[] }[] = [
    { title: 'General', icon: 'dashboard', flat: true, items: [{ path: 'admins', label: 'Administradores', icon: 'supervisor_account' }] }
  ];

  groups() {
    return (this.auth.isSuperAdmin() ? this.superNav : this.nav).map(g => ({ ...g, flat: !!g.flat }));
  }
  locked(i: NavItem) { return !!i.premium && !this.ctx.premium(); }
  /** La pantalla actual es Premium y el edificio elegido no lo tiene. */
  paywall() { const u = this.url(); return this.auth.isAdmin() && !!this.ctx.building() && this.nav.some(g => g.items.some(i => this.locked(i) && u.startsWith('/app/' + i.path))); }
  /** Dias hasta el vencimiento del edificio elegido (negativo = en dias de gracia). */
  expiresIn() {
    const b = this.ctx.building();
    return b?.premium && b.premiumUntil ? Math.round((Date.parse(b.premiumUntil) - Date.parse(new Date().toLocaleDateString('en-CA'))) / 86_400_000) : null;
  }
  initials() {
    return (this.auth.session()?.fullName ?? '?').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  }
  needsBuilding() { return !['/properties', '/premium', '/profile', '/notifications'].some(p => this.router.url.includes(p)); }
  ngOnInit() {
    this.ctx.init();
    this.loadUnread();
    this.router.events.subscribe(e => {
      if (e instanceof NavigationEnd) {
        this.url.set(e.urlAfterRedirects);
        // abre automáticamente el módulo de la pantalla actual
        const g = this.nav.find(x => !x.flat && x.items.some(i => e.urlAfterRedirects.includes('/app/' + i.path)));
        if (g && !this.openGroups()[g.title]) this.openGroups.update(v => ({ ...v, [g.title]: true }));
      }
    });
    const cur = this.nav.find(x => !x.flat && x.items.some(i => this.router.url.includes('/app/' + i.path)));
    if (cur) this.openGroups.update(v => ({ ...v, [cur.title]: true }));
  }
  private loadUnread() {
    this.api.get<{ content: AppNotification[] }>(`/notifications/user/${this.auth.userId()}`, { size: 50 }).subscribe({
      next: p => this.unread.set(p.content.filter(n => n.status === 'UNREAD').length),
      error: () => this.unread.set(0)
    });
  }
}
