import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../../../shared/services/api';
import { Auth } from '../../../auth/services/auth';
import { Ctx } from '../../../../core/services/context';
import { Confirm } from '../../../../shared/services/confirm';
import { Toast } from '../../../../shared/services/toast';
import { Announcement } from '../../model/communication.model';
import { Empty, Modal } from '../../../../shared/components/ui/ui';
import { DmyPipe } from '../../../../shared/pipes/format';

const PRI: Record<string, { t: string; c: string }> = { LOW: { t: 'Baja', c: '' }, NORMAL: { t: 'Normal', c: 'blue' }, HIGH: { t: 'Alta', c: 'amber' }, URGENT: { t: 'Urgente', c: 'red' } };

import { ContextMenu, MenuItem } from '../../../../shared/services/context-menu';

@Component({
  selector: 'app-announcements',
  imports: [FormsModule, Modal, Empty, DmyPipe],
  template: `
    <div class="page-head"><div><h1>Comunicados</h1><p>Avisos oficiales de la administración. Los residentes reciben una notificación al publicarlos.</p></div>
      @if (auth.isAdmin()) { <div class="actions"><button class="btn primary" (click)="openForm()"><span class="material-icons">add</span> Nuevo comunicado</button></div> }</div>
    <div class="card">
      <div class="toolbar">
        <div class="search"><span class="material-icons">search</span><input class="input" placeholder="Buscar comunicado" [ngModel]="q()" (ngModelChange)="q.set($event)" /></div>
        @if (auth.isAdmin()) { <select class="input" [ngModel]="status()" (ngModelChange)="status.set($event)"><option value="">Todos</option><option value="PUBLISHED">Publicados</option><option value="ARCHIVED">Archivados</option></select> }
      </div>
      @if (loading()) { <div class="spinner"></div> } @else if (!filtered().length) { <app-empty icon="campaign" text="No hay comunicados." /> } @else {
        @for (a of filtered(); track a.id) {
          <div class="list-item" [class.unread]="!auth.isAdmin() && !reads().has(a.id)" style="cursor:pointer" (click)="show(a)" (contextmenu)="cm.show($event, menu(a))">
            <span class="material-icons" [style.color]="a.priority === 'URGENT' ? 'var(--danger)' : 'var(--primary)'">{{ a.priority === 'URGENT' || a.priority === 'HIGH' ? 'priority_high' : 'campaign' }}</span>
            <div style="flex:1;min-width:0"><strong>{{ a.title }}</strong> @if (a.status === 'ARCHIVED') { <span class="badge">Archivado</span> }
              <div class="muted">{{ a.description }}</div><div class="small muted">{{ a.createdAt | dmy }}</div></div>
            <span class="badge" [class]="'badge ' + PRI[a.priority]?.c">{{ PRI[a.priority]?.t }}</span>
          </div> }
      }
    </div>
    @if (detail(); as a) {
      <app-modal [title]="a.title" (closed)="detail.set(null)">
        <p class="small muted" style="margin-bottom:10px">{{ a.createdAt | dmy }} · <span class="badge" [class]="'badge ' + PRI[a.priority]?.c">{{ PRI[a.priority]?.t }}</span></p>
        <p style="white-space:pre-wrap">{{ a.message }}</p>
        @if (auth.isAdmin() && reach(); as r) { <div class="alert info" style="margin-top:14px"><span class="material-icons">visibility</span>Leído por {{ r.readResidents }} de {{ r.totalResidents }} residente(s) ({{ r.reachPercentage }}%).</div> }
        <ng-container footer>
          @if (auth.isAdmin() && a.status === 'PUBLISHED') { <button class="btn" (click)="archive(a)">Archivar</button> }
          <button class="btn primary" (click)="detail.set(null)">Cerrar</button></ng-container>
      </app-modal>
    }
    @if (form(); as f) {
      <app-modal title="Nuevo comunicado" (closed)="form.set(null)">
        <form id="af" (ngSubmit)="save()" novalidate>
          <div class="field"><label>Título</label><input class="input" name="t" [(ngModel)]="f.title" maxlength="150" />@if (tried() && !f.title.trim()) { <span class="err">Ingresa un título.</span> }</div>
          <div class="field"><label>Resumen</label><input class="input" name="d" [(ngModel)]="f.description" maxlength="500" />@if (tried() && !f.description.trim()) { <span class="err">Ingresa un resumen.</span> }</div>
          <div class="field"><label>Mensaje</label><textarea class="input" rows="6" name="m" [(ngModel)]="f.message" maxlength="5000"></textarea>@if (tried() && !f.message.trim()) { <span class="err">Escribe el mensaje.</span> }</div>
          <div class="field"><label>Prioridad</label><select class="input" name="p" [(ngModel)]="f.priority"><option value="LOW">Baja</option><option value="NORMAL">Normal</option><option value="HIGH">Alta</option><option value="URGENT">Urgente</option></select></div>
          <p class="hint">Se enviará una notificación a los residentes activos de {{ ctx.building()?.name }}.</p>
        </form>
        <ng-container footer><button class="btn" (click)="form.set(null)">Cancelar</button><button class="btn primary" type="submit" form="af" [disabled]="saving()">Publicar</button></ng-container>
      </app-modal>
    }`
})
export class Announcements {
  auth = inject(Auth); ctx = inject(Ctx);
  private api = inject(Api); private toast = inject(Toast); private confirm = inject(Confirm);
  PRI = PRI;
  all = signal<Announcement[]>([]); reads = signal<Set<number>>(new Set());
  loading = signal(true); saving = signal(false); tried = signal(false);
  q = signal(''); status = signal('');
  detail = signal<Announcement | null>(null);
  reach = signal<{ readResidents: number; totalResidents: number; reachPercentage: number } | null>(null);
  form = signal<{ title: string; description: string; message: string; priority: string } | null>(null);

  filtered = computed(() => {
    const q = this.q().toLowerCase().trim();
    return this.all().filter(a => (!this.status() || a.status === this.status()) && (!q || (a.title + a.description).toLowerCase().includes(q)));
  });
  constructor() { effect(() => { const b = this.ctx.buildingId(); if (b) untracked(() => this.load()); }); }

  load() {
    this.loading.set(true);
    this.api.get<Announcement[]>('/announcements', { buildingId: this.ctx.buildingId() }).subscribe({ next: a => { this.all.set(a); this.loading.set(false); }, error: () => this.loading.set(false) });
    if (!this.auth.isAdmin()) this.api.get<number[]>('/announcements/reads/me').subscribe(r => this.reads.set(new Set(r)));
  }
  show(a: Announcement) {
    this.detail.set(a);
    this.reach.set(null);
    if (this.auth.isAdmin()) this.api.get<{ readResidents: number; totalResidents: number; reachPercentage: number }>(`/announcements/${a.id}/metrics`).subscribe(r => this.reach.set(r));
    else if (!this.reads().has(a.id)) this.api.post(`/announcements/${a.id}/read`).subscribe(() => this.reads.update(s => new Set(s).add(a.id)));
  }
  openForm() { this.tried.set(false); this.form.set({ title: '', description: '', message: '', priority: 'NORMAL' }); }
  save() {
    this.tried.set(true);
    const f = this.form()!;
    if (!f.title.trim() || !f.description.trim() || !f.message.trim()) return;
    this.saving.set(true);
    this.api.post('/announcements', { ...f, buildingId: this.ctx.buildingId() })
      .subscribe({ next: () => { this.saving.set(false); this.form.set(null); this.toast.success('Comunicado publicado y notificado'); this.load(); }, error: () => this.saving.set(false) });
  }
  async archive(a: Announcement) {
    if (!(await this.confirm.ask('Archivar comunicado', 'Dejará de mostrarse a los residentes.', 'Archivar'))) return;
    this.api.put(`/announcements/${a.id}/archive`).subscribe(() => { this.toast.success('Comunicado archivado'); this.detail.set(null); this.load(); });
  }

  cm = inject(ContextMenu);
  menu(a: Announcement): MenuItem[] {
    return [
      { label: 'Abrir comunicado', icon: 'open_in_new', run: () => this.show(a) },
      ...(this.auth.isAdmin() && a.status === 'PUBLISHED' ? [{ label: 'Archivar', icon: 'archive', run: () => this.archive(a) }] : [])
    ];
  }
}
