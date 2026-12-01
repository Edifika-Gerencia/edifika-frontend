import { Component, ChangeDetectionStrategy, HostListener, inject, input, output } from '@angular/core';
import { Toast } from '../../services/toast';
import { Confirm } from '../../services/confirm';
import { ContextMenu } from '../../services/context-menu';

@Component({
  selector: 'app-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="overlay" (mousedown)="backdrop($event)">
      <div class="modal" [class.wide]="wide()" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h2>{{ title() }}</h2>
          <button class="btn icon ghost" type="button" (click)="closed.emit()" aria-label="Cerrar"><span class="material-icons">close</span></button>
        </div>
        <div class="modal-body"><ng-content /></div>
        <div class="modal-foot"><ng-content select="[footer]" /></div>
      </div>
    </div>`
})
export class Modal {
  title = input.required<string>();
  wide = input(false);
  closed = output<void>();
  /** Cierra solo si se hace clic en el fondo (sin devolver valor, para no cancelar el foco de los campos). */
  backdrop(e: Event): void { if (e.target === e.currentTarget) this.closed.emit(); }
}

@Component({
  selector: 'app-host',
  template: `
    <div class="toasts">
      @for (t of toast.items(); track t.id) {
        <div class="toast" [class.success]="t.kind==='success'" [class.error]="t.kind==='error'">
          <span class="material-icons">{{ t.kind === 'success' ? 'check_circle' : 'error' }}</span><span>{{ t.text }}</span>
        </div>
      }
    </div>
    @if (menu.state(); as m) {
      <div class="ctx-scrim" (mousedown)="menu.close()" (contextmenu)="$event.preventDefault(); menu.close()"></div>
      <div class="ctx-menu" [style.left.px]="m.x" [style.top.px]="m.y" role="menu">
        @for (i of m.items; track i.label) {
          <button type="button" role="menuitem" class="ctx-item" [class.danger]="i.danger" (click)="menu.run(i)">
            @if (i.icon) { <span class="material-icons">{{ i.icon }}</span> }{{ i.label }}
          </button>
        }
      </div>
    }
    @if (confirm.state(); as c) {
      <div class="overlay">
        <div class="modal" style="max-width:420px">
          <div class="modal-body">
            <h2 style="margin-bottom:6px">{{ c.title }}</h2>
            <p class="muted">{{ c.message }}</p>
          </div>
          <div class="modal-foot">
            <button class="btn" (click)="confirm.answer(false)">Cancelar</button>
            <button class="btn" [class.danger]="c.danger" [class.primary]="!c.danger" (click)="confirm.answer(true)">{{ c.okLabel }}</button>
          </div>
        </div>
      </div>
    }`
})
export class Host {
  toast = inject(Toast);
  confirm = inject(Confirm);
  menu = inject(ContextMenu);

  @HostListener('document:keydown.escape') onEsc() { this.menu.close(); this.confirm.state() && this.confirm.answer(false); }
  @HostListener('window:scroll') @HostListener('window:resize') onMove() { this.menu.close(); }
}

@Component({
  selector: 'app-empty',
  template: `<div class="empty"><span class="material-icons">{{ icon() }}</span><p>{{ text() }}</p></div>`
})
export class Empty {
  icon = input('inbox');
  text = input('No hay información para mostrar.');
}

@Component({
  selector: 'app-stat',
  template: `
    <div class="card stat">
      <div class="icon" [class]="color()"><span class="material-icons">{{ icon() }}</span></div>
      <div><div class="label">{{ label() }}</div><div class="value mono">{{ value() }}</div>@if (sub()) { <div class="sub">{{ sub() }}</div> }</div>
    </div>`
})
export class Stat {
  label = input.required<string>();
  value = input.required<string | number>();
  icon = input('analytics');
  color = input('');
  sub = input('');
}
