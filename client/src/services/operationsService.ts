import { api } from '@/lib/api';

export interface SupplierDTO {
  id: number;
  name: string;
  contactPerson: string | null;
  phone: string;
  email: string | null;
  address: string | null;
  businessDescription: string | null;
  outstandingBalance: string;
  status: 'active' | 'inactive';
  createdAt: string;
}

export interface CustomerDTO {
  id: number;
  fullName: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  customerType: 'regular' | 'walk_in';
  outstandingBalance: string;
  isActive: boolean;
  createdAt: string;
}

export interface PurchaseItemDTO {
  id: number;
  productId: number;
  productName: string;
  productSku: string;
  unitId: number;
  unitName: string;
  unitAbbr: string;
  quantityOrdered: string;
  quantityReceived: string;
  quantityReturned: string;
  baseMultiplier: string;
  unitPurchasePrice: string;
  lineTotal: string;
  batchNumber: string | null;
  manufacturingDate: string | null;
  expirationDate: string | null;
}

export interface PurchaseDTO {
  id: number;
  purchaseNumber: string;
  supplierId: number;
  supplierName: string;
  supplierPhone?: string;
  userId: number;
  userName: string;
  status: 'draft' | 'ordered' | 'partially_received' | 'received' | 'cancelled';
  orderDate: string;
  expectedDate: string | null;
  receivedDate: string | null;
  subtotal: string;
  discountAmount: string;
  additionalCosts: string;
  totalCost: string;
  paidAmount: string;
  balanceDue: string;
  notes?: string | null;
  items?: PurchaseItemDTO[];
  payments?: Array<{
    id: number;
    amount: string;
    paymentMethod: string;
    reference: string | null;
    paymentDate: string;
    notes: string | null;
    userName: string;
  }>;
}

export interface SaleItemDTO {
  id: number;
  productId: number;
  productName: string;
  productSku: string;
  unitId: number;
  unitName: string;
  unitAbbr: string;
  batchId: number | null;
  batchNumber: string | null;
  quantity: string;
  baseQuantity: string;
  quantityReturned: string;
  unitPrice: string;
  unitCost: string;
  discountAmount: string;
  lineTotal: string;
  lineProfit: string;
}

export interface SaleDTO {
  id: number;
  invoiceNumber: string;
  customerId: number | null;
  customerName: string | null;
  customerPhone?: string | null;
  customerType?: string | null;
  userId: number;
  cashierName: string;
  status: 'completed' | 'partially_paid' | 'cancelled' | 'refunded';
  saleDate: string;
  subtotal: string;
  discountAmount: string;
  taxAmount: string;
  totalAmount: string;
  paidAmount: string;
  balanceDue: string;
  totalCost: string;
  grossProfit: string;
  paymentMethod: string;
  notes?: string | null;
  items?: SaleItemDTO[];
  payments?: Array<{
    id: number;
    amount: string;
    paymentMethod: string;
    reference: string | null;
    paymentDate: string;
    notes: string | null;
    userName: string;
  }>;
}

export const supplierService = {
  list: (params?: Record<string, string | number | undefined>) =>
    api.get<SupplierDTO[]>('/suppliers', params),
  getById: async (id: number) => {
    const res = await api.get<
      SupplierDTO & { purchases: PurchaseDTO[]; payments: Array<Record<string, unknown>> }
    >(`/suppliers/${id}`);
    return res.data;
  },
  create: async (payload: Record<string, unknown>) => {
    const res = await api.post<SupplierDTO>('/suppliers', payload);
    return res.data;
  },
  update: async (id: number, payload: Record<string, unknown>) => {
    const res = await api.patch<SupplierDTO>(`/suppliers/${id}`, payload);
    return res.data;
  },
};

export const customerService = {
  list: (params?: Record<string, string | number | undefined>) =>
    api.get<CustomerDTO[]>('/customers', params),
  getById: async (id: number) => {
    const res = await api.get<
      CustomerDTO & { sales: SaleDTO[]; payments: Array<Record<string, unknown>> }
    >(`/customers/${id}`);
    return res.data;
  },
  create: async (payload: Record<string, unknown>) => {
    const res = await api.post<CustomerDTO>('/customers', payload);
    return res.data;
  },
  update: async (id: number, payload: Record<string, unknown>) => {
    const res = await api.patch<CustomerDTO>(`/customers/${id}`, payload);
    return res.data;
  },
  recordPayment: async (id: number, payload: Record<string, unknown>) => {
    const res = await api.post<CustomerDTO>(`/customers/${id}/payments`, payload);
    return res.data;
  },
};

export const purchaseService = {
  list: (params?: Record<string, string | number | undefined>) =>
    api.get<PurchaseDTO[]>('/purchases', params),
  getById: async (id: number) => {
    const res = await api.get<PurchaseDTO>(`/purchases/${id}`);
    return res.data;
  },
  create: async (payload: Record<string, unknown>) => {
    const res = await api.post<PurchaseDTO>('/purchases', payload);
    return res.data;
  },
  updateStatus: async (id: number, status: 'ordered' | 'cancelled') => {
    const res = await api.patch<PurchaseDTO>(`/purchases/${id}/status`, { status });
    return res.data;
  },
  receive: async (id: number, payload: Record<string, unknown>) => {
    const res = await api.post<PurchaseDTO>(`/purchases/${id}/receive`, payload);
    return res.data;
  },
  recordPayment: async (id: number, payload: Record<string, unknown>) => {
    const res = await api.post<PurchaseDTO>(`/purchases/${id}/payments`, payload);
    return res.data;
  },
  processReturn: async (id: number, payload: Record<string, unknown>) => {
    const res = await api.post<PurchaseDTO>(`/purchases/${id}/return`, payload);
    return res.data;
  },
};

export const saleService = {
  list: (params?: Record<string, string | number | undefined>) =>
    api.get<SaleDTO[]>('/sales', params),
  getById: async (id: number) => {
    const res = await api.get<SaleDTO>(`/sales/${id}`);
    return res.data;
  },
  create: async (payload: Record<string, unknown>) => {
    const res = await api.post<SaleDTO>('/sales', payload);
    return res.data;
  },
  recordPayment: async (id: number, payload: Record<string, unknown>) => {
    const res = await api.post<SaleDTO>(`/sales/${id}/payments`, payload);
    return res.data;
  },
  processReturn: async (id: number, payload: Record<string, unknown>) => {
    const res = await api.post<SaleDTO>(`/sales/${id}/return`, payload);
    return res.data;
  },
  cancel: async (id: number, payload: { reason: string }) => {
    const res = await api.post<SaleDTO>(`/sales/${id}/cancel`, payload);
    return res.data;
  },
};
