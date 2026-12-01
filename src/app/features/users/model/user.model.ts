import { Role } from '../../auth/model/session.model';
export interface User { createdBy?: number | null; createdAt?: string; lastLoginAt?: string | null; id: number; fullName: string; email: string; phone: string; status: string; documentType: string; documentNumber: string; roles: Role[]; }
