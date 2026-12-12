/** Estimated litres, based on the configured average consumption, not refuelling records. */
export function estimatedFuelLiters(km: number, litersPer100Km: number | null | undefined): number | null {
  if (!Number.isFinite(km) || km < 0 || litersPer100Km == null || !Number.isFinite(litersPer100Km) || litersPer100Km <= 0) return null;
  return Math.round(km * litersPer100Km) / 100;
}
