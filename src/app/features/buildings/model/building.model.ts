export interface Building {
  idBuilding: number; name: string; address: string; district: string; city: string; adminId: number;
  premium: boolean; premiumUntil: string | null; annual: boolean; residentsUsed: number; residentLimit: number;
  adminsUsed: number; adminLimit: number; requestedResidents: number; requestedAdmins: number; monthlyAmount: number;
}

export interface Unit {
  idUnit: number; idBuilding: number; unitNumber: number; floor: number; coveredArea: number; totalArea: number;
  participationPercentage: number; distributionPercentage: number; status: 'AVAILABLE' | 'OCCUPIED' | 'INACTIVE';
}

export interface UserUnit {
  idUserUnit: number; idUnit: number; idBuilding: number; unitNumber: number; idUser: number;
  startDate: string; endDate: string | null; status: string; relationType: 'OWNER' | 'TENANT' | 'POSSESSOR' | null;
}

export interface Occupancy {
  totalUnits: number; occupiedUnits: number; availableUnits: number; inactiveUnits: number; occupancyRate: number;
  activeResidents: number; owners: number; tenants: number;
}
