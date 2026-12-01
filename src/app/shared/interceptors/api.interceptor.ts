import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { Auth } from '../../features/auth/services/auth';
import { Toast } from '../services/toast';

/** Adjunta el JWT y traduce los errores del backend a mensajes comprensibles. */
export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(Auth);
  const toast = inject(Toast);
  const token = auth.token();
  const isAuthCall = req.url.includes('/authentication/');
  const r = token && !isAuthCall ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(r).pipe(catchError((e: HttpErrorResponse) => {
    if (e.status === 503 && req.url.includes('/reports/forecast/')) {
      // la pantalla de IA muestra su propio mensaje y reintenta: sin avisos repetidos
    } else if (e.status === 401 && !isAuthCall) {
      auth.logout();
      toast.error('Tu sesión expiró. Inicia sesión nuevamente.');
    } else if (e.status === 0) {
      toast.error('No se pudo conectar con el servidor. Verifica que los servicios estén en ejecución.');
    } else if (!isAuthCall || e.status >= 500) {
      toast.error(messageOf(e));
    }
    return throwError(() => e);
  }));
};

export function messageOf(e: HttpErrorResponse): string {
  const b = e.error;
  if (typeof b === 'string' && b) return b;
  if (b?.message) return b.message;
  if (e.status === 403) return 'No tienes permiso para realizar esta operación.';
  if (e.status === 404) return 'No se encontró el recurso solicitado.';
  if (e.status >= 500) return 'Error del servidor. Intenta nuevamente.';
  return 'No se pudo completar la operación.';
}
