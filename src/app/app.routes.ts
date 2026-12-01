import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard, superAdminGuard } from './shared/guards/auth.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'app/dashboard', pathMatch: 'full' },
  { path: 'login', canActivate: [guestGuard], loadComponent: () => import('./features/auth/pages/login/login').then(m => m.Login) },
  { path: 'register', canActivate: [guestGuard], loadComponent: () => import('./features/auth/pages/register/register').then(m => m.Register) },
  {
    path: 'app',
    canActivate: [authGuard],
    loadComponent: () => import('./core/layout/shell/shell').then(m => m.Shell),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'dashboard', canActivate: [adminGuard], loadComponent: () => import('./features/dashboard/pages/dashboard/dashboard').then(m => m.Dashboard) },
      { path: 'properties', canActivate: [adminGuard], loadComponent: () => import('./features/buildings/pages/properties/properties').then(m => m.Properties) },
      { path: 'users', canActivate: [adminGuard], loadComponent: () => import('./features/users/pages/users/users').then(m => m.Users) },
      { path: 'fees', canActivate: [adminGuard], loadComponent: () => import('./features/finance/pages/fees/fees').then(m => m.Fees) },
      { path: 'payments', canActivate: [adminGuard], loadComponent: () => import('./features/finance/pages/payments/payments').then(m => m.Payments) },
      { path: 'receipts', canActivate: [adminGuard], loadComponent: () => import('./features/finance/pages/receipts/receipts').then(m => m.Receipts) },
      { path: 'expenses', canActivate: [adminGuard], loadComponent: () => import('./features/finance/pages/expenses/expenses').then(m => m.Expenses) },
      { path: 'water', canActivate: [adminGuard], loadComponent: () => import('./features/finance/pages/water/water').then(m => m.Water) },
      { path: 'bank', canActivate: [adminGuard], loadComponent: () => import('./features/finance/pages/bank/bank').then(m => m.Bank) },
      { path: 'documents', canActivate: [adminGuard], loadComponent: () => import('./features/finance/pages/documents/documents').then(m => m.Documents) },
      { path: 'community', canActivate: [adminGuard], loadComponent: () => import('./features/forum/pages/community/community').then(m => m.Community) },
      { path: 'announcements', canActivate: [adminGuard], loadComponent: () => import('./features/communications/pages/announcements/announcements').then(m => m.Announcements) },
      { path: 'reservations', canActivate: [adminGuard], loadComponent: () => import('./features/reservations/pages/reservations/reservations').then(m => m.Reservations) },
      { path: 'forecast', canActivate: [adminGuard], loadComponent: () => import('./features/forecast/pages/forecast/forecast').then(m => m.Forecast) },
      { path: 'reports', canActivate: [adminGuard], loadComponent: () => import('./features/finance/pages/reports/reports').then(m => m.Reports) },
      { path: 'notifications', loadComponent: () => import('./features/communications/pages/notifications/notifications').then(m => m.Notifications) },
      { path: 'import', canActivate: [adminGuard], loadComponent: () => import('./features/import/pages/import/import').then(m => m.Import) },
      { path: 'team', canActivate: [adminGuard], loadComponent: () => import('./features/team/pages/team/team').then(m => m.Team) },
      { path: 'premium', canActivate: [adminGuard], loadComponent: () => import('./features/plan/pages/premium/premium').then(m => m.Premium) },
      { path: 'admins', canActivate: [superAdminGuard], loadComponent: () => import('./features/admins/pages/admins/admins').then(m => m.Admins) },
      { path: 'profile', loadComponent: () => import('./features/users/pages/profile/profile').then(m => m.Profile) }
    ]
  },
  { path: '**', redirectTo: 'app/dashboard' }
];
