export interface CommonArea {
  id: number; buildingId: number; name: string; description: string | null; capacity: number; openTime: string; closeTime: string;
  maxHours: number; price: number; penaltyAmount: number; active: boolean;
}

export interface Reservation {
  id: number; commonAreaId: number; commonAreaName: string; buildingId: number; unitId: number; userId: number;
  reservationDate: string; startTime: string; endTime: string; status: string; price: number; penaltyApplied: boolean;
  penaltyAmount: number; notes: string | null;
}
