import { Injectable, signal } from '@angular/core';

export interface ConfirmState { title: string; message: string; okLabel: string; danger: boolean; resolve: (v: boolean) => void; }

@Injectable({ providedIn: 'root' })
export class Confirm {
  readonly state = signal<ConfirmState | null>(null);
  ask(title: string, message: string, okLabel = 'Confirmar', danger = false): Promise<boolean> {
    return new Promise(resolve => this.state.set({ title, message, okLabel, danger, resolve }));
  }
  answer(v: boolean) { this.state()?.resolve(v); this.state.set(null); }
}
