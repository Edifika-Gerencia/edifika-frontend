import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../../../../shared/services/api';
import { Ctx } from '../../../../core/services/context';
import { Confirm } from '../../../../shared/services/confirm';
import { Toast } from '../../../../shared/services/toast';
import { Building, Unit, UserUnit } from '../../model/building.model';
import { Empty, Modal } from '../../../../shared/components/ui/ui';
import { DmyPipe } from '../../../../shared/pipes/format';

const REL: Record<string, string> = { OWNER: 'Propietario', TENANT: 'Inquilino', POSSESSOR: 'Poseedor' };
const UST: Record<string, { t: string; c: string }> = { AVAILABLE: { t: 'Disponible', c: 'green' }, OCCUPIED: { t: 'Ocupado', c: 'purple' }, INACTIVE: { t: 'Inactivo', c: '' } };

import { ContextMenu, MenuItem } from '../../../../shared/services/context-menu';

@Component({
  selector: 'app-properties',
  imports: [FormsModule, Modal, Empty, DmyPipe],
  template: `
    <div class="page-head"><div><h1>Edificios, departamentos y residentes</h1><p>Registra tu edificio, sus departamentos y quién vive en cada uno.</p></div></div>
    <div class="tabs">
      <button class="tab" [class.active]="tab() === 'buildings'" (click)="tab.set('buildings')">Edificios ({{ ctx.buildings().length }})</button>
      <button class="tab" [class.active]="tab() === 'units'" (click)="tab.set('units')" [disabled]="!ctx.buildingId()">Departamentos ({{ ctx.units().length }})</button>
      <button class="tab" [class.active]="tab() === 'residents'" (click)="tab.set('residents')" [disabled]="!ctx.buildingId()">Propietarios y residentes ({{ activeResidents().length }})</button>
    </div>

    @if (tab() === 'buildings') {
      <div class="card">
        <div class="card-head"><h2>Edificios</h2><button class="btn primary" (click)="newBuilding()"><span class="material-icons">add</span> Nuevo edificio</button></div>
        @if (!ctx.buildings().length) { <app-empty icon="apartment" text="Registra tu primer edificio." /> } @else {
        <div class="table-wrap"><table class="table"><thead><tr><th>Nombre</th><th>Dirección</th><th>Distrito</th><th>Ciudad</th><th></th></tr></thead>
          <tbody>@for (b of ctx.buildings(); track b.idBuilding) {
            <tr (contextmenu)="cm.show($event, buildingMenu(b))"><td><strong>{{ b.name }}</strong> @if (b.idBuilding === ctx.buildingId()) { <span class="badge purple">Seleccionado</span> }</td><td>{{ b.address }}</td><td>{{ b.district }}</td><td>{{ b.city }}</td>
              <td class="right nowrap"><button class="btn sm" (click)="ctx.select(b.idBuilding)" [disabled]="b.idBuilding === ctx.buildingId()">Seleccionar</button>
              <button class="btn sm ghost" (click)="editBuilding(b)"><span class="material-icons">edit</span></button></td></tr>}</tbody></table></div> }
      </div>
    }

    @if (tab() === 'units') {
      <div class="card">
        <div class="card-head"><h2>Departamentos de {{ ctx.building()?.name }}</h2>
          <div class="actions"><span class="muted small">Participación asignada: <strong>{{ totalPart() }}%</strong> de 100%</span><button class="btn primary" (click)="newUnit()"><span class="material-icons">add</span> Nuevo departamento</button></div></div>
        @if (!ctx.units().length) { <app-empty icon="meeting_room" text="Este edificio aún no tiene departamentos." /> } @else {
        <div class="table-wrap"><table class="table"><thead><tr><th>N.º</th><th>Piso</th><th class="right">Área techada</th><th class="right">Área total</th><th class="right">% Particip.</th><th>Residentes</th><th>Estado</th><th></th></tr></thead>
          <tbody>@for (u of ctx.units(); track u.idUnit) {
            <tr (contextmenu)="cm.show($event, unitMenu(u))"><td><strong>{{ u.unitNumber }}</strong></td><td>{{ u.floor }}</td><td class="right mono">{{ u.coveredArea }} m²</td><td class="right mono">{{ u.totalArea }} m²</td><td class="right mono">{{ u.participationPercentage }}%</td>
              <td>{{ residentsOf(u.idUnit) }}</td>
              <td><span class="badge" [class]="'badge ' + UST[u.status]?.c">{{ UST[u.status]?.t ?? u.status }}</span></td>
              <td class="right"><button class="btn sm ghost" (click)="editUnit(u)"><span class="material-icons">edit</span></button></td></tr>}</tbody></table></div> }
      </div>
    }

    @if (tab() === 'residents') {
      <div class="card">
        <div class="card-head"><h2>Propietarios y residentes</h2><button class="btn primary" (click)="newAssign()" [disabled]="!ctx.units().length"><span class="material-icons">person_add</span> Asignar a departamento</button></div>
        @if (!residents().length) { <app-empty icon="group" text="Aún no hay residentes asignados. Los usuarios se registran en la pantalla de acceso o desde Usuarios." /> } @else {
        <div class="table-wrap"><table class="table"><thead><tr><th>Residente</th><th>Depto.</th><th>Relación</th><th>Desde</th><th>Hasta</th><th>Estado</th><th></th></tr></thead>
          <tbody>@for (r of residents(); track r.idUserUnit) {
            <tr [style.opacity]="r.status === 'ACTIVE' ? 1 : .55" (contextmenu)="cm.show($event, residentMenu(r))"><td><strong>{{ ctx.userName(r.idUser) }}</strong></td><td>{{ r.unitNumber }}</td><td>{{ REL[r.relationType ?? 'OWNER'] }}</td>
              <td>{{ r.startDate | dmy }}</td><td>{{ r.endDate ? (r.endDate | dmy) : '—' }}</td>
              <td>@if (r.status === 'ACTIVE') { <span class="badge green">Activo</span> } @else { <span class="badge">Finalizado</span> }</td>
              <td class="right nowrap">@if (r.status === 'ACTIVE') {
                <button class="btn sm" (click)="moveFor(r)">Mudar</button>
                <button class="btn sm ghost" (click)="release(r)" title="Finalizar asignación"><span class="material-icons">person_remove</span></button> }</td></tr>}</tbody></table></div> }
      </div>
    }

    @if (bForm(); as b) {
      <app-modal [title]="b.id ? 'Editar edificio' : 'Nuevo edificio'" (closed)="bForm.set(null)">
        <form id="bf" (ngSubmit)="saveBuilding()" novalidate>
          <div class="field"><label>Nombre</label><input class="input" name="n" [(ngModel)]="b.name" maxlength="80" />@if (tried() && !b.name.trim()) { <span class="err">Ingresa el nombre.</span> }</div>
          <div class="field"><label>Dirección</label><input class="input" name="a" [(ngModel)]="b.address" maxlength="80" />@if (tried() && !b.address.trim()) { <span class="err">Ingresa la dirección.</span> }</div>
          <p class="hint">Edifika opera en el distrito de San Miguel (Lima).</p>
        </form>
        <ng-container footer><button class="btn" (click)="bForm.set(null)">Cancelar</button><button class="btn primary" type="submit" form="bf" [disabled]="saving()">Guardar</button></ng-container>
      </app-modal>
    }
    @if (uForm(); as u) {
      <app-modal [title]="u.id ? 'Editar departamento' : 'Nuevo departamento'" (closed)="uForm.set(null)">
        <form id="uf" (ngSubmit)="saveUnit()" novalidate>
          <div class="form-grid">
            <div class="field"><label>N.º de departamento</label><input class="input" name="num" type="number" min="1" [(ngModel)]="u.unitNumber" />@if (tried() && !(u.unitNumber > 0)) { <span class="err">Ingresa un número válido.</span> }</div>
            <div class="field"><label>Piso</label><input class="input" name="fl" type="number" [(ngModel)]="u.floor" /></div>
            <div class="field"><label>Área techada (m²)</label><input class="input" name="cv" type="number" step="0.01" min="0.01" [(ngModel)]="u.coveredArea" />@if (tried() && !(u.coveredArea > 0)) { <span class="err">Debe ser mayor a 0.</span> }</div>
            <div class="field"><label>Área total (m²)</label><input class="input" name="ta" type="number" step="0.01" min="0.01" [(ngModel)]="u.totalArea" />@if (tried() && u.coveredArea > u.totalArea) { <span class="err">No puede ser menor al área techada.</span> }</div>
            <div class="field"><label>% de participación</label><input class="input" name="pp" type="number" step="0.01" min="0" max="100" [(ngModel)]="u.participationPercentage" /><span class="hint">Se usa para repartir cobros. Suma del edificio ≤ 100%.</span></div>
            <div class="field"><label>% de distribución</label><input class="input" name="dp" type="number" step="0.01" min="0" max="100" [(ngModel)]="u.distributionPercentage" /></div>
            <div class="field full"><label>Estado</label><select class="input" name="st" [(ngModel)]="u.status"><option value="AVAILABLE">Disponible</option><option value="OCCUPIED">Ocupado</option><option value="INACTIVE">Inactivo</option></select></div>
          </div>
        </form>
        <ng-container footer><button class="btn" (click)="uForm.set(null)">Cancelar</button><button class="btn primary" type="submit" form="uf" [disabled]="saving()">Guardar</button></ng-container>
      </app-modal>
    }
    @if (aForm(); as a) {
      <app-modal [title]="a.move ? 'Mudar residente de departamento' : 'Asignar residente'" (closed)="aForm.set(null)">
        <form id="af" (ngSubmit)="saveAssign()" novalidate>
          @if (!a.move) {
            <div class="field"><label>Usuario</label><select class="input" name="us" [(ngModel)]="a.idUser"><option [ngValue]="0">Selecciona…</option>@for (u of ctx.users(); track u.id) { <option [ngValue]="u.id">{{ u.fullName }} ({{ u.email }})</option> }</select>@if (tried() && !a.idUser) { <span class="err">Selecciona un usuario.</span> }</div>
          } @else { <p class="muted" style="margin-bottom:12px">Residente: <strong>{{ ctx.userName(a.idUser) }}</strong></p> }
          <div class="field"><label>{{ a.move ? 'Nuevo departamento' : 'Departamento' }}</label><select class="input" name="un" [(ngModel)]="a.idUnit"><option [ngValue]="0">Selecciona…</option>@for (u of ctx.units(); track u.idUnit) { <option [ngValue]="u.idUnit">Depto. {{ u.unitNumber }} (piso {{ u.floor }})</option> }</select>@if (tried() && !a.idUnit) { <span class="err">Selecciona un departamento.</span> }</div>
          @if (!a.move) { <div class="field"><label>Relación</label><select class="input" name="rl" [(ngModel)]="a.relationType"><option value="OWNER">Propietario</option><option value="TENANT">Inquilino</option><option value="POSSESSOR">Poseedor</option></select></div> }
        </form>
        <ng-container footer><button class="btn" (click)="aForm.set(null)">Cancelar</button><button class="btn primary" type="submit" form="af" [disabled]="saving()">{{ a.move ? 'Mudar' : 'Asignar' }}</button></ng-container>
      </app-modal>
    }`
})
export class Properties {
  ctx = inject(Ctx);
  private api = inject(Api);
  private toast = inject(Toast);
  private confirm = inject(Confirm);
  REL = REL; UST = UST;
  tab = signal<'buildings' | 'units' | 'residents'>('buildings');
  residents = signal<UserUnit[]>([]);
  saving = signal(false); tried = signal(false);
  bForm = signal<{ id: number | null; name: string; address: string; } | null>(null);
  uForm = signal<{ id: number | null; unitNumber: number; floor: number; coveredArea: number; totalArea: number; participationPercentage: number; distributionPercentage: number; status: string } | null>(null);
  aForm = signal<{ move: boolean; idUser: number; idUnit: number; relationType: string } | null>(null);

  activeResidents = computed(() => this.residents().filter(r => r.status === 'ACTIVE'));
  totalPart = computed(() => Math.round(this.ctx.units().reduce((s, u) => s + (u.participationPercentage || 0), 0) * 100) / 100);

  constructor() {
    effect(() => { const b = this.ctx.buildingId(); if (b) untracked(() => this.loadResidents()); else untracked(() => this.residents.set([])); });
    effect(() => { if (!this.ctx.buildingId() && this.ctx.ready()) this.tab.set('buildings'); });
  }

  loadResidents() {
    const b = this.ctx.buildingId();
    if (b) this.api.get<UserUnit[]>(`/residential/buildings/${b}/residents`).subscribe(r => this.residents.set(r));
  }
  residentsOf(idUnit: number): string {
    const names = this.residents().filter(r => r.idUnit === idUnit && r.status === 'ACTIVE').map(r => this.ctx.userName(r.idUser));
    return names.length ? names.join(', ') : '—';
  }

  // ---- edificios
  newBuilding() { this.tried.set(false); this.bForm.set({ id: null, name: '', address: '' }); }
  editBuilding(b: Building) { this.tried.set(false); this.bForm.set({ id: b.idBuilding, name: b.name, address: b.address }); }
  saveBuilding() {
    this.tried.set(true);
    const f = this.bForm()!;
    if (!f.name.trim() || !f.address.trim()) return;
    this.saving.set(true);
    const body = { name: f.name, address: f.address };
    const req = f.id ? this.api.put<Building>(`/residential/buildings/${f.id}`, body) : this.api.post<Building>('/residential/buildings', body);
    req.subscribe({
      next: b => { this.saving.set(false); this.bForm.set(null); this.toast.success('Edificio guardado'); this.ctx.reloadBuildings(); if (!f.id) this.ctx.select(b.idBuilding); },
      error: () => this.saving.set(false)
    });
  }

  // ---- departamentos
  newUnit() { this.tried.set(false); this.uForm.set({ id: null, unitNumber: 0, floor: 1, coveredArea: 0, totalArea: 0, participationPercentage: 0, distributionPercentage: 0, status: 'AVAILABLE' }); }
  editUnit(u: Unit) { this.tried.set(false); this.uForm.set({ id: u.idUnit, unitNumber: u.unitNumber, floor: u.floor, coveredArea: u.coveredArea, totalArea: u.totalArea, participationPercentage: u.participationPercentage, distributionPercentage: u.distributionPercentage, status: u.status }); }
  saveUnit() {
    this.tried.set(true);
    const f = this.uForm()!;
    if (!(f.unitNumber > 0) || !(f.coveredArea > 0) || !(f.totalArea > 0) || f.coveredArea > f.totalArea) return;
    this.saving.set(true);
    const body = { idBuilding: this.ctx.buildingId(), unitNumber: f.unitNumber, floor: f.floor, coveredArea: f.coveredArea, totalArea: f.totalArea, participationPercentage: f.participationPercentage || 0, distributionPercentage: f.distributionPercentage || 0, status: f.status };
    const req = f.id ? this.api.put(`/residential/units/${f.id}`, body) : this.api.post('/residential/units', body);
    req.subscribe({ next: () => { this.saving.set(false); this.uForm.set(null); this.toast.success('Departamento guardado'); this.ctx.loadBuilding(); }, error: () => this.saving.set(false) });
  }

  // ---- residentes
  newAssign() { this.tried.set(false); this.aForm.set({ move: false, idUser: 0, idUnit: 0, relationType: 'OWNER' }); }
  moveFor(r: UserUnit) { this.tried.set(false); this.aForm.set({ move: true, idUser: r.idUser, idUnit: 0, relationType: r.relationType ?? 'OWNER' }); }
  saveAssign() {
    this.tried.set(true);
    const f = this.aForm()!;
    if (!f.idUser || !f.idUnit) return;
    this.saving.set(true);
    const req = f.move ? this.api.put('/residential/user-units/move', { idUser: f.idUser, newIdUnit: f.idUnit })
      : this.api.post('/residential/user-units', { idUser: f.idUser, idUnit: f.idUnit, relationType: f.relationType });
    req.subscribe({ next: () => { this.saving.set(false); this.aForm.set(null); this.toast.success(f.move ? 'Residente mudado' : 'Residente asignado'); this.loadResidents(); this.ctx.loadBuilding(); }, error: () => this.saving.set(false) });
  }
  async release(r: UserUnit) {
    if (!(await this.confirm.ask('Finalizar asignación', `${this.ctx.userName(r.idUser)} dejará de estar asignado al departamento ${r.unitNumber}.`, 'Finalizar', true))) return;
    this.api.put(`/residential/user-units/${r.idUserUnit}/release`).subscribe(() => { this.toast.success('Asignación finalizada'); this.loadResidents(); this.ctx.loadBuilding(); });
  }

  cm = inject(ContextMenu);
  buildingMenu(b: Building): MenuItem[] {
    return [
      ...(b.idBuilding !== this.ctx.buildingId() ? [{ label: 'Seleccionar edificio', icon: 'check_circle', run: () => this.ctx.select(b.idBuilding) }] : []),
      { label: 'Editar edificio', icon: 'edit', run: () => this.editBuilding(b) }
    ];
  }
  unitMenu(u: Unit): MenuItem[] { return [{ label: 'Editar departamento', icon: 'edit', run: () => this.editUnit(u) }]; }
  residentMenu(r: UserUnit): MenuItem[] {
    return r.status !== 'ACTIVE' ? [] : [
      { label: 'Mudar a otro departamento', icon: 'swap_horiz', run: () => this.moveFor(r) },
      { label: 'Finalizar asignación', icon: 'person_remove', danger: true, run: () => this.release(r) }
    ];
  }
}
