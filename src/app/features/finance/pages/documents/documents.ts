import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../../../shared/services/api';
import { Auth } from '../../../../features/auth/services/auth';
import { Ctx } from '../../../../core/services/context';
import { Confirm } from '../../../../shared/services/confirm';
import { Toast } from '../../../../shared/services/toast';
import { DocumentItem } from '../../../../features/finance/model/finance.model';
import { Empty, Modal } from '../../../../shared/components/ui/ui';
import { DOC_TYPES, DmyPipe, keys } from '../../../../shared/pipes/format';

import { ContextMenu, MenuItem } from '../../../../shared/services/context-menu';

@Component({
  selector: 'app-documents',
  imports: [FormsModule, Modal, Empty, DmyPipe],
  template: `
    <div class="page-head"><div><h1>Documentos y comprobantes</h1><p>{{ auth.isAdmin() ? 'Sube comprobantes, actas y reglamentos. Decide cuáles pueden ver los residentes.' : 'Documentos compartidos por la administración.' }}</p></div>
      @if (auth.isAdmin()) { <div class="actions"><button class="btn primary" (click)="openForm()"><span class="material-icons">upload</span> Subir documento</button></div> }</div>
    <div class="card">
      <div class="toolbar">
        <div class="search"><span class="material-icons">search</span><input class="input" placeholder="Buscar documento" [ngModel]="q()" (ngModelChange)="q.set($event)" /></div>
        <select class="input" [ngModel]="type()" (ngModelChange)="type.set($event)"><option value="">Todos los tipos</option>@for (k of keys(TYPES); track k) { <option [value]="k">{{ TYPES[k] }}</option> }</select>
      </div>
      @if (loading()) { <div class="spinner"></div> } @else if (!filtered().length) { <app-empty icon="folder_open" text="No hay documentos disponibles." /> } @else {
      <div class="table-wrap"><table class="table"><thead><tr><th>Documento</th><th>Tipo</th><th>Tamaño</th><th>Subido</th>@if (auth.isAdmin()) { <th>Visible a residentes</th> }<th></th></tr></thead>
        <tbody>@for (d of filtered(); track d.id) {
          <tr (contextmenu)="cm.show($event, menu(d))"><td><strong>{{ d.name }}</strong><div class="small muted">{{ d.originalFilename }}@if (d.description) { · {{ d.description }} }</div></td><td><span class="badge purple">{{ TYPES[d.type] ?? d.type }}</span></td>
            <td class="mono">{{ size(d.sizeBytes) }}</td><td>{{ d.createdAt | dmy }}</td>
            @if (auth.isAdmin()) { <td>@if (d.visibleToResidents) { <span class="badge green">Sí</span> } @else { <span class="badge">No</span> }</td> }
            <td class="right nowrap"><button class="btn sm" (click)="download(d)"><span class="material-icons">download</span> Descargar</button>
              @if (auth.isAdmin()) { <button class="btn sm ghost" (click)="remove(d)"><span class="material-icons">delete</span></button> }</td></tr>}</tbody></table></div> }
    </div>
    @if (form(); as f) {
      <app-modal title="Subir documento" (closed)="form.set(null)">
        <form id="df" (ngSubmit)="upload()" novalidate>
          <div class="field"><label>Archivo <span class="muted">(PDF, imagen, Excel, Word, CSV · máx. 10 MB)</span></label><input type="file" class="input" (change)="onFile($event)" accept=".pdf,.png,.jpg,.jpeg,.xlsx,.docx,.csv,.txt" />
            @if (tried() && fileErr()) { <span class="err">{{ fileErr() }}</span> }</div>
          <div class="form-grid">
            <div class="field"><label>Tipo</label><select class="input" name="t" [(ngModel)]="f.type">@for (k of keys(TYPES); track k) { <option [value]="k">{{ TYPES[k] }}</option> }</select></div>
            <div class="field"><label>Nombre</label><input class="input" name="n" [(ngModel)]="f.name" maxlength="150" placeholder="Si lo dejas vacío usa el nombre del archivo" /></div>
            <div class="field full"><label>Descripción <span class="muted">(opcional)</span></label><input class="input" name="d" [(ngModel)]="f.description" maxlength="300" /></div>
          </div>
          <label class="check"><input type="checkbox" name="v" [(ngModel)]="f.visible" /> Visible para propietarios e inquilinos</label>
        </form>
        <ng-container footer><button class="btn" (click)="form.set(null)">Cancelar</button><button class="btn primary" type="submit" form="df" [disabled]="saving()">{{ saving() ? 'Subiendo…' : 'Subir' }}</button></ng-container>
      </app-modal>
    }`
})
export class Documents {
  auth = inject(Auth); ctx = inject(Ctx);
  private api = inject(Api); private toast = inject(Toast); private confirm = inject(Confirm);
  TYPES = DOC_TYPES; keys = keys;
  all = signal<DocumentItem[]>([]); loading = signal(true); saving = signal(false); tried = signal(false);
  q = signal(''); type = signal('');
  file: File | null = null;
  form = signal<{ type: string; name: string; description: string; visible: boolean } | null>(null);

  filtered = computed(() => {
    const q = this.q().toLowerCase().trim();
    return this.all().filter(d => (!this.type() || d.type === this.type()) && (!q || (d.name + d.originalFilename + (d.description ?? '')).toLowerCase().includes(q)));
  });
  constructor() { effect(() => { const b = this.ctx.buildingId(); if (b) untracked(() => this.load()); }); }

  load() {
    this.loading.set(true);
    this.api.get<DocumentItem[]>('/payments/documents', { buildingId: this.ctx.buildingId() }).subscribe({ next: d => { this.all.set(d); this.loading.set(false); }, error: () => this.loading.set(false) });
  }
  size(b: number) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
  openForm() { this.file = null; this.tried.set(false); this.form.set({ type: 'VOUCHER', name: '', description: '', visible: false }); }
  onFile(ev: Event) { this.file = (ev.target as HTMLInputElement).files?.[0] ?? null; }
  fileErr() { return !this.file ? 'Selecciona un archivo.' : this.file.size > 10 * 1048576 ? 'El archivo supera los 10 MB.' : ''; }
  upload() {
    this.tried.set(true);
    if (this.fileErr()) return;
    const f = this.form()!;
    const fd = new FormData();
    fd.append('file', this.file!);
    fd.append('buildingId', String(this.ctx.buildingId()));
    fd.append('type', f.type);
    if (f.name.trim()) fd.append('name', f.name.trim());
    if (f.description.trim()) fd.append('description', f.description.trim());
    fd.append('visibleToResidents', String(f.visible));
    this.saving.set(true);
    this.api.post('/payments/documents', fd).subscribe({ next: () => { this.saving.set(false); this.form.set(null); this.toast.success('Documento subido'); this.load(); }, error: () => this.saving.set(false) });
  }
  download(d: DocumentItem) { this.api.download(`/payments/documents/${d.id}/download`, d.originalFilename); }
  async remove(d: DocumentItem) {
    if (!(await this.confirm.ask('Eliminar documento', `Se eliminará "${d.name}" de forma permanente.`, 'Eliminar', true))) return;
    this.api.delete(`/payments/documents/${d.id}`).subscribe(() => { this.toast.success('Documento eliminado'); this.load(); });
  }

  cm = inject(ContextMenu);
  menu(d: DocumentItem): MenuItem[] {
    return [
      { label: 'Descargar', icon: 'download', run: () => this.download(d) },
      ...(this.auth.isAdmin() ? [{ label: 'Eliminar', icon: 'delete', danger: true, run: () => this.remove(d) }] : [])
    ];
  }
}
