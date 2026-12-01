import { Injectable, signal } from '@angular/core';

export interface ToastMsg { id: number; kind: 'success' | 'error'; text: string; }

@Injectable({ providedIn: 'root' })
export class Toast {
  readonly items = signal<ToastMsg[]>([]);
  private n = 0;
  success(text: string) { this.push('success', text); }
  error(text: string) { this.push('error', text); }
  private push(kind: ToastMsg['kind'], text: string) {
    const id = ++this.n;
    this.items.update(a => [...a, { id, kind, text }]);
    setTimeout(() => this.items.update(a => a.filter(t => t.id !== id)), kind === 'error' ? 6000 : 3500);
  }
}
