import { Injectable, signal } from '@angular/core';

export interface MenuItem { label: string; icon?: string; danger?: boolean; run: () => void; }
interface MenuState { x: number; y: number; items: MenuItem[]; }

/** Menú contextual (clic derecho) reutilizable: cada fila / tarjeta ofrece sus acciones. */
@Injectable({ providedIn: 'root' })
export class ContextMenu {
  readonly state = signal<MenuState | null>(null);

  show(ev: MouseEvent, items: MenuItem[]): void {
    if (!items.length) return; // sin acciones: se deja el menú normal del navegador
    ev.preventDefault();
    ev.stopPropagation();
    const w = 230, h = items.length * 40 + 16;
    const x = Math.min(ev.clientX, window.innerWidth - w - 8);
    const y = Math.min(ev.clientY, window.innerHeight - h - 8);
    this.state.set({ x: Math.max(8, x), y: Math.max(8, y), items });
  }
  close(): void { this.state.set(null); }
  run(item: MenuItem): void { this.close(); item.run(); }
}
