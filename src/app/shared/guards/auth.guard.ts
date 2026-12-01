import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../../features/auth/services/auth';

const to = (url: string) => inject(Router).createUrlTree([url]);
const home = (auth: Auth) => auth.isSuperAdmin() ? '/app/admins' : '/app/dashboard';

export const authGuard: CanActivateFn = () => inject(Auth).isLoggedIn() ? true : to('/login');
export const guestGuard: CanActivateFn = () => { const a = inject(Auth); return a.isLoggedIn() ? to(home(a)) : true; };
export const adminGuard: CanActivateFn = () => { const a = inject(Auth); return a.isAdmin() ? true : to(home(a)); };
export const superAdminGuard: CanActivateFn = () => { const a = inject(Auth); return a.isSuperAdmin() ? true : to(home(a)); };
