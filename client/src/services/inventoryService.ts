import { api } from '@/lib/api';

export interface CategoryDTO {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  imageUrl: string | null;
  parentId: number | null;
  parentName: string | null;
  status: 'active' | 'archived';
  sortOrder: number;
  directProductCount: number;
  productCount: number;
  childCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductUnitDTO {
  id: number;
  name: string;
  abbreviation: string;
  unitType: 'weight' | 'volume' | 'count' | 'packaging';
  isBaseUnit: boolean;
}

export interface UnitConversionDTO {
  id: number;
  productId: number | null;
  productName: string | null;
  fromUnitId: number;
  toUnitId: number;
  conversionFactor: string;
  fromUnit: ProductUnitDTO | null;
  toUnit: ProductUnitDTO | null;
}

export interface ProductDTO {
  id: number;
  name: string;
  sku: string;
  barcode: string | null;
  imageUrl: string | null;
  description: string | null;
  categoryId: number;
  categoryName: string;
  supplierId: number | null;
  supplierName: string | null;
  baseUnitId: number;
  baseUnitName: string;
  baseUnitAbbr: string;
  purchasePrice: string;
  sellingPrice: string;
  currentStock: string;
  minStockLevel: string;
  trackExpiration: boolean;
  status: 'active' | 'inactive' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface StockBatchDTO {
  id: number;
  batchNumber: string;
  productId: number;
  productName: string;
  productSku: string;
  unitAbbr: string;
  supplierId: number | null;
  supplierName: string | null;
  quantityReceived: string;
  quantityRemaining: string;
  unitCost: string;
  purchaseDate: string;
  manufacturingDate: string | null;
  expirationDate: string | null;
  status: 'active' | 'depleted' | 'expired' | 'quarantined';
  createdAt: string;
}

export interface StockMovementDTO {
  id: number;
  productId: number;
  productName: string;
  productSku: string;
  unitAbbr: string;
  batchId: number | null;
  batchNumber: string | null;
  movementType: string;
  quantity: string;
  previousStock: string;
  newStock: string;
  referenceType: string | null;
  referenceId: number | null;
  referenceCode: string | null;
  userId: number;
  userName: string;
  reason: string | null;
  createdAt: string;
}

export interface DashboardDataDTO {
  kpis: {
    totalProducts: number;
    totalCategories: number;
    totalInventoryValue: string;
    potentialRetailValue: string;
    totalSalesToday: string;
    salesCountToday: number;
    totalPurchasesToday: string;
    purchasesCountToday: number;
    todayExpenses: string;
    todayGrossProfit: string;
    todayProfit: string;
    healthyStockProducts: number;
    lowStockProducts: number;
    outOfStockProducts: number;
    expiringSoonProducts: number;
    expiredProducts: number;
    totalSuppliers: number;
    totalCustomers: number;
  };
  periodSummary: {
    startDate: string;
    endDate: string;
    period: 'daily' | 'weekly' | 'monthly' | 'yearly';
    revenue: string;
    cogs: string;
    grossProfit: string;
    grossMarginPct: number;
    expenses: string;
    netProfit: string;
    netMarginPct: number;
    purchases: string;
    salesCount: number;
    avgOrderValue: string;
    revenueDeltaPct: number | null;
    profitDeltaPct: number | null;
  };
  stockHealth: {
    totalActiveSkus: number;
    healthyCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    expiredCount: number;
    expiring7Count: number;
    expiring30Count: number;
    expiring60Count: number;
  };
  charts: {
    trendSeries: Array<{
      period: string;
      revenue: number;
      cogs: number;
      grossProfit: number;
      expenses: number;
      netProfit: number;
      purchases: number;
      purchaseCount: number;
      salesCount: number;
    }>;
    monthlyRevenue: Array<{
      month: string;
      revenue: number;
      cogs: number;
      gross_profit: number;
      purchases: number;
      expenses: number;
      net_profit: number;
    }>;
    bestSellingProducts: Array<{
      productId: number;
      productName: string;
      sku: string;
      unitAbbr: string;
      quantitySold: number;
      revenue: number;
      profit: number;
      marginPct: number;
    }>;
    inventoryByCategory: Array<{
      category: string;
      product_count: number;
      stock_value: number;
      retail_value: number;
      percentage: number;
    }>;
    paymentMethods: Array<{
      method: string;
      count: number;
      amount: number;
      percentage: number;
    }>;
  };
  recentSales: Array<{
    id: number;
    invoiceNumber: string;
    customerName: string | null;
    totalAmount: string;
    status: string;
    saleDate: string;
  }>;
  recentPurchases: Array<{
    id: number;
    purchaseNumber: string;
    supplierName: string;
    totalCost: string;
    status: string;
    orderDate: string;
  }>;
  recentMovements: Array<{
    id: number;
    productName: string;
    unitAbbr: string;
    movementType: string;
    quantity: string;
    newStock: string;
    userName: string;
    createdAt: string;
  }>;
  alerts: {
    lowStock: Array<{
      id: number;
      name: string;
      currentStock: string;
      minStockLevel: string;
      unitAbbr: string;
    }>;
    expiring: Array<{
      id: number;
      batchNumber: string;
      productName: string;
      expirationDate: string;
      quantityRemaining: string;
    }>;
  };
}

export const dashboardService = {
  getOverview: async (params: {
    period: 'daily' | 'weekly' | 'monthly' | 'yearly';
    startDate?: string;
    endDate?: string;
  }) => {
    const res = await api.get<DashboardDataDTO>('/dashboard', params);
    return res.data;
  },
};

export const categoryService = {
  list: async (params?: { status?: string; search?: string }) => {
    const res = await api.get<CategoryDTO[]>('/categories', params);
    return res.data;
  },
  create: async (payload: {
    name: string;
    description?: string | null;
    icon?: string | null;
    parentId?: number | null;
    sortOrder?: number;
  }) => {
    const res = await api.post<CategoryDTO>('/categories', payload);
    return res.data;
  },
  update: async (id: number, payload: Partial<CategoryDTO>) => {
    const res = await api.patch<CategoryDTO>(`/categories/${id}`, payload);
    return res.data;
  },
  remove: async (id: number, reassignToCategoryId?: number) => {
    await api.delete(
      `/categories/${id}${reassignToCategoryId ? `?reassignToCategoryId=${reassignToCategoryId}` : ''}`
    );
  },
};

export const unitService = {
  listUnits: async () => {
    const res = await api.get<ProductUnitDTO[]>('/units');
    return res.data;
  },
  createUnit: async (payload: {
    name: string;
    abbreviation: string;
    unitType: 'weight' | 'volume' | 'count' | 'packaging';
    isBaseUnit?: boolean;
  }) => {
    const res = await api.post<ProductUnitDTO>('/units', payload);
    return res.data;
  },
  listConversions: async (productId?: number) => {
    const res = await api.get<UnitConversionDTO[]>(
      '/units/conversions',
      productId ? { productId } : undefined
    );
    return res.data;
  },
  createConversion: async (payload: {
    productId?: number | null;
    fromUnitId: number;
    toUnitId: number;
    conversionFactor: number;
  }) => {
    const res = await api.post<UnitConversionDTO>('/units/conversions', payload);
    return res.data;
  },
  deleteConversion: async (id: number) => {
    await api.delete(`/units/conversions/${id}`);
  },
};

export const productService = {
  list: async (params?: Record<string, string | number | undefined>) => {
    return api.get<ProductDTO[]>('/products', params);
  },
  getById: async (id: number) => {
    const res = await api.get<
      ProductDTO & {
        conversions: UnitConversionDTO[];
        batches: StockBatchDTO[];
        movements: StockMovementDTO[];
      }
    >(`/products/${id}`);
    return res.data;
  },
  create: async (payload: Record<string, unknown>) => {
    const res = await api.post<ProductDTO>('/products', payload);
    return res.data;
  },
  update: async (id: number, payload: Record<string, unknown>) => {
    const res = await api.patch<ProductDTO>(`/products/${id}`, payload);
    return res.data;
  },
  remove: async (id: number, hard = false) => {
    await api.delete(`/products/${id}${hard ? '?hard=true' : ''}`);
  },
  importBulk: async (items: Record<string, unknown>[]) => {
    const res = await api.post<{ importedCount: number }>('/products/import', { items });
    return res.data;
  },
  exportAll: async () => {
    const res = await api.get<Record<string, unknown>[]>('/products/export');
    return res.data;
  },
};

export const inventoryService = {
  list: async (params?: Record<string, string | number | undefined>) => {
    return api.get<
      Array<{
        id: number;
        name: string;
        sku: string;
        categoryName: string;
        baseUnitAbbr: string;
        purchasePrice: string;
        sellingPrice: string;
        currentStock: string;
        minStockLevel: string;
        stockValue: string;
        trackExpiration: boolean;
        status: string;
      }>
    >('/inventory', params);
  },
  createAdjustment: async (payload: Record<string, unknown>) => {
    const res = await api.post('/inventory/adjustments', payload);
    return res.data;
  },
  listMovements: async (params?: Record<string, string | number | undefined>) => {
    return api.get<StockMovementDTO[]>('/inventory/movements', params);
  },
};

export const batchService = {
  list: async (params?: Record<string, string | number | undefined>) => {
    return api.get<StockBatchDTO[]>('/batches', params);
  },
  getSummary: async () => {
    const res = await api.get<{
      expiredCount: number;
      expiring7Count: number;
      expiring30Count: number;
      expiring60Count: number;
    }>('/batches/summary');
    return res.data;
  },
  updateStatus: async (id: number, payload: { status: string; reason: string }) => {
    const res = await api.patch(`/batches/${id}/status`, payload);
    return res.data;
  },
};
