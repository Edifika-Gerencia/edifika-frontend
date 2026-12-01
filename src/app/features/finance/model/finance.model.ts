export interface Fee {
  id: number; buildingId: number; unitId: number; period: string; type: string; description: string;
  amount: number; paidAmount: number; balance: number; dueDate: string; status: string; overdue: boolean;
}

export interface Payment {
  id: number; feeId: number; buildingId: number; unitId: number; registeredBy: number; amount: number; method: string;
  reference: string | null; paymentDate: string; status: string; receiptId: number | null; receiptNumber: string | null;
  reconciled: boolean; notes: string | null; voidReason: string | null; createdAt: string;
}

export interface Receipt {
  id: number; number: string; paymentId: number; feeId: number; buildingId: number; unitId: number; period: string;
  concept: string; amount: number; balanceAfter: number; method: string; status: string; issuedAt: string;
}

export interface Expense {
  id: number; buildingId: number; category: string; description: string; supplier: string | null; amount: number;
  expenseDate: string; documentId: number | null;
}

export interface WaterTariff { id: number; buildingId: number; pricePerM3: number; fixedCharge: number; }

export interface WaterReading {
  id: number; buildingId: number; unitId: number; period: string; previousReading: number; currentReading: number;
  consumption: number; pricePerM3: number; amount: number; feeId: number | null; readingDate: string;
}

export interface BankMovement {
  id: number; buildingId: number; movementDate: string; description: string; reference: string | null; amount: number;
  status: 'UNMATCHED' | 'MATCHED'; paymentId: number | null;
}

export interface DocumentItem {
  id: number; buildingId: number; type: string; name: string; description: string | null; originalFilename: string;
  contentType: string; sizeBytes: number; relatedType: string; relatedId: number | null; visibleToResidents: boolean; createdAt: string;
}

export interface FinanceSummary {
  buildingId: number; totalBilled: number; totalCollected: number; totalPending: number; totalOverdue: number;
  collectionRate: number; overdueRate: number; totalExpenses: number; balance: number;
  expensesByCategory: Record<string, number>;
  monthly: { period: string; billed: number; collected: number; expenses: number }[];
  topDebtors: { unitId: number; overdueAmount: number }[];
  waterConsumptionM3: number; waterBilled: number; bankUnmatched: number; bankMatched: number; paymentsNotReconciled: number;
  reservationIncome?: number; reservationPenalties?: number;
  areas?: { areaId: number; areaName: string; reservations: number; income: number; penalties: number }[];
}

export interface MySummary { unitIds: number[]; totalPending: number; totalOverdue: number; totalPaid: number; openFees: number; nextDueDate: string | null; }

export interface PaymentNotice {
  id: number; buildingId: number; unitId: number; feeId: number; amount: number; method: string; operationNumber: string;
  paidDate: string; note: string | null; status: 'PENDING' | 'CONFIRMED' | 'REJECTED'; submittedBy: number; submittedAt: string;
  reviewedAt: string | null; reviewNote: string | null; paymentId: number | null; reconciled: boolean;
}
