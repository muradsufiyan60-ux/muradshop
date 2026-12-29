import { useCallback } from 'react';
import { useSettings } from './useSettings';
import {
  formatCompactCurrency as baseCompactCurrency,
  formatCurrency as baseFormatCurrency,
  formatDate as baseFormatDate,
  formatDateTime as baseFormatDateTime,
  formatQuantity,
} from '@/lib/formatters';

export function useFormatters() {
  const { currency, timezone, dateFormat } = useSettings();

  const formatCurrency = useCallback(
    (amount: string | number | null | undefined, overrideCurrency?: string) =>
      baseFormatCurrency(amount, overrideCurrency ?? currency),
    [currency]
  );

  const formatCompactCurrency = useCallback(
    (amount: string | number | null | undefined, overrideCurrency?: string) =>
      baseCompactCurrency(amount, overrideCurrency ?? currency),
    [currency]
  );

  const formatDate = useCallback(
    (value: string | Date | null | undefined) =>
      baseFormatDate(value, timezone, dateFormat),
    [timezone, dateFormat]
  );

  const formatDateTime = useCallback(
    (value: string | Date | null | undefined) =>
      baseFormatDateTime(value, timezone),
    [timezone]
  );

  return {
    currency,
    timezone,
    dateFormat,
    formatCurrency,
    formatCompactCurrency,
    formatDate,
    formatDateTime,
    formatQuantity,
  };
}
