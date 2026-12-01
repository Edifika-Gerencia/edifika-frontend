export interface HistoryPoint { period: string; amount: number; }
export interface ForecastPoint { period: string; predictedExpense: number; lower: number; upper: number; }
export interface ErrorMetrics { mae: number; rmse: number; r2: number | null; }
export interface ModelMetrics {
  lstm: ErrorMetrics;
  baselines: Record<'last_value' | 'moving_average_12' | 'seasonal_naive', ErrorMetrics>;
  improves_on_best_baseline: boolean;
  best_baseline: string;
}
export interface Prediction {
  buildingId: number; currency: string; model: string; status: string; demo: boolean;
  modelTrainedOnSyntheticData: boolean; modelTrainedAt: string; modelVersion: string;
  dataUpToPeriod: string; history: HistoryPoint[]; forecast: ForecastPoint[];
  metrics: ModelMetrics; warnings: string[]; disclaimer: string; latencyMs: number;
}
export interface TrainStatus { status: 'idle' | 'running' | 'done' | 'failed'; error?: string | null; }
