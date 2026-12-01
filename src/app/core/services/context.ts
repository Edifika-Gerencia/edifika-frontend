import { Injectable, computed, inject, signal } from '@angular/core';
import { Api } from '../../shared/services/api';
import { Auth } from '../../features/auth/services/auth';
import { Building, Unit, UserUnit } from '../../features/buildings/model/building.model'
import { User } from '../../features/users/model/user.model';

const KEY = 'edifika_building';

/** Edificio seleccionado + datos de referencia (departamentos, usuarios) que usan casi todas las pantallas. */
@Injectable({ providedIn: 'root' })
export class Ctx {
  private api = inject(Api);
  private auth = inject(Auth);

  readonly buildings = signal<Building[]>([]);
  readonly buildingId = signal<number | null>(null);
  readonly units = signal<Unit[]>([]);
  readonly users = signal<User[]>([]);
  readonly myUnits = signal<UserUnit[]>([]);
  readonly ready = signal(false);

  /** Plan del edificio seleccionado (el servidor lo vuelve a validar). */
  readonly premium = computed(() => !!this.building()?.premium);
  readonly building = computed(() => this.buildings().find(b => b.idBuilding === this.buildingId()) ?? null);
  readonly activeUnits = computed(() => this.units().filter(u => u.status !== 'INACTIVE'));

  init() {
    // el superadmin no trabaja dentro de un edificio: su panel consulta lo suyo
    if (this.auth.isSuperAdmin()) { this.ready.set(true); return; }
    this.ready.set(false);
    this.api.get<Building[]>('/residential/buildings').subscribe({
      next: list => {
        this.buildings.set(list);
        const saved = Number(localStorage.getItem(KEY));
        const pick = list.find(b => b.idBuilding === saved) ?? list[0];
        this.buildingId.set(pick?.idBuilding ?? null);
        this.loadBuilding();
      },
      error: () => this.ready.set(true)
    });
    this.api.get<UserUnit[]>('/residential/my-units').subscribe(m => this.myUnits.set(m));
    if (this.auth.isAdmin()) this.loadUsers();
  }

  select(id: number) {
    this.buildingId.set(id);
    localStorage.setItem(KEY, String(id));
    this.loadBuilding();
  }

  loadBuilding() {
    const id = this.buildingId();
    if (!id) { this.units.set([]); this.ready.set(true); return; }
    this.api.get<Unit[]>(`/residential/buildings/${id}/units`).subscribe({
      next: u => { this.units.set(u); this.ready.set(true); },
      error: () => this.ready.set(true)
    });
  }
  reloadBuildings() {
    this.api.get<Building[]>('/residential/buildings').subscribe(list => {
      this.buildings.set(list);
      if (!list.some(b => b.idBuilding === this.buildingId())) this.buildingId.set(list[0]?.idBuilding ?? null);
      this.loadBuilding();
    });
  }
  loadUsers() { this.api.get<User[]>('/users').subscribe(u => this.users.set(u)); }

  unitLabel(id: number | null | undefined): string {
    if (id == null) return '—';
    const u = this.units().find(x => x.idUnit === id) ?? this.myUnits().find(x => x.idUnit === id);
    const n = (u as Unit)?.unitNumber ?? (u as UserUnit)?.unitNumber;
    return n != null ? `Depto. ${n}` : `Depto. #${id}`;
  }
  userName(id: number | null | undefined): string {
    if (id == null) return '—';
    return this.users().find(u => u.id === id)?.fullName ?? (id === this.auth.userId() ? (this.auth.session()?.fullName ?? 'Tú') : `Usuario #${id}`);
  }
}
