import { describe, it, expect } from 'vitest';
import { formatCurrency, formatQuantity, formatDate } from '../formatters';

describe('Client formatters', () => {
  it('formats ETB currency amounts with two decimals and grouping', () => {
    expect(formatCurrency(1250)).toBe('ETB 1,250.00');
    expect(formatCurrency('84.5')).toBe('ETB 84.50');
    expect(formatCurrency(null, 'USD')).toBe('USD 0.00');
  });

  it('formats integer and fractional stock quantities cleanly', () => {
    expect(formatQuantity('10.000')).toBe('10');
    expect(formatQuantity('2.5')).toBe('2.5');
    expect(formatQuantity(undefined)).toBe('0');
  });

  it('formats dates safely and returns dash for empty/invalid dates', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('invalid-date')).toBe('—');
    expect(formatDate('2026-12-29T05:00:00Z', 'Africa/Addis_Ababa')).toBe('2026-12-29');
  });
});
