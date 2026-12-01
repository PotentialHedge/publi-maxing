/**
 * CO₂ a car would have emitted over the same distance. 170 g/km is roughly the real-world
 * average of the Swiss car fleet, fuel production included (mobitool / BFE ballpark). The bike
 * itself counts as zero: this is "if you had driven", not a life-cycle comparison.
 */
export const CAR_CO2_G_PER_KM = 170;

export function carCo2Kg(metres: number): number {
  return (metres / 1000) * (CAR_CO2_G_PER_KM / 1000);
}

/** "8.4 kg", "312 kg", "1.2 t". */
export function co2(kg: number): string {
  if (kg >= 1000) return `${(kg / 1000).toFixed(1)} t`;
  return kg >= 100 ? `${Math.round(kg)} kg` : `${kg.toFixed(1)} kg`;
}
