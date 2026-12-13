import { LIMITS, isTable, type PatternDoc } from "./schema";

export function nextTableNumber(doc: PatternDoc): number {
  return doc.objects.filter(isTable).reduce((max, t) => Math.max(max, t.number), 0) + 1;
}

export function isNumberTaken(doc: PatternDoc, n: number, ignoreId?: string): boolean {
  return doc.objects.some((o) => isTable(o) && o.id !== ignoreId && o.number === n);
}

export function isValidTableNumber(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= LIMITS.maxTableNumber;
}
