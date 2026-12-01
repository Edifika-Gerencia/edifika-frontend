import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

type Params = Record<string, string | number | boolean | null | undefined>;

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);
  readonly base = environment.apiUrl.replace(/\/+$/, '');

  private params(p?: Params): HttpParams {
    let hp = new HttpParams();
    for (const [k, v] of Object.entries(p ?? {})) if (v !== null && v !== undefined && v !== '') hp = hp.set(k, String(v));
    return hp;
  }
  get<T>(path: string, p?: Params): Observable<T> { return this.http.get<T>(`${this.base}${path}`, { params: this.params(p) }); }
  post<T>(path: string, body: unknown = {}, p?: Params): Observable<T> { return this.http.post<T>(`${this.base}${path}`, body, { params: this.params(p) }); }
  put<T>(path: string, body: unknown = {}, p?: Params): Observable<T> { return this.http.put<T>(`${this.base}${path}`, body, { params: this.params(p) }); }
  patch<T>(path: string, body: unknown = {}, p?: Params): Observable<T> { return this.http.patch<T>(`${this.base}${path}`, body, { params: this.params(p) }); }
  delete<T>(path: string): Observable<T> { return this.http.delete<T>(`${this.base}${path}`); }
  blob(path: string, p?: Params): Observable<Blob> { return this.http.get(`${this.base}${path}`, { params: this.params(p), responseType: 'blob' }); }

  /** Descarga un archivo autenticado (el token viaja en la cabecera, no en la URL). */
  download(path: string, filename: string, p?: Params): void {
    this.blob(path, p).subscribe(b => {
      const url = URL.createObjectURL(b);
      const a = document.createElement('a');
      a.href = url; a.download = filename; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    });
  }
}
