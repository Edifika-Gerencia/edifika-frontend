export type Role = 'SUPERADMIN' | 'ADMIN' | 'OWNER' | 'TENANT';

export interface Session { id: number; email: string; token: string; fullName: string; roles: Role[]; }
