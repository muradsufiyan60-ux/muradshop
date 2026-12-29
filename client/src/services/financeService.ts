import { api } from '@/lib/api';

export interface ExpenseCategoryDTO {
  id: number;
  name: string;
  description: string | null;
  isSystem: boolean;
}

export interface ExpenseDTO {
  id: number;
  expenseCategoryId: number;
  categoryName: string;
  description: string;
  amount: string;
  paymentMethod: string;
  expenseDate: string;
  recordedById: number;
  recordedByName: string;
  notes: string | null;
  attachmentUrl: string | null;
  attachmentName: string | null;
  createdAt: string;
}

export const expenseService = {
  listCategories: async () => {
    const res = await api.get<ExpenseCategoryDTO[]>('/expenses/categories');
    return res.data;
  },
  createCategory: async (payload: { name: string; description?: string }) => {
    const res = await api.post<ExpenseCategoryDTO>('/expenses/categories', payload);
    return res.data;
  },
  list: async (params?: Record<string, string | number | undefined>) => {
    return api.get<{ items: ExpenseDTO[]; totalAmount: string }>('/expenses', params);
  },
  create: async (payload: Record<string, unknown>) => {
    const res = await api.post<ExpenseDTO>('/expenses', payload);
    return res.data;
  },
  update: async (id: number, payload: Record<string, unknown>) => {
    const res = await api.patch<ExpenseDTO>(`/expenses/${id}`, payload);
    return res.data;
  },
  remove: async (id: number) => {
    await api.delete(`/expenses/${id}`);
  },
};

export interface FinancialReportDTO {
  period: { startDate: string; endDate: string };
  statement: {
    revenue: string;
    taxCollected: string;
    grossBilled: string;
    cogs: string;
    grossProfit: string;
    grossMarginPct: number;
    operatingExpenses: string;
    netOperatingProfit: string;
    netMarginPct: number;
    totalCustomerReceivables: string;
    totalSupplierPayables: string;
  };
  financialTrend?: Array<{
    date: string;
    revenue: number;
    grossProfit: number;
    expenses: number;
    netProfit: number;
  }>;
  expenseBreakdown: Array<{
    categoryId: number;
    categoryName: string;
    totalAmount: string;
    count: number;
  }>;
  customerBalances: Array<{
    id: number;
    fullName: string;
    phone: string | null;
    outstandingBalance: string;
  }>;
  supplierBalances: Array<{
    id: number;
    name: string;
    phone: string;
    outstandingBalance: string;
  }>;
}

export const reportService = {
  sales: async (params?: Record<string, string | number | undefined>) => {
    const res = await api.get<{
      periodSeries: Array<{
        period: string;
        transactions: number;
        revenue: string;
        cogs: string;
        gross_profit: string;
      }>;
      byProduct: Array<{
        productId: number;
        productName: string;
        sku: string;
        unitAbbr: string;
        quantitySold: string;
        revenue: string;
        profit: string;
      }>;
      byCategory: Array<{
        categoryId: number;
        categoryName: string;
        revenue: string;
        profit: string;
        unitsSold: string;
      }>;
      byCashier: Array<{
        userId: number;
        cashierName: string;
        transactions: number;
        totalSales: string;
        grossProfit: string;
      }>;
      byPaymentMethod?: Array<{
        method: string;
        transactions: number;
        amount: string;
      }>;
      topCustomers?: Array<{
        customerId: number;
        customerName: string;
        customerType: string;
        orders: number;
        totalSpent: string;
        grossProfit: string;
      }>;
    }>('/reports/sales', params);
    return res.data;
  },
  purchases: async (params?: Record<string, string | number | undefined>) => {
    const res = await api.get<{
      history: Array<{
        id: number;
        purchaseNumber: string;
        supplierName: string;
        status: string;
        orderDate: string;
        totalCost: string;
        paidAmount: string;
        balanceDue: string;
      }>;
      bySupplier: Array<{
        supplierId: number;
        supplierName: string;
        orderCount: number;
        totalPurchased: string;
        totalPaid: string;
        outstandingBalance: string;
      }>;
    }>('/reports/purchases', params);
    return res.data;
  },
  inventory: async (params?: Record<string, string | number | undefined>) => {
    const res = await api.get<{
      summary: {
        totalSkus: number;
        totalCostValuation: string;
        totalRetailValuation: string;
        lowStockCount: number;
        outOfStockCount: number;
        expiredCount: number;
      };
      currentStock: Array<{
        id: number;
        name: string;
        sku: string;
        categoryName: string;
        unitAbbr: string;
        currentStock: string;
        minStockLevel: string;
        purchasePrice: string;
        sellingPrice: string;
        stockValuation: string;
        retailValuation: string;
      }>;
      lowStock: Array<Record<string, unknown>>;
      outOfStock: Array<Record<string, unknown>>;
      expiredBatches: Array<{
        id: number;
        batchNumber: string;
        productName: string;
        quantityRemaining: string;
        unitAbbr: string;
        expirationDate: string;
        status: string;
      }>;
      recentMovements: Array<Record<string, unknown>>;
    }>('/reports/inventory', params);
    return res.data;
  },
  financial: async (params?: Record<string, string | number | undefined>) => {
    const res = await api.get<FinancialReportDTO>('/reports/financial', params);
    return res.data;
  },
};
