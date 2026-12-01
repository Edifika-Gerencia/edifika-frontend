import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Ctx } from '../../../../core/services/context';
import { DmyPipe } from '../../../../shared/pipes/format';

@Component({
  selector: 'app-premium',
  imports: [DmyPipe, RouterLink],
  template: `
    <div class="page-head"><div><h1>Mi plan</h1><p>El plan Premium se paga por cada edificio.</p></div></div>

    <div class="card" style="margin-bottom:16px">
      <div class="card-head"><h2 style="font-size:18px">Mis edificios</h2></div>
      @for (b of ctx.buildings(); track b.idBuilding) {
        <div class="list-item"><div style="flex:1"><strong>{{ b.name }}</strong><div class="small muted">
          @if (b.premium) { Vence el {{ b.premiumUntil | dmy }} · {{ b.annual ? 'plan anual' : 'plan mensual' }} · {{ b.residentsUsed }} de {{ b.residentLimit }} usuarios } @else { Sin Premium: gastos, carga por Excel, panel básico y comunicados }</div></div>
          @if (b.premium) { <span class="badge green">Premium</span> } @else { <span class="badge amber">Gratis</span> }</div>
      } @empty { <div class="card-pad muted">Aún no registraste un edificio. <a routerLink="/app/properties">Registrarlo</a></div> }
    </div>

    <div class="grid c2">
      <div class="card card-pad"><h2>Gratis</h2><div style="font-size:30px;font-weight:700;margin:6px 0 14px">S/ 0</div>
        @for (f of free; track f) { <p style="display:flex;gap:8px;margin-bottom:6px"><span class="material-icons" style="color:#059669">check</span>{{ f }}</p> }</div>
      <div class="card card-pad" style="border:2px solid var(--primary)"><h2>Premium</h2><div style="font-size:30px;font-weight:700;margin:6px 0 14px">S/ 250 <span class="muted" style="font-size:15px">al mes por edificio</span></div>
        <div class="alert info" style="margin-bottom:12px"><span class="material-icons">savings</span><div><strong>Plan anual: S/ 2,800 por edificio</strong><div>Ahorras S/ 200 frente a pagar 12 meses (S/ 3,000).</div></div></div>
        @for (f of premium; track f) { <p style="display:flex;gap:8px;margin-bottom:6px"><span class="material-icons" style="color:var(--primary)">workspace_premium</span>{{ f }}</p> }
        <p class="muted" style="margin-top:8px">Usuario extra (residente o administrador): S/ 15 al mes.</p></div>
    </div>
    <div class="alert info" style="margin-top:16px"><span class="material-icons">info</span>Para activar o renovar, el administrador de Edifika registra tu pago. Al vencer tienes 5 días de gracia; después el edificio vuelve a Gratis sin borrar nada.</div>`
})
export class Premium {
  ctx = inject(Ctx);
  free = ['Registrar tu edificio y departamentos', 'Carga de datos por Excel', 'Registro y listado de gastos', 'Panel básico', 'Comunicados'];
  premium = ['3 administradores', '30 propietarios e inquilinos', 'Cobros, pagos, recibos y agua', 'Conciliación bancaria',
    'Reservas, muro y documentos', 'Reportes y exportación', 'Proyección de gastos con IA'];
}
