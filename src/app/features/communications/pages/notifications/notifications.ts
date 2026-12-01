import { Component, OnInit, inject, signal } from '@angular/core';
import { Api } from '../../../../shared/services/api';
import { Auth } from '../../../auth/services/auth';
import { AppNotification } from '../../model/communication.model';
import { Empty } from '../../../../shared/components/ui/ui';
import { DmyPipe } from '../../../../shared/pipes/format';

@Component({
  selector: 'app-notifications',
  imports: [Empty, DmyPipe],
  template: `
    <div class="page-head"><div><h1>Notificaciones</h1><p>Avisos sobre cobros, comunicados y operaciones de tu cuenta.</p></div>
      <div class="actions"><button class="btn" (click)="readAll()" [disabled]="!unread()"><span class="material-icons">done_all</span> Marcar todas como leídas</button></div></div>
    <div class="card">
      @if (loading()) { <div class="spinner"></div> } @else if (!items().length) { <app-empty icon="notifications_none" text="No tienes notificaciones." /> } @else {
        @for (n of items(); track n.id) {
          <div class="list-item" [class.unread]="n.status === 'UNREAD'" style="cursor:pointer" (click)="read(n)">
            <span class="material-icons" style="color:var(--primary)">{{ n.status === 'UNREAD' ? 'mark_email_unread' : 'drafts' }}</span>
            <div style="flex:1"><strong>{{ n.title }}</strong><div class="muted">{{ n.content }}</div><div class="small muted">{{ n.createdAt | dmy }}</div></div>
          </div> } }
    </div>`
})
export class Notifications implements OnInit {
  private api = inject(Api); private auth = inject(Auth);
  items = signal<AppNotification[]>([]); loading = signal(true);
  unread = () => this.items().some(n => n.status === 'UNREAD');
  ngOnInit() {
    this.api.get<{ content: AppNotification[] }>(`/notifications/user/${this.auth.userId()}`, { size: 100, sort: 'createdAt,desc' }).subscribe({ next: p => { this.items.set(p.content); this.loading.set(false); }, error: () => this.loading.set(false) });
  }
  read(n: AppNotification) {
    if (n.status === 'READ') return;
    this.api.patch(`/notifications/${n.id}/read`).subscribe(() => this.items.update(a => a.map(x => x.id === n.id ? { ...x, status: 'READ' as const } : x)));
  }
  readAll() { this.items().filter(n => n.status === 'UNREAD').forEach(n => this.read(n)); }
}
