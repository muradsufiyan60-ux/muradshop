export interface AuthUser {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  roleId: number;
  roleName: string;
  canOverrideNegativeStock: boolean;
  permissions: string[];
  lastLoginAt: string | null;
}

export interface BusinessSettingsDTO {
  id: number;
  businessName: string;
  businessLogoUrl: string | null;
  businessAddress: string | null;
  businessPhone: string | null;
  currency: string;
  dateFormat: string;
  timezone: string;
  taxEnabled: boolean;
  taxRate: string;
  taxLabel: string;
  receiptHeader: string | null;
  receiptFooter: string | null;
  showTaxOnReceipt: boolean;
  defaultLowStockThreshold: number;
  allowNegativeStock: boolean;
  paymentMethods: string[];
}
