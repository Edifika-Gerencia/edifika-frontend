import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import readXlsxFile, { readSheetNames } from 'read-excel-file';
import { Api } from '../../../../shared/services/api';
import { Ctx } from '../../../../core/services/context';
import { temporaryPassword } from '../../../../shared/pipes/format';
import { parseExpenses, parseResidents, parseUnits, Parsed, ExpenseRow, ResidentRow, UnitRow } from '../../services/parse';

interface Credential { name: string; email: string; password: string; phone: string; unit: number; }

@Component({
  selector: 'app-import',
  imports: [RouterLink],
  template: `
    <div class="page-head"><div><h1>Carga de datos</h1><p>Sube departamentos, residentes y gastos de {{ ctx.building()?.name }} desde un Excel.</p></div>
      <div class="actions"><a class="btn" href="plantilla-edifika.xlsx" download><span class="material-icons">download</span> Descargar plantilla</a></div></div>

    <div class="card card-pad" style="margin-bottom:16px">
      <p style="margin-bottom:10px">La plantilla tiene tres hojas: <strong>Departamentos</strong>, <strong>Residentes</strong> y <strong>Gastos</strong>. Puedes llenar solo las que necesites.</p>
      <label class="btn primary" style="cursor:pointer"><span class="material-icons">upload_file</span> Elegir archivo Excel
        <input type="file" accept=".xlsx" hidden (change)="pick($event)" [disabled]="running()" /></label>
      @if (fileName()) { <span class="muted" style="margin-left:10px">{{ fileName() }}</span> }
      @if (error()) { <div class="alert error" style="margin-top:12px"><span class="material-icons">error</span>{{ error() }}</div> }
    </div>

    @if (loaded()) {
      <div class="grid c3" style="margin-bottom:16px">
        <div class="card card-pad"><div class="mono-caps">Departamentos</div><div style="font-size:28px;font-weight:700">{{ units().rows.length }}</div></div>
        <div class="card card-pad"><div class="mono-caps">Residentes</div><div style="font-size:28px;font-weight:700">{{ residents().rows.length }}</div>
          @if (residents().rows.length && !ctx.premium()) { <div class="small" style="color:#92400e">Crear sus cuentas es Premium: se omitirán. <a routerLink="/app/premium">Ver plan</a></div> }</div>
        <div class="card card-pad"><div class="mono-caps">Gastos</div><div style="font-size:28px;font-weight:700">{{ expenses().rows.length }}</div></div>
      </div>
      @if (problems().length) {
        <div class="alert warn"><span class="material-icons">warning_amber</span><div><strong>{{ problems().length }} fila(s) con problemas; no se importarán:</strong>
          @for (p of problems().slice(0, 15); track $index) { <div>{{ p }}</div> } @if (problems().length > 15) { <div>… y {{ problems().length - 15 }} más.</div> }</div></div>
      }
      <button class="btn primary" (click)="run()" [disabled]="running() || !total()"><span class="material-icons">play_arrow</span> {{ running() ? 'Importando ' + done() + ' de ' + total() + '…' : 'Importar ' + total() + ' registro(s)' }}</button>
    }

    @if (result(); as r) {
      <div class="card card-pad" style="margin-top:16px">
        <h2 style="font-size:18px;margin-bottom:8px">Resultado</h2>
        <p>Creados: <strong>{{ r.created }}</strong> · ya existían (omitidos): <strong>{{ r.skipped }}</strong> · con error: <strong>{{ r.failed.length }}</strong></p>
        @for (f of r.failed.slice(0, 20); track $index) { <div class="small" style="color:#b42318">{{ f }}</div> }
      </div>
    }

    @if (credentials().length) {
      <div class="card" style="margin-top:16px">
        <div class="card-head"><h2 style="font-size:18px">Accesos creados</h2><button class="btn sm" (click)="copyAll()">Copiar todos</button></div>
        <div class="card-pad"><div class="alert info"><span class="material-icons">info</span>Estas contraseñas solo se muestran ahora. Compártelas antes de salir de esta pantalla. Sirven para la app móvil.</div></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Residente</th><th>Depto.</th><th>Correo</th><th>Contraseña</th><th></th></tr></thead>
          <tbody>@for (c of credentials(); track c.email) {
            <tr><td>{{ c.name }}</td><td>{{ c.unit }}</td><td>{{ c.email }}</td><td class="mono">{{ c.password }}</td>
              <td class="right nowrap"><a class="btn sm" [href]="whatsapp(c)" target="_blank" rel="noopener">WhatsApp</a> <a class="btn sm" [href]="mail(c)">Correo</a></td></tr> }</tbody></table></div>
      </div>
    }`
})
export class Import {
  ctx = inject(Ctx);
  private api = inject(Api);

  fileName = signal(''); error = signal(''); loaded = signal(false); running = signal(false); done = signal(0);
  units = signal<Parsed<UnitRow>>({ rows: [], problems: [] });
  residents = signal<Parsed<ResidentRow>>({ rows: [], problems: [] });
  expenses = signal<Parsed<ExpenseRow>>({ rows: [], problems: [] });
  result = signal<{ created: number; skipped: number; failed: string[] } | null>(null);
  credentials = signal<Credential[]>([]);
  problems = computed(() => [...this.units().problems, ...this.residents().problems, ...this.expenses().problems]);
  total = computed(() => this.units().rows.length + (this.ctx.premium() ? this.residents().rows.length : 0) + this.expenses().rows.length);

  async pick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.error.set(''); this.loaded.set(false); this.result.set(null); this.credentials.set([]); this.fileName.set(file.name);
    if (file.size > 2_000_000) { this.error.set('El archivo supera 2 MB.'); return; }
    try {
      const names = await readSheetNames(file);
      const sheet = async (name: string) => names.includes(name) ? await readXlsxFile(file, { sheet: name }) as unknown[][] : [];
      this.units.set(parseUnits(await sheet('Departamentos')));
      this.residents.set(parseResidents(await sheet('Residentes')));
      this.expenses.set(parseExpenses(await sheet('Gastos')));
      if (!['Departamentos', 'Residentes', 'Gastos'].some(n => names.includes(n))) this.error.set('El archivo no tiene las hojas de la plantilla.');
      else this.loaded.set(true);
    } catch { this.error.set('No se pudo leer el archivo. Usa la plantilla en formato .xlsx.'); }
  }

  /** shortcut: se importa fila por fila con las mismas APIs (y validaciones) de la app; no es atomico. Mover al backend si se cargan miles de filas. */
  async run() {
    const buildingId = this.ctx.buildingId()!;
    this.running.set(true); this.done.set(0); this.result.set(null);
    const res = { created: 0, skipped: 0, failed: [] as string[] };
    const attempt = async (label: string, work: () => Promise<boolean>) => {
      try { if (await work()) res.created++; else res.skipped++; }
      catch (e) { const h = e as HttpErrorResponse; res.failed.push(`${label}: ${typeof h.error === 'string' ? h.error : h.error?.message ?? 'error'}`); }
      this.done.update(n => n + 1);
    };
    const get = <T>(path: string, p?: Record<string, number>) => firstValueFrom(this.api.get<T>(path, p));
    const post = <T>(path: string, body: unknown) => firstValueFrom(this.api.post<T>(path, body));

    type U = { idUnit: number; unitNumber: number };
    const known = new Map((await get<U[]>(`/residential/buildings/${buildingId}/units`)).map(u => [u.unitNumber, u.idUnit]));
    for (const u of this.units().rows) {
      await attempt(`Departamento ${u.unitNumber}`, async () => {
        if (known.has(u.unitNumber)) return false;
        const created = await post<U>('/residential/units', { idBuilding: buildingId, ...u, status: 'AVAILABLE' });
        known.set(u.unitNumber, created.idUnit);
        return true;
      });
    }

    if (this.ctx.premium()) {
      const emails = new Set((await get<{ email: string }[]>('/users')).map(u => u.email.toLowerCase()));
      const b = this.ctx.building()!;
      let room = b.residentLimit - b.residentsUsed;     // no crear cuentas que no podran asignarse
      for (const r of this.residents().rows) {
        await attempt(`Residente ${r.email}`, async () => {
          if (emails.has(r.email.toLowerCase())) return false;
          const idUnit = known.get(r.unitNumber);
          if (!idUnit) throw { error: `no existe el departamento ${r.unitNumber}` };
          if (room <= 0) throw { error: 'sin cupo de usuarios en este edificio (pide usuarios extra en Equipo y cupos)' };
          const password = temporaryPassword();
          const user = await post<{ id: number }>('/users', { fullName: r.fullName, email: r.email, password, phone: r.phone,
            documentType: r.documentType, documentNumber: r.documentNumber, roles: [r.role] });
          this.credentials.update(list => [...list, { name: r.fullName, email: r.email, password, phone: r.phone, unit: r.unitNumber }]);
          await post('/residential/user-units', { idUser: user.id, idUnit, relationType: r.role });
          room--;
          return true;
        });
      }
    }

    type E = { amount: number; expenseDate: string; description: string };
    const key = (e: E) => `${e.expenseDate}|${Number(e.amount).toFixed(2)}|${e.description.trim().toLowerCase()}`;
    const have = new Set((await get<E[]>('/payments/expenses', { buildingId })).map(key));
    for (const e of this.expenses().rows) {
      await attempt(`Gasto ${e.expenseDate} ${e.description}`, async () => {
        if (have.has(key(e))) return false;      // volver a subir el mismo archivo no duplica gastos
        await post('/payments/expenses', { buildingId, ...e });
        return true;
      });
    }

    this.result.set(res); this.running.set(false);
    this.ctx.reloadBuildings(); this.ctx.loadUsers();
  }

  private text(c: Credential) { return `Hola ${c.name}, tu acceso a Edifika (app móvil):\nCorreo: ${c.email}\nContraseña: ${c.password}`; }
  whatsapp(c: Credential) { return `https://wa.me/51${c.phone.replace(/\D/g, '').slice(-9)}?text=${encodeURIComponent(this.text(c))}`; }
  mail(c: Credential) { return `mailto:${c.email}?subject=${encodeURIComponent('Tu acceso a Edifika')}&body=${encodeURIComponent(this.text(c))}`; }
  copyAll() { navigator.clipboard.writeText(this.credentials().map(c => this.text(c)).join('\n\n')); }
}
