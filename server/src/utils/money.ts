/**
 * Exact decimal helpers for financial (2 decimals) and inventory quantity (3 decimals) calculations.
 * Avoids IEEE-754 floating-point drift by scaling to integers before arithmetic.
 */

export function toCents(value: string | number): number {
  const num = typeof value === 'number' ? value : Number.parseFloat(value || '0');
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromCents(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function toMoneyNumber(value: string | number): number {
  return toCents(value) / 100;
}

export function addMoney(a: string | number, b: string | number): string {
  return fromCents(toCents(a) + toCents(b));
}

export function subtractMoney(a: string | number, b: string | number): string {
  return fromCents(toCents(a) - toCents(b));
}

export function multiplyMoney(unitPrice: string | number, quantity: string | number): string {
  const unitCents = toCents(unitPrice);
  const qtyMilli = toMilliQty(quantity);
  return fromCents(Math.round((unitCents * qtyMilli) / 1000));
}

export function toMilliQty(value: string | number): number {
  const num = typeof value === 'number' ? value : Number.parseFloat(value || '0');
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 1000);
}

export function fromMilliQty(milli: number): string {
  return (milli / 1000).toFixed(3);
}

export function addQty(a: string | number, b: string | number): string {
  return fromMilliQty(toMilliQty(a) + toMilliQty(b));
}

export function subtractQty(a: string | number, b: string | number): string {
  return fromMilliQty(toMilliQty(a) - toMilliQty(b));
}

export function multiplyQty(qty: string | number, factor: string | number): string {
  const numQty = typeof qty === 'number' ? qty : Number.parseFloat(qty || '0');
  const numFactor = typeof factor === 'number' ? factor : Number.parseFloat(factor || '0');
  return fromMilliQty(Math.round(numQty * numFactor * 1000));
}
