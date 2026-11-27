import type { WeightUnit } from './hydration';

const LBS_PER_KG = 2.2046226218487757;

// Kilograms are canonical; the selected unit changes presentation only.
export function weightFromKg(kg: number, unit: WeightUnit) {
  return unit === 'lbs' ? kg * LBS_PER_KG : kg;
}
export function weightToKg(value: number, unit: WeightUnit) {
  return unit === 'lbs' ? value / LBS_PER_KG : value;
}
export function isValidWeightKg(value: number) {
  return Number.isFinite(value) && value >= 10 && value <= 350;
}
export function formatWeight(kg: number, unit: WeightUnit) {
  return String(Number(weightFromKg(kg, unit).toFixed(1)));
}
