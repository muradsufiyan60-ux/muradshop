import { useQuery } from '@tanstack/react-query';
import { adminService } from '@/services/adminService';
import { useAuth } from './useAuth';

export function useSettings() {
  const { isAuthenticated } = useAuth();

  const { data } = useQuery({
    queryKey: ['settings'],
    queryFn: adminService.getSettings,
    enabled: isAuthenticated,
    staleTime: 5 * 60 * 1000,
  });

  return {
    settings: data ?? null,
    currency: data?.currency ?? 'ETB',
    timezone: data?.timezone ?? 'Africa/Addis_Ababa',
    dateFormat: data?.dateFormat ?? 'YYYY-MM-DD',
    taxEnabled: data?.taxEnabled ?? false,
    taxRate: Number.parseFloat(data?.taxRate ?? '0') || 0,
    taxLabel: data?.taxLabel ?? 'VAT',
    showTaxOnReceipt: data?.showTaxOnReceipt ?? true,
    allowNegativeStock: data?.allowNegativeStock ?? false,
    defaultLowStockThreshold: data?.defaultLowStockThreshold ?? 10,
    paymentMethods: data?.paymentMethods?.length
      ? data.paymentMethods
      : ['Cash', 'Bank Transfer', 'Mobile Money'],
  };
}
