import { Component, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../../../../shared/services/api';
import { Auth } from '../../../auth/services/auth';
import { Ctx } from '../../../../core/services/context';
import { Confirm } from '../../../../shared/services/confirm';
import { Toast } from '../../../../shared/services/toast';
import { Announcement } from '../../../communications/model/communication.model'
import { Page } from '../../../../shared/models/page.model'
import { Post } from '../../model/post.model';
import { Empty } from '../../../../shared/components/ui/ui';
import { DmyPipe } from '../../../../shared/pipes/format';

const colors = ['c1', 'c2', 'c3', 'c4'];

import { ContextMenu, MenuItem } from '../../../../shared/services/context-menu';

@Component({
  selector: 'app-community',
  imports: [FormsModule, RouterLink, Empty, DmyPipe],
  template: `
    <div class="res-layout" style="grid-template-columns:minmax(0,2fr) minmax(280px,1fr)">
      <div>
        <!-- Redactar -->
        <form class="card card-pad" style="margin-bottom:16px" (ngSubmit)="publish()" novalidate>
          <div style="display:flex;gap:14px;align-items:flex-start">
            <span class="avatar c0" style="width:42px;height:42px;flex:none">{{ ini(auth.session()?.fullName ?? '?') }}</span>
            <div style="flex:1;min-width:0">
              <input class="input" style="margin-bottom:8px;font-weight:600;background:#faf7fa" name="t" [(ngModel)]="title" maxlength="100" placeholder="Título de tu publicación" />
              @if (tried() && title.trim().length < 5) { <span class="err">El título debe tener entre 5 y 100 caracteres.</span> }
              <textarea class="input" style="background:#faf7fa" rows="3" name="c" [(ngModel)]="content" maxlength="1000" placeholder="Comparte una novedad con los vecinos…"></textarea>
              @if (tried() && content.trim().length < 10) { <span class="err">Escribe al menos 10 caracteres.</span> }
              @if (showImg()) { <input class="input" style="margin-top:8px" name="i" [(ngModel)]="image" placeholder="Enlace de la imagen (https://…)" />
                @if (tried() && image && !validUrl()) { <span class="err">Debe ser un enlace http(s) válido.</span> } }
              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px">
                <button type="button" class="btn ghost sm" (click)="showImg.set(!showImg())"><span class="material-icons">image</span> Foto</button>
                <div style="display:flex;gap:12px;align-items:center"><span class="small muted">{{ content.length }}/1000</span>
                  <button class="btn primary" style="min-width:110px;justify-content:center" [disabled]="saving()">{{ saving() ? 'Publicando…' : 'Publicar' }}</button></div>
              </div>
            </div>
          </div>
        </form>

        @if (loading() && !posts().length) { <div class="spinner"></div> }
        @else if (!posts().length) { <div class="card"><app-empty icon="forum" text="Aún no hay publicaciones. ¡Sé el primero en escribir!" /></div> }
        @for (p of posts(); track p.id; let i = $index) {
          <article class="card" style="margin-bottom:16px" (contextmenu)="cm.show($event, postMenu(p))">
            @if (p.authorRole === 'ADMIN') {
              <div class="post-head official">
                <span class="avatar sq c1" style="width:42px;height:42px"><span class="material-icons">campaign</span></span>
                <div style="flex:1;min-width:0"><strong>Anuncio oficial</strong><div class="small muted">Administración de Edifika · {{ ago(p.createdAt) }}</div></div>
                <span class="badge grey">Oficial</span>
                @if (p.mine || auth.isAdmin()) { <button class="btn icon ghost" (click)="remove(p)" title="Eliminar publicación"><span class="material-icons">delete_outline</span></button> }
              </div>
            } @else {
              <div class="post-head">
                <span class="avatar" [class]="'avatar ' + color(p.residentId)" style="width:42px;height:42px">{{ ini(p.authorName) }}</span>
                <div style="flex:1;min-width:0"><strong>{{ p.authorName }}</strong><div class="small muted">{{ p.unitNumber ? 'Depto. ' + p.unitNumber + ' · ' : '' }}{{ ago(p.createdAt) }}</div></div>
                @if (p.mine || auth.isAdmin()) { <button class="btn icon ghost" (click)="remove(p)" title="Eliminar publicación"><span class="material-icons">delete_outline</span></button> }
              </div>
            }
            <div class="post-body">
              <h2 style="font-size:19px;margin-bottom:6px">{{ p.title }}</h2>
              <p style="white-space:pre-wrap;color:#3f3340">{{ p.content }}</p>
            </div>
            @if (p.imageUrl) { <img [src]="p.imageUrl" alt="" loading="lazy" style="width:calc(100% - 40px);margin:0 20px 14px;max-height:360px;object-fit:cover;border-radius:8px" (error)="$any($event.target).style.display='none'" /> }
            <div class="post-foot">
              <button class="like-btn" [class.on]="p.likedByMe" (click)="like(p)"><span class="material-icons">{{ p.likedByMe ? 'favorite' : 'favorite_border' }}</span> {{ p.likes }} {{ p.likes === 1 ? 'Me gusta' : 'Me gusta' }}</button>
            </div>
          </article>
        }
        @if (!last()) { <div style="text-align:center"><button class="btn" (click)="more()" [disabled]="loading()">Ver más publicaciones</button></div> }
      </div>

      <aside style="display:flex;flex-direction:column;gap:16px;position:sticky;top:84px">
        <div class="card card-pad">
          <div class="side-title"><span class="material-icons" style="color:var(--primary)">campaign</span> Comunicados recientes</div>
          @for (a of news(); track a.id) { <div style="padding:8px 0;border-top:1px solid var(--border)"><strong style="display:block">{{ a.title }}</strong><span class="small muted">{{ a.description }}</span><div class="mono-caps" style="margin-top:2px">{{ a.createdAt | dmy }}</div></div> }
          @empty { <p class="muted">No hay comunicados.</p> }
          <a routerLink="/app/announcements" style="display:block;margin-top:10px;font-weight:600">Ver todos los comunicados →</a>
        </div>
        <div class="card card-pad" style="background:#fbf8fb">
          <div class="mono-caps" style="font-weight:700;color:#3f3340;margin-bottom:10px">Reglas de la comunidad</div>
          <p style="display:flex;gap:8px;margin-bottom:8px"><span class="material-icons" style="font-size:18px">edit_calendar</span>Una publicación por residente al día.</p>
          <p style="display:flex;gap:8px;margin-bottom:8px"><span class="material-icons" style="font-size:18px">handshake</span>Trata a tus vecinos con respeto.</p>
          <p style="display:flex;gap:8px"><span class="material-icons" style="font-size:18px">gavel</span>La administración puede retirar contenido inadecuado.</p>
        </div>
      </aside>
    </div>`
})
export class Community {
  auth = inject(Auth); ctx = inject(Ctx);
  private api = inject(Api); private toast = inject(Toast); private confirm = inject(Confirm);
  posts = signal<Post[]>([]); news = signal<Announcement[]>([]);
  loading = signal(true); last = signal(true); saving = signal(false); tried = signal(false); showImg = signal(false);
  page = 0;
  title = ''; content = ''; image = '';

  constructor() { effect(() => { const b = this.ctx.buildingId(); if (b) untracked(() => { this.load(true); this.loadNews(b); }); }); }

  loadNews(b: number) { this.api.get<Announcement[]>('/announcements', { buildingId: b }).subscribe(a => this.news.set(a.filter(x => x.status === 'PUBLISHED').slice(0, 3))); }
  load(reset: boolean) {
    if (reset) this.page = 0;
    this.loading.set(true);
    this.api.get<Page<Post>>('/posts', { buildingId: this.ctx.buildingId(), page: this.page, size: 10 }).subscribe({
      next: r => { this.posts.set(reset ? r.content : [...this.posts(), ...r.content]); this.last.set(r.last); this.loading.set(false); },
      error: () => this.loading.set(false)
    });
  }
  more() { this.page++; this.load(false); }
  validUrl() { return /^https?:\/\/\S+$/.test(this.image.trim()); }
  publish() {
    this.tried.set(true);
    if (this.title.trim().length < 5 || this.content.trim().length < 10 || (this.image && !this.validUrl())) return;
    this.saving.set(true);
    this.api.post('/posts', { title: this.title.trim(), content: this.content.trim(), imageUrl: this.image.trim() || null, buildingId: this.ctx.buildingId() }).subscribe({
      next: () => { this.saving.set(false); this.tried.set(false); this.title = this.content = this.image = ''; this.showImg.set(false); this.toast.success('Publicación creada'); this.load(true); },
      error: () => this.saving.set(false)
    });
  }
  like(p: Post) {
    this.api.post<{ liked: boolean; likes: number }>(`/posts/${p.id}/like`).subscribe(r => this.posts.update(list => list.map(x => x.id === p.id ? { ...x, likedByMe: r.liked, likes: r.likes } : x)));
  }
  async remove(p: Post) {
    if (!(await this.confirm.ask('Eliminar publicación', `Se eliminará "${p.title}".`, 'Eliminar', true))) return;
    this.api.delete(`/posts/${p.id}`).subscribe(() => { this.toast.success('Publicación eliminada'); this.load(true); });
  }
  color(id: number) { return colors[id % colors.length]; }
  ini(n: string) { return n.replace(/\(.*\)/, '').split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase(); }
  ago(iso: string) {
    const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'justo ahora';
    if (m < 60) return `hace ${m} min`;
    if (m < 1440) return `hace ${Math.floor(m / 60)} h`;
    return new Date(iso).toLocaleDateString('es-PE');
  }

  cm = inject(ContextMenu);
  postMenu(p: Post): MenuItem[] {
    return [
      { label: p.likedByMe ? 'Quitar me gusta' : 'Me gusta', icon: p.likedByMe ? 'heart_broken' : 'favorite', run: () => this.like(p) },
      ...(p.mine || this.auth.isAdmin() ? [{ label: 'Eliminar publicación', icon: 'delete', danger: true, run: () => this.remove(p) }] : [])
    ];
  }
}
