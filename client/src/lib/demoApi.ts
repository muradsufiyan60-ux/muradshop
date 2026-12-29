import { ApiError, type ApiResponse } from './api';
import type { AuthUser, BusinessSettingsDTO } from '@/types/auth';

const STORAGE_KEY = 'muradshop-demo-state-v1';

const ALL_PERMISSIONS = [
  'dashboard:view',
  'products:view',
  'products:manage',
  'products:import_export',
  'categories:view',
  'categories:manage',
  'inventory:view',
  'inventory:adjust',
  'inventory:override_negative',
  'batches:view',
  'batches:manage',
  'suppliers:view',
  'suppliers:manage',
  'purchases:view',
  'purchases:manage',
  'purchases:receive',
  'purchases:return',
  'purchases:pay',
  'sales:view',
  'sales:create',
  'sales:discount',
  'sales:refund',
  'sales:cancel',
  'customers:view',
  'customers:manage',
  'customers:payments',
  'expenses:view',
  'expenses:manage',
  'reports:view',
  'reports:financial',
  'reports:export',
  'notifications:view',
  'notifications:manage',
  'users:view',
  'users:manage',
  'roles:manage',
  'activity_logs:view',
  'settings:view',
  'settings:manage',
];

const PERM_ID_BY_CODE = new Map(ALL_PERMISSIONS.map((code, idx) => [code, idx + 1]));

function permIds(codes: string[]): number[] {
  return codes.map((c) => PERM_ID_BY_CODE.get(c)).filter((id): id is number => Boolean(id));
}

const DEFAULT_DEMO_ROLES = [
  {
    id: 1,
    name: 'Administrator',
    description: 'Full access to the entire system, users, permissions, financial reports, and settings.',
    isSystem: true,
    permissionIds: ALL_PERMISSIONS.map((_, i) => i + 1),
  },
  {
    id: 2,
    name: 'Manager',
    description: 'Manage inventory, products, categories, suppliers, purchases, sales, expenses, and operational reports.',
    isSystem: true,
    permissionIds: permIds([
      'dashboard:view',
      'products:view',
      'products:manage',
      'products:import_export',
      'categories:view',
      'categories:manage',
      'inventory:view',
      'inventory:adjust',
      'batches:view',
      'batches:manage',
      'suppliers:view',
      'suppliers:manage',
      'purchases:view',
      'purchases:manage',
      'purchases:receive',
      'purchases:return',
      'purchases:pay',
      'sales:view',
      'sales:create',
      'sales:discount',
      'sales:refund',
      'sales:cancel',
      'customers:view',
      'customers:manage',
      'customers:payments',
      'expenses:view',
      'expenses:manage',
      'reports:view',
      'reports:export',
      'notifications:view',
      'notifications:manage',
      'settings:view',
    ]),
  },
  {
    id: 3,
    name: 'Cashier',
    description: 'Process sales, view available products and sales history, and collect customer payments.',
    isSystem: true,
    permissionIds: permIds([
      'dashboard:view',
      'products:view',
      'categories:view',
      'sales:view',
      'sales:create',
      'customers:view',
      'customers:manage',
      'customers:payments',
      'notifications:view',
    ]),
  },
  {
    id: 4,
    name: 'Storekeeper',
    description: 'Manage incoming stock, monitor inventory, record stock adjustments, and track expiration batches.',
    isSystem: true,
    permissionIds: permIds([
      'dashboard:view',
      'products:view',
      'categories:view',
      'inventory:view',
      'inventory:adjust',
      'batches:view',
      'batches:manage',
      'suppliers:view',
      'purchases:view',
      'purchases:receive',
      'notifications:view',
    ]),
  },
];

function offsetDateStr(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function offsetIso(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

interface DemoState {
  loggedIn: boolean;
  user: AuthUser;
  settings: BusinessSettingsDTO;
  categories: Array<{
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
    createdAt: string;
    updatedAt: string;
  }>;
  units: Array<{
    id: number;
    name: string;
    abbreviation: string;
    unitType: 'weight' | 'volume' | 'count' | 'packaging';
    isBaseUnit: boolean;
  }>;
  conversions: Array<{
    id: number;
    productId: number | null;
    fromUnitId: number;
    toUnitId: number;
    conversionFactor: string;
  }>;
  suppliers: Array<{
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
  }>;
  customers: Array<{
    id: number;
    fullName: string;
    phone: string | null;
    email: string | null;
    address: string | null;
    customerType: 'regular' | 'walk_in';
    outstandingBalance: string;
    isActive: boolean;
    createdAt: string;
  }>;
  products: Array<{
    id: number;
    name: string;
    sku: string;
    barcode: string | null;
    imageUrl: string | null;
    description: string | null;
    categoryId: number;
    supplierId: number | null;
    baseUnitId: number;
    purchasePrice: string;
    sellingPrice: string;
    currentStock: string;
    minStockLevel: string;
    trackExpiration: boolean;
    status: 'active' | 'inactive' | 'archived';
    createdAt: string;
    updatedAt: string;
  }>;
  batches: Array<{
    id: number;
    batchNumber: string;
    productId: number;
    supplierId: number | null;
    quantityReceived: string;
    quantityRemaining: string;
    unitCost: string;
    purchaseDate: string;
    manufacturingDate: string | null;
    expirationDate: string | null;
    status: 'active' | 'depleted' | 'expired' | 'quarantined';
    createdAt: string;
  }>;
  movements: Array<{
    id: number;
    productId: number;
    batchId: number | null;
    movementType: string;
    quantity: string;
    previousStock: string;
    newStock: string;
    referenceType: string | null;
    referenceId: number | null;
    referenceCode: string | null;
    userId: number;
    reason: string | null;
    createdAt: string;
  }>;
  purchases: Array<{
    id: number;
    purchaseNumber: string;
    supplierId: number;
    userId: number;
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
    notes: string | null;
    items: Array<{
      id: number;
      productId: number;
      unitId: number;
      quantityOrdered: string;
      quantityReceived: string;
      quantityReturned: string;
      baseMultiplier: string;
      unitPurchasePrice: string;
      lineTotal: string;
      batchNumber: string | null;
      manufacturingDate: string | null;
      expirationDate: string | null;
    }>;
  }>;
  sales: Array<{
    id: number;
    invoiceNumber: string;
    customerId: number | null;
    userId: number;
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
    notes: string | null;
    items: Array<{
      id: number;
      productId: number;
      unitId: number;
      batchId: number | null;
      quantity: string;
      baseQuantity: string;
      quantityReturned: string;
      unitPrice: string;
      unitCost: string;
      discountAmount: string;
      lineTotal: string;
      lineProfit: string;
    }>;
  }>;
  expenseCategories: Array<{
    id: number;
    name: string;
    description: string | null;
    isSystem: boolean;
  }>;
  expenses: Array<{
    id: number;
    expenseCategoryId: number;
    description: string;
    amount: string;
    paymentMethod: string;
    expenseDate: string;
    recordedById: number;
    notes: string | null;
    attachmentUrl: string | null;
    attachmentName: string | null;
    createdAt: string;
  }>;
  notifications: Array<{
    id: number;
    type: string;
    severity: 'info' | 'warning' | 'critical';
    title: string;
    message: string;
    entityType: string | null;
    entityId: number | null;
    isRead: boolean;
    createdAt: string;
  }>;
  activityLogs: Array<{
    id: number;
    userId: number | null;
    userName: string | null;
    userEmail: string | null;
    action: string;
    module: string;
    entityType: string | null;
    entityId: number | null;
    entityLabel: string | null;
    details: Record<string, unknown> | null;
    ipAddress: string | null;
    createdAt: string;
  }>;
  users: Array<{
    id: number;
    fullName: string;
    email: string;
    phone: string | null;
    roleId: number;
    roleName: string;
    isActive: boolean;
    canOverrideNegativeStock: boolean;
    password?: string;
    lastLoginAt: string | null;
    createdAt: string;
  }>;
  roles: Array<{
    id: number;
    name: string;
    description: string | null;
    isSystem: boolean;
    permissionIds: number[];
  }>;
}

function createInitialState(): DemoState {
  const now = new Date().toISOString();
  const categories = [
    { id: 1, name: 'Vegetables', slug: 'vegetables', description: 'Fresh farm produce', icon: 'Carrot', imageUrl: null, parentId: null, parentName: null, status: 'active' as const, sortOrder: 1, createdAt: now, updatedAt: now },
    { id: 2, name: 'Tomatoes', slug: 'vegetables-tomatoes', description: 'Fresh tomatoes', icon: 'Carrot', imageUrl: null, parentId: 1, parentName: 'Vegetables', status: 'active' as const, sortOrder: 1, createdAt: now, updatedAt: now },
    { id: 3, name: 'Onions', slug: 'vegetables-onions', description: 'Red and white onions', icon: 'Carrot', imageUrl: null, parentId: 1, parentName: 'Vegetables', status: 'active' as const, sortOrder: 2, createdAt: now, updatedAt: now },
    { id: 4, name: 'Grains and Rice', slug: 'grains-and-rice', description: 'Staple grains and flour', icon: 'Wheat', imageUrl: null, parentId: null, parentName: null, status: 'active' as const, sortOrder: 2, createdAt: now, updatedAt: now },
    { id: 5, name: 'Rice', slug: 'grains-rice', description: 'Basmati and white rice', icon: 'Wheat', imageUrl: null, parentId: 4, parentName: 'Grains and Rice', status: 'active' as const, sortOrder: 1, createdAt: now, updatedAt: now },
    { id: 6, name: 'Flour', slug: 'grains-flour', description: 'Teff and wheat flour', icon: 'Wheat', imageUrl: null, parentId: 4, parentName: 'Grains and Rice', status: 'active' as const, sortOrder: 2, createdAt: now, updatedAt: now },
    { id: 7, name: 'Pasta Products', slug: 'pasta-products', description: 'Macaroni and spaghetti', icon: 'Utensils', imageUrl: null, parentId: null, parentName: null, status: 'active' as const, sortOrder: 3, createdAt: now, updatedAt: now },
    { id: 8, name: 'Soft Drinks and Beverages', slug: 'soft-drinks-and-beverages', description: 'Drinks and water', icon: 'CupSoda', imageUrl: null, parentId: null, parentName: null, status: 'active' as const, sortOrder: 4, createdAt: now, updatedAt: now },
    { id: 9, name: 'Biscuits and Snacks', slug: 'biscuits-and-snacks', description: 'Biscuits and snacks', icon: 'Cookie', imageUrl: null, parentId: null, parentName: null, status: 'active' as const, sortOrder: 5, createdAt: now, updatedAt: now },
    { id: 10, name: 'Cooking Essentials', slug: 'cooking-essentials', description: 'Cooking oils, sugar, and spices', icon: 'CookingPot', imageUrl: null, parentId: null, parentName: null, status: 'active' as const, sortOrder: 6, createdAt: now, updatedAt: now },
  ];

  const units = [
    { id: 1, name: 'Kilogram', abbreviation: 'kg', unitType: 'weight' as const, isBaseUnit: true },
    { id: 2, name: 'Gram', abbreviation: 'g', unitType: 'weight' as const, isBaseUnit: true },
    { id: 3, name: 'Liter', abbreviation: 'L', unitType: 'volume' as const, isBaseUnit: true },
    { id: 4, name: 'Milliliter', abbreviation: 'ml', unitType: 'volume' as const, isBaseUnit: true },
    { id: 5, name: 'Piece', abbreviation: 'pcs', unitType: 'count' as const, isBaseUnit: true },
    { id: 6, name: 'Packet', abbreviation: 'pkt', unitType: 'packaging' as const, isBaseUnit: false },
    { id: 7, name: 'Carton', abbreviation: 'ctn', unitType: 'packaging' as const, isBaseUnit: false },
    { id: 8, name: 'Bag', abbreviation: 'bag', unitType: 'packaging' as const, isBaseUnit: false },
    { id: 9, name: 'Bottle', abbreviation: 'btl', unitType: 'packaging' as const, isBaseUnit: true },
  ];

  const conversions = [
    { id: 1, productId: null, fromUnitId: 1, toUnitId: 2, conversionFactor: '1000.000000' },
    { id: 2, productId: null, fromUnitId: 3, toUnitId: 4, conversionFactor: '1000.000000' },
    { id: 3, productId: 5, fromUnitId: 7, toUnitId: 9, conversionFactor: '24.000000' },
    { id: 4, productId: 3, fromUnitId: 8, toUnitId: 1, conversionFactor: '50.000000' },
  ];

  const suppliers = [
    { id: 1, name: 'Addis Fresh Produce PLC', contactPerson: 'Mekonnen Tadesse', phone: '+251911204455', email: 'orders@addisfresh.et', address: 'Atkilt Tera, Addis Ababa', businessDescription: 'Fresh vegetables', outstandingBalance: '14500.00', status: 'active' as const, createdAt: offsetIso(-30) },
    { id: 2, name: 'Sheba Grain & Flour Mills', contactPerson: 'Hanna Kebede', phone: '+251912789012', email: 'sales@shebamills.et', address: 'Akaki Kaliti', businessDescription: 'Rice, flour, sugar', outstandingBalance: '0.00', status: 'active' as const, createdAt: offsetIso(-30) },
    { id: 3, name: 'Ethio Beverage & Snack Dist.', contactPerson: 'Dawit Girma', phone: '+251913456789', email: 'supply@ethiobev.et', address: 'Bole Bulbula', businessDescription: 'Soft drinks & oils', outstandingBalance: '8200.00', status: 'active' as const, createdAt: offsetIso(-30) },
  ];

  const customers = [
    { id: 1, fullName: 'Walk-in Customer', phone: null, email: null, address: null, customerType: 'walk_in' as const, outstandingBalance: '0.00', isActive: true, createdAt: offsetIso(-30) },
    { id: 2, fullName: 'Selam Mini Supermarket', phone: '+251911554433', email: 'selam.market@gmail.com', address: 'Bole Medhanialem', customerType: 'regular' as const, outstandingBalance: '6400.00', isActive: true, createdAt: offsetIso(-25) },
    { id: 3, fullName: 'Bole Cafe & Bistro', phone: '+251922667788', email: 'kitchen@bolecafe.et', address: 'Cameroon St, Bole', customerType: 'regular' as const, outstandingBalance: '2850.00', isActive: true, createdAt: offsetIso(-20) },
    { id: 4, fullName: 'Habesha Family Mart', phone: '+251933112233', email: null, address: 'CMC Michael', customerType: 'regular' as const, outstandingBalance: '0.00', isActive: true, createdAt: offsetIso(-15) },
  ];

  const products = [
    { id: 1, name: 'Fresh Red Tomatoes', sku: 'MS-VEG-001', barcode: null, imageUrl: null, description: 'Farm fresh tomatoes', categoryId: 2, supplierId: 1, baseUnitId: 1, purchasePrice: '42.00', sellingPrice: '65.00', currentStock: '38.000', minStockLevel: '15.000', trackExpiration: true, status: 'active' as const, createdAt: offsetIso(-20), updatedAt: now },
    { id: 2, name: 'Red Onions (Adama)', sku: 'MS-VEG-002', barcode: null, imageUrl: null, description: 'Adama red onions', categoryId: 3, supplierId: 1, baseUnitId: 1, purchasePrice: '58.00', sellingPrice: '82.00', currentStock: '110.000', minStockLevel: '25.000', trackExpiration: true, status: 'active' as const, createdAt: offsetIso(-20), updatedAt: now },
    { id: 3, name: 'Basmati Rice (Loose)', sku: 'MS-GRN-001', barcode: null, imageUrl: null, description: 'Premium long grain rice', categoryId: 5, supplierId: 2, baseUnitId: 1, purchasePrice: '125.00', sellingPrice: '165.00', currentStock: '240.000', minStockLevel: '40.000', trackExpiration: true, status: 'active' as const, createdAt: offsetIso(-20), updatedAt: now },
    { id: 4, name: 'White Teff Flour', sku: 'MS-GRN-002', barcode: null, imageUrl: null, description: 'Finely milled white teff', categoryId: 6, supplierId: 2, baseUnitId: 1, purchasePrice: '110.00', sellingPrice: '145.00', currentStock: '180.000', minStockLevel: '35.000', trackExpiration: true, status: 'active' as const, createdAt: offsetIso(-20), updatedAt: now },
    { id: 5, name: 'Coca-Cola 330ml', sku: 'MS-BEV-001', barcode: null, imageUrl: null, description: 'Chilled glass bottle', categoryId: 8, supplierId: 3, baseUnitId: 9, purchasePrice: '28.00', sellingPrice: '42.00', currentStock: '288.000', minStockLevel: '48.000', trackExpiration: true, status: 'active' as const, createdAt: offsetIso(-20), updatedAt: now },
    { id: 6, name: 'Long Spaghetti 500g', sku: 'MS-PST-001', barcode: null, imageUrl: null, description: 'Durum wheat spaghetti', categoryId: 7, supplierId: 2, baseUnitId: 6, purchasePrice: '54.00', sellingPrice: '75.00', currentStock: '140.000', minStockLevel: '25.000', trackExpiration: true, status: 'active' as const, createdAt: offsetIso(-20), updatedAt: now },
    { id: 7, name: 'Elbow Macaroni 500g', sku: 'MS-PST-002', barcode: null, imageUrl: null, description: 'Quick cook macaroni', categoryId: 7, supplierId: 2, baseUnitId: 6, purchasePrice: '52.00', sellingPrice: '72.00', currentStock: '18.000', minStockLevel: '24.000', trackExpiration: true, status: 'active' as const, createdAt: offsetIso(-20), updatedAt: now },
    { id: 8, name: 'Tropical Mango Juice 1L', sku: 'MS-BEV-004', barcode: null, imageUrl: null, description: 'Natural mango nectar', categoryId: 8, supplierId: 3, baseUnitId: 9, purchasePrice: '95.00', sellingPrice: '135.00', currentStock: '46.000', minStockLevel: '15.000', trackExpiration: true, status: 'active' as const, createdAt: offsetIso(-20), updatedAt: now },
    { id: 9, name: 'Tea Digestive Biscuits', sku: 'MS-SNK-001', barcode: null, imageUrl: null, description: 'Whole wheat biscuits', categoryId: 9, supplierId: 3, baseUnitId: 6, purchasePrice: '35.00', sellingPrice: '52.00', currentStock: '96.000', minStockLevel: '20.000', trackExpiration: true, status: 'active' as const, createdAt: offsetIso(-20), updatedAt: now },
    { id: 10, name: 'Choco Chip Cookies', sku: 'MS-SNK-002', barcode: null, imageUrl: null, description: 'Crunchy chocolate cookies', categoryId: 9, supplierId: 3, baseUnitId: 6, purchasePrice: '48.00', sellingPrice: '70.00', currentStock: '0.000', minStockLevel: '15.000', trackExpiration: true, status: 'active' as const, createdAt: offsetIso(-20), updatedAt: now },
    { id: 11, name: 'Sunflower Cooking Oil', sku: 'MS-OIL-001', barcode: null, imageUrl: null, description: 'Pure sunflower oil', categoryId: 10, supplierId: 3, baseUnitId: 3, purchasePrice: '235.00', sellingPrice: '295.00', currentStock: '135.000', minStockLevel: '30.000', trackExpiration: true, status: 'active' as const, createdAt: offsetIso(-20), updatedAt: now },
    { id: 12, name: 'Refined White Sugar', sku: 'MS-OIL-002', barcode: null, imageUrl: null, description: 'Fine white sugar', categoryId: 10, supplierId: 2, baseUnitId: 1, purchasePrice: '98.00', sellingPrice: '130.00', currentStock: '165.000', minStockLevel: '30.000', trackExpiration: true, status: 'active' as const, createdAt: offsetIso(-20), updatedAt: now },
  ];

  const batches = [
    { id: 1, batchNumber: 'BATCH-MS-VEG-001', productId: 1, supplierId: 1, quantityReceived: '34.000', quantityRemaining: '34.000', unitCost: '42.00', purchaseDate: offsetDateStr(-10), manufacturingDate: null, expirationDate: offsetDateStr(5), status: 'active' as const, createdAt: offsetIso(-10) },
    { id: 2, batchNumber: 'BATCH-EXP-TOMATO', productId: 1, supplierId: 1, quantityReceived: '4.000', quantityRemaining: '4.000', unitCost: '42.00', purchaseDate: offsetDateStr(-14), manufacturingDate: null, expirationDate: offsetDateStr(-2), status: 'active' as const, createdAt: offsetIso(-14) },
    { id: 3, batchNumber: 'BATCH-MS-VEG-002', productId: 2, supplierId: 1, quantityReceived: '110.000', quantityRemaining: '110.000', unitCost: '58.00', purchaseDate: offsetDateStr(-10), manufacturingDate: null, expirationDate: offsetDateStr(18), status: 'active' as const, createdAt: offsetIso(-10) },
    { id: 4, batchNumber: 'BATCH-MS-GRN-001', productId: 3, supplierId: 2, quantityReceived: '240.000', quantityRemaining: '240.000', unitCost: '125.00', purchaseDate: offsetDateStr(-15), manufacturingDate: null, expirationDate: offsetDateStr(240), status: 'active' as const, createdAt: offsetIso(-15) },
    { id: 5, batchNumber: 'BATCH-MS-BEV-004', productId: 8, supplierId: 3, quantityReceived: '46.000', quantityRemaining: '46.000', unitCost: '95.00', purchaseDate: offsetDateStr(-12), manufacturingDate: null, expirationDate: offsetDateStr(4), status: 'active' as const, createdAt: offsetIso(-12) },
    { id: 6, batchNumber: 'BATCH-MS-OIL-001', productId: 11, supplierId: 3, quantityReceived: '135.000', quantityRemaining: '135.000', unitCost: '235.00', purchaseDate: offsetDateStr(-15), manufacturingDate: null, expirationDate: offsetDateStr(270), status: 'active' as const, createdAt: offsetIso(-15) },
  ];

  const salesSchedule = [
    { daysAgo: 150, custId: 2, method: 'Bank Transfer', prodId: 3, qty: 90 },
    { daysAgo: 120, custId: 1, method: 'Cash', prodId: 4, qty: 80 },
    { daysAgo: 90, custId: 3, method: 'Mobile Money', prodId: 11, qty: 55 },
    { daysAgo: 60, custId: 4, method: 'Cash', prodId: 5, qty: 150 },
    { daysAgo: 32, custId: 2, method: 'Bank Transfer', prodId: 12, qty: 85 },
    { daysAgo: 13, custId: 1, method: 'Cash', prodId: 1, qty: 18 },
    { daysAgo: 12, custId: 2, method: 'Mobile Money', prodId: 3, qty: 30 },
    { daysAgo: 11, custId: 1, method: 'Cash', prodId: 2, qty: 24 },
    { daysAgo: 10, custId: 3, method: 'Bank Transfer', prodId: 4, qty: 35 },
    { daysAgo: 9, custId: 1, method: 'Cash', prodId: 5, qty: 60 },
    { daysAgo: 8, custId: 4, method: 'Mobile Money', prodId: 3, qty: 42 },
    { daysAgo: 7, custId: 2, method: 'Bank Transfer', prodId: 11, qty: 24, unpaid: 6400 },
    { daysAgo: 6, custId: 1, method: 'Cash', prodId: 6, qty: 48 },
    { daysAgo: 5, custId: 4, method: 'Mobile Money', prodId: 12, qty: 22 },
    { daysAgo: 4, custId: 3, method: 'Bank Transfer', prodId: 11, qty: 16, unpaid: 2850 },
    { daysAgo: 3, custId: 1, method: 'Cash', prodId: 3, qty: 28 },
    { daysAgo: 2, custId: 4, method: 'Mobile Money', prodId: 4, qty: 26 },
    { daysAgo: 1, custId: 1, method: 'Cash', prodId: 11, qty: 20 },
    { daysAgo: 0, custId: 1, method: 'Cash', prodId: 3, qty: 18 },
    { daysAgo: 0, custId: 4, method: 'Mobile Money', prodId: 11, qty: 12 },
  ];

  const prodById = new Map(products.map((p) => [p.id, p]));
  const sales = salesSchedule.map((s, idx) => {
    const p = prodById.get(s.prodId)!;
    const price = Number(p.sellingPrice);
    const cost = Number(p.purchasePrice);
    const subtotal = price * s.qty;
    const totalCost = cost * s.qty;
    const profit = subtotal - totalCost;
    const due = Math.min(subtotal, s.unpaid ?? 0);
    const paid = subtotal - due;
    return {
      id: idx + 1,
      invoiceNumber: `INV-DEMO-${String(idx + 1).padStart(4, '0')}`,
      customerId: s.custId,
      userId: 1,
      status: (due > 0 ? 'partially_paid' : 'completed') as 'completed' | 'partially_paid',
      saleDate: offsetIso(-s.daysAgo),
      subtotal: subtotal.toFixed(2),
      discountAmount: '0.00',
      taxAmount: '0.00',
      totalAmount: subtotal.toFixed(2),
      paidAmount: paid.toFixed(2),
      balanceDue: due.toFixed(2),
      totalCost: totalCost.toFixed(2),
      grossProfit: profit.toFixed(2),
      paymentMethod: s.method,
      notes: 'Demo grocery sale',
      items: [
        {
          id: idx + 1,
          productId: p.id,
          unitId: p.baseUnitId,
          batchId: null,
          quantity: s.qty.toFixed(3),
          baseQuantity: s.qty.toFixed(3),
          quantityReturned: '0.000',
          unitPrice: price.toFixed(2),
          unitCost: cost.toFixed(2),
          discountAmount: '0.00',
          lineTotal: subtotal.toFixed(2),
          lineProfit: profit.toFixed(2),
        },
      ],
    };
  });

  const purchases = [
    {
      id: 1,
      purchaseNumber: 'PO-DEMO-0001',
      supplierId: 2,
      userId: 1,
      status: 'received' as const,
      orderDate: offsetIso(-120),
      expectedDate: null,
      receivedDate: offsetIso(-120),
      subtotal: '48500.00',
      discountAmount: '0.00',
      additionalCosts: '0.00',
      totalCost: '48500.00',
      paidAmount: '48500.00',
      balanceDue: '0.00',
      notes: 'Monthly staple grains restock',
      items: [{ id: 1, productId: 3, unitId: 1, quantityOrdered: '300.000', quantityReceived: '300.000', quantityReturned: '0.000', baseMultiplier: '1.000000', unitPurchasePrice: '125.00', lineTotal: '37500.00', batchNumber: 'BATCH-MS-GRN-001', manufacturingDate: null, expirationDate: offsetDateStr(240) }],
    },
    {
      id: 2,
      purchaseNumber: 'PO-DEMO-0002',
      supplierId: 3,
      userId: 1,
      status: 'received' as const,
      orderDate: offsetIso(-30),
      expectedDate: null,
      receivedDate: offsetIso(-29),
      subtotal: '41200.00',
      discountAmount: '0.00',
      additionalCosts: '0.00',
      totalCost: '41200.00',
      paidAmount: '33000.00',
      balanceDue: '8200.00',
      notes: 'Beverage & cooking oil delivery',
      items: [{ id: 2, productId: 11, unitId: 3, quantityOrdered: '150.000', quantityReceived: '150.000', quantityReturned: '0.000', baseMultiplier: '1.000000', unitPurchasePrice: '235.00', lineTotal: '35250.00', batchNumber: 'BATCH-MS-OIL-001', manufacturingDate: null, expirationDate: offsetDateStr(270) }],
    },
    {
      id: 3,
      purchaseNumber: 'PO-DEMO-0003',
      supplierId: 1,
      userId: 1,
      status: 'partially_received' as const,
      orderDate: offsetIso(-5),
      expectedDate: offsetDateStr(2),
      receivedDate: offsetIso(-4),
      subtotal: '28500.00',
      discountAmount: '0.00',
      additionalCosts: '0.00',
      totalCost: '28500.00',
      paidAmount: '14000.00',
      balanceDue: '14500.00',
      notes: 'Fresh produce split delivery',
      items: [{ id: 3, productId: 2, unitId: 1, quantityOrdered: '200.000', quantityReceived: '110.000', quantityReturned: '0.000', baseMultiplier: '1.000000', unitPurchasePrice: '58.00', lineTotal: '11600.00', batchNumber: 'BATCH-MS-VEG-002', manufacturingDate: null, expirationDate: offsetDateStr(18) }],
    },
  ];

  const expenseCategories = [
    { id: 1, name: 'Rent', description: 'Store and warehouse rent', isSystem: true },
    { id: 2, name: 'Electricity', description: 'Utility & cold storage power', isSystem: true },
    { id: 3, name: 'Transportation', description: 'Delivery & logistics', isSystem: true },
    { id: 4, name: 'Employee salaries', description: 'Staff payroll', isSystem: true },
    { id: 5, name: 'Maintenance', description: 'Facility & equipment upkeep', isSystem: true },
    { id: 6, name: 'Other expenses', description: 'Miscellaneous expenses', isSystem: true },
  ];

  const expenses = [
    { id: 1, expenseCategoryId: 1, description: 'Monthly shop rent', amount: '18500.00', paymentMethod: 'Bank Transfer', expenseDate: offsetDateStr(-55), recordedById: 1, notes: null, attachmentUrl: null, attachmentName: null, createdAt: offsetIso(-55) },
    { id: 2, expenseCategoryId: 4, description: 'Staff payroll', amount: '22000.00', paymentMethod: 'Bank Transfer', expenseDate: offsetDateStr(-45), recordedById: 1, notes: null, attachmentUrl: null, attachmentName: null, createdAt: offsetIso(-45) },
    { id: 3, expenseCategoryId: 2, description: 'Refrigeration & lighting bill', amount: '3450.00', paymentMethod: 'Mobile Money', expenseDate: offsetDateStr(-11), recordedById: 1, notes: null, attachmentUrl: null, attachmentName: null, createdAt: offsetIso(-11) },
    { id: 4, expenseCategoryId: 3, description: 'Produce delivery logistics', amount: '1800.00', paymentMethod: 'Cash', expenseDate: offsetDateStr(-6), recordedById: 1, notes: null, attachmentUrl: null, attachmentName: null, createdAt: offsetIso(-6) },
    { id: 5, expenseCategoryId: 6, description: 'Receipt rolls & packaging bags', amount: '950.00', paymentMethod: 'Cash', expenseDate: offsetDateStr(-2), recordedById: 1, notes: null, attachmentUrl: null, attachmentName: null, createdAt: offsetIso(-2) },
    { id: 6, expenseCategoryId: 3, description: 'Morning vegetable transport', amount: '650.00', paymentMethod: 'Cash', expenseDate: offsetDateStr(0), recordedById: 1, notes: null, attachmentUrl: null, attachmentName: null, createdAt: now },
  ];

  const movements = [
    { id: 1, productId: 3, batchId: 4, movementType: 'purchase_receipt', quantity: '240.000', previousStock: '0.000', newStock: '240.000', referenceType: 'purchase', referenceId: 1, referenceCode: 'PO-DEMO-0001', userId: 1, reason: 'Goods received from PO-DEMO-0001', createdAt: offsetIso(-15) },
    { id: 2, productId: 11, batchId: 6, movementType: 'purchase_receipt', quantity: '135.000', previousStock: '0.000', newStock: '135.000', referenceType: 'purchase', referenceId: 2, referenceCode: 'PO-DEMO-0002', userId: 1, reason: 'Goods received from PO-DEMO-0002', createdAt: offsetIso(-15) },
    { id: 3, productId: 3, batchId: 4, movementType: 'sale', quantity: '18.000', previousStock: '258.000', newStock: '240.000', referenceType: 'sale', referenceId: 19, referenceCode: 'INV-DEMO-0019', userId: 1, reason: 'Sold via INV-DEMO-0019', createdAt: now },
  ];

  const notifications = [
    { id: 1, type: 'out_of_stock', severity: 'critical' as const, title: 'Out of stock: Choco Chip Cookies', message: 'Choco Chip Cookies has 0 pkt remaining.', entityType: 'product', entityId: 10, isRead: false, createdAt: now },
    { id: 2, type: 'low_stock', severity: 'warning' as const, title: 'Low stock: Elbow Macaroni 500g', message: 'Elbow Macaroni 500g is at 18 pkt (threshold: 24).', entityType: 'product', entityId: 7, isRead: false, createdAt: now },
    { id: 3, type: 'expired', severity: 'critical' as const, title: 'Expired batch: Fresh Red Tomatoes', message: 'Batch BATCH-EXP-TOMATO (4.000 remaining) expired.', entityType: 'stock_batch', entityId: 2, isRead: false, createdAt: now },
    { id: 4, type: 'expiring_soon', severity: 'warning' as const, title: 'Expiring soon: Tropical Mango Juice 1L', message: 'Batch BATCH-MS-BEV-004 expires in 4 days.', entityType: 'stock_batch', entityId: 5, isRead: false, createdAt: now },
  ];

  return {
    loggedIn: false,
    user: {
      id: 1,
      fullName: 'Murad Sufiyan',
      email: 'admin@muradshop.demo',
      phone: '+251 911 000 000',
      roleId: 1,
      roleName: 'Administrator',
      canOverrideNegativeStock: true,
      permissions: ALL_PERMISSIONS,
      lastLoginAt: now,
    },
    settings: {
      id: 1,
      businessName: 'Murad Shop',
      businessLogoUrl: null,
      businessAddress: 'Bole Road, Addis Ababa',
      businessPhone: '+251 911 000 000',
      currency: 'ETB',
      dateFormat: 'YYYY-MM-DD',
      timezone: 'Africa/Addis_Ababa',
      taxEnabled: false,
      taxRate: '15.00',
      taxLabel: 'VAT',
      receiptHeader: 'Murad Shop Grocery & Essentials',
      receiptFooter: 'Thank you for shopping with Murad Shop!',
      showTaxOnReceipt: true,
      defaultLowStockThreshold: 10,
      allowNegativeStock: false,
      paymentMethods: ['Cash', 'Bank Transfer', 'Mobile Money'],
    },
    categories,
    units,
    conversions,
    suppliers,
    customers,
    products,
    batches,
    movements,
    purchases,
    sales,
    expenseCategories,
    expenses,
    notifications,
    activityLogs: [
      { id: 1, userId: 1, userName: 'Murad Sufiyan', userEmail: 'admin@muradshop.demo', action: 'USER_LOGIN', module: 'auth', entityType: 'user', entityId: 1, entityLabel: 'admin@muradshop.demo', details: null, ipAddress: '127.0.0.1', createdAt: now },
    ],
    users: [
      { id: 1, fullName: 'Murad Sufiyan', email: 'admin@muradshop.demo', phone: '+251 911 000 000', roleId: 1, roleName: 'Administrator', isActive: true, canOverrideNegativeStock: true, password: 'DemoAdmin123!', lastLoginAt: now, createdAt: offsetIso(-30) },
      { id: 2, fullName: 'Sara Cashier', email: 'cashier@muradshop.demo', phone: '+251 922 111 222', roleId: 3, roleName: 'Cashier', isActive: true, canOverrideNegativeStock: false, password: 'DemoAdmin123!', lastLoginAt: offsetIso(-1), createdAt: offsetIso(-20) },
    ],
    roles: DEFAULT_DEMO_ROLES.map((r) => ({ ...r, permissionIds: [...r.permissionIds] })),
  };
}

function getDemoPermissionsForRole(state: DemoState, roleId: number): string[] {
  const role = state.roles.find((r) => r.id === roleId);
  if (!role) return [];
  return role.permissionIds
    .map((pid) => ALL_PERMISSIONS[pid - 1])
    .filter((code): code is string => Boolean(code));
}

function normalizeDemoState(state: DemoState): DemoState {
  if (!state.roles.some((r) => r.id === 4)) {
    const storekeeper = DEFAULT_DEMO_ROLES.find((r) => r.id === 4);
    if (storekeeper) state.roles.push({ ...storekeeper, permissionIds: [...storekeeper.permissionIds] });
  }
  state.users = state.users.map((u) => ({
    ...u,
    password: u.password || 'DemoAdmin123!',
  }));
  return state;
}

function loadState(): DemoState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalizeDemoState(JSON.parse(raw) as DemoState);
  } catch {
    // ignore corrupt storage
  }
  const initial = createInitialState();
  saveState(initial);
  return initial;
}

function saveState(state: DemoState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

function paginate<T>(items: T[], page = 1, limit = 15) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const offset = (safePage - 1) * limit;
  return {
    data: items.slice(offset, offset + limit),
    meta: { page: safePage, limit, total, totalPages },
  };
}

export async function handleDemoRequest<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  params?: Record<string, string | number | boolean | undefined | null>
): Promise<ApiResponse<T>> {
  const state = loadState();
  const [cleanPath, inlineQuery] = path.split('?');
  const urlParams = new URLSearchParams(inlineQuery || '');
  if (params) {
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') urlParams.set(k, String(v));
    });
  }
  const q = Object.fromEntries(urlParams.entries());
  const ok = <D>(data: D, meta?: ApiResponse<D>['meta']): ApiResponse<D> => ({
    success: true,
    data,
    ...(meta ? { meta } : {}),
  });

  // Auth
  if (cleanPath === '/auth/me') {
    if (!state.loggedIn) throw new ApiError('Authentication required', 401, 'UNAUTHORIZED');
    const currentRecord = state.users.find((u) => u.id === state.user.id);
    if (currentRecord) {
      if (!currentRecord.isActive) {
        state.loggedIn = false;
        saveState(state);
        throw new ApiError('Account is inactive', 401, 'UNAUTHORIZED');
      }
      state.user = {
        ...state.user,
        fullName: currentRecord.fullName,
        email: currentRecord.email,
        phone: currentRecord.phone,
        roleId: currentRecord.roleId,
        roleName: state.roles.find((r) => r.id === currentRecord.roleId)?.name || currentRecord.roleName,
        canOverrideNegativeStock: currentRecord.canOverrideNegativeStock,
        permissions: getDemoPermissionsForRole(state, currentRecord.roleId),
      };
    }
    return ok({ user: state.user }) as ApiResponse<T>;
  }
  if (cleanPath === '/auth/login' && method === 'POST') {
    const b = (body || {}) as { email?: string; password?: string };
    const emailNorm = b.email?.trim().toLowerCase() || '';
    const isOneClickDemo = b.password === 'demo-preview-session';
    const matched = isOneClickDemo
      ? state.users[0]
      : state.users.find((u) => u.email.toLowerCase() === emailNorm);

    if (!matched || (!isOneClickDemo && (matched.password || 'DemoAdmin123!') !== (b.password || ''))) {
      throw new ApiError('Invalid email or password', 401, 'UNAUTHORIZED');
    }
    if (!matched.isActive) {
      throw new ApiError('Your account has been deactivated. Contact an administrator.', 401, 'UNAUTHORIZED');
    }

    const nowIso = new Date().toISOString();
    matched.lastLoginAt = nowIso;
    const roleName = state.roles.find((r) => r.id === matched.roleId)?.name || matched.roleName;
    state.user = {
      id: matched.id,
      fullName: matched.fullName,
      email: matched.email,
      phone: matched.phone,
      roleId: matched.roleId,
      roleName,
      canOverrideNegativeStock: matched.canOverrideNegativeStock,
      permissions: getDemoPermissionsForRole(state, matched.roleId),
      lastLoginAt: nowIso,
    };
    state.loggedIn = true;
    saveState(state);
    return ok({ user: state.user }) as ApiResponse<T>;
  }
  if (cleanPath === '/auth/logout' && method === 'POST') {
    state.loggedIn = false;
    saveState(state);
    return ok(null) as ApiResponse<T>;
  }
  if (cleanPath === '/auth/profile' && method === 'PATCH') {
    const b = (body || {}) as { fullName?: string; phone?: string | null };
    if (b.fullName) state.user.fullName = b.fullName;
    if (b.phone !== undefined) state.user.phone = b.phone;
    saveState(state);
    return ok({ user: state.user }) as ApiResponse<T>;
  }
  if (cleanPath === '/auth/change-password' && method === 'POST') {
    return ok(null) as ApiResponse<T>;
  }

  // Settings
  if (cleanPath === '/settings') {
    if (method === 'PUT') {
      state.settings = { ...state.settings, ...(body as Partial<BusinessSettingsDTO>) };
      saveState(state);
    }
    return ok(state.settings) as ApiResponse<T>;
  }

  // Categories
  if (cleanPath === '/categories') {
    if (method === 'POST') {
      const b = body as { name: string; description?: string | null; icon?: string | null; parentId?: number | null; sortOrder?: number };
      const nextId = Math.max(0, ...state.categories.map((c) => c.id)) + 1;
      const parent = b.parentId ? state.categories.find((c) => c.id === b.parentId) : null;
      const created = {
        id: nextId,
        name: b.name,
        slug: b.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: b.description ?? null,
        icon: b.icon ?? 'Package',
        imageUrl: null,
        parentId: b.parentId ?? null,
        parentName: parent?.name ?? null,
        status: 'active' as const,
        sortOrder: b.sortOrder ?? 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      state.categories.push(created);
      saveState(state);
      return ok(created) as ApiResponse<T>;
    }
    let list = state.categories.map((c) => {
      const direct = state.products.filter((p) => p.categoryId === c.id && p.status !== 'archived').length;
      const children = state.categories.filter((ch) => ch.parentId === c.id);
      const childProd = children.reduce(
        (s, ch) => s + state.products.filter((p) => p.categoryId === ch.id && p.status !== 'archived').length,
        0
      );
      return { ...c, directProductCount: direct, productCount: direct + childProd, childCount: children.length };
    });
    if (q.status && q.status !== 'all') list = list.filter((c) => c.status === q.status);
    if (q.search) list = list.filter((c) => c.name.toLowerCase().includes(q.search.toLowerCase()));
    return ok(list) as ApiResponse<T>;
  }
  if (cleanPath.startsWith('/categories/')) {
    const id = Number(cleanPath.split('/')[2]);
    if (method === 'PATCH') {
      state.categories = state.categories.map((c) =>
        c.id === id ? { ...c, ...(body as Record<string, unknown>) } : c
      );
      saveState(state);
      return ok(state.categories.find((c) => c.id === id)) as ApiResponse<T>;
    }
    if (method === 'DELETE') {
      const reassign = q.reassignToCategoryId ? Number(q.reassignToCategoryId) : undefined;
      if (reassign) {
        state.products.forEach((p) => {
          if (p.categoryId === id) p.categoryId = reassign;
        });
      }
      state.categories = state.categories.filter((c) => c.id !== id);
      saveState(state);
      return ok(null) as ApiResponse<T>;
    }
  }

  // Units & Conversions
  if (cleanPath === '/units') {
    if (method === 'POST') {
      const b = body as { name: string; abbreviation: string; unitType: 'weight' | 'volume' | 'count' | 'packaging'; isBaseUnit?: boolean };
      const created = { id: Math.max(0, ...state.units.map((u) => u.id)) + 1, ...b, isBaseUnit: b.isBaseUnit ?? false };
      state.units.push(created);
      saveState(state);
      return ok(created) as ApiResponse<T>;
    }
    return ok(state.units) as ApiResponse<T>;
  }
  if (cleanPath === '/units/conversions') {
    if (method === 'POST') {
      const b = body as { productId?: number | null; fromUnitId: number; toUnitId: number; conversionFactor: number };
      const created = {
        id: Math.max(0, ...state.conversions.map((c) => c.id)) + 1,
        productId: b.productId ?? null,
        fromUnitId: b.fromUnitId,
        toUnitId: b.toUnitId,
        conversionFactor: Number(b.conversionFactor).toFixed(6),
      };
      state.conversions.push(created);
      saveState(state);
      return ok(created) as ApiResponse<T>;
    }
    const unitMap = new Map(state.units.map((u) => [u.id, u]));
    const prodMap = new Map(state.products.map((p) => [p.id, p]));
    const filtered = q.productId
      ? state.conversions.filter((c) => c.productId === Number(q.productId))
      : state.conversions;
    return ok(
      filtered.map((c) => ({
        ...c,
        productName: c.productId ? prodMap.get(c.productId)?.name ?? null : null,
        fromUnit: unitMap.get(c.fromUnitId) ?? null,
        toUnit: unitMap.get(c.toUnitId) ?? null,
      }))
    ) as ApiResponse<T>;
  }
  if (cleanPath.startsWith('/units/conversions/') && method === 'DELETE') {
    const id = Number(cleanPath.split('/')[3]);
    state.conversions = state.conversions.filter((c) => c.id !== id);
    saveState(state);
    return ok(null) as ApiResponse<T>;
  }

  // Enrich product helper
  const catMap = new Map(state.categories.map((c) => [c.id, c]));
  const unitMap = new Map(state.units.map((u) => [u.id, u]));
  const supMap = new Map(state.suppliers.map((s) => [s.id, s]));
  const custMap = new Map(state.customers.map((c) => [c.id, c]));

  const enrichProduct = (p: DemoState['products'][number]) => {
    const u = unitMap.get(p.baseUnitId);
    return {
      ...p,
      categoryName: catMap.get(p.categoryId)?.name ?? 'General',
      supplierName: p.supplierId ? supMap.get(p.supplierId)?.name ?? null : null,
      baseUnitName: u?.name ?? 'Piece',
      baseUnitAbbr: u?.abbreviation ?? 'pcs',
    };
  };

  // Products
  if (cleanPath === '/products/export') {
    return ok(state.products.map(enrichProduct)) as ApiResponse<T>;
  }
  if (cleanPath === '/products/import' && method === 'POST') {
    const items = ((body as { items?: Array<Record<string, unknown>> })?.items) ?? [];
    items.forEach((it) => {
      const id = Math.max(0, ...state.products.map((p) => p.id)) + 1;
      state.products.push({
        id,
        name: String(it.name),
        sku: String(it.sku),
        barcode: null,
        imageUrl: null,
        description: null,
        categoryId: Number(it.categoryId) || 1,
        supplierId: null,
        baseUnitId: Number(it.baseUnitId) || 1,
        purchasePrice: Number(it.purchasePrice || 0).toFixed(2),
        sellingPrice: Number(it.sellingPrice || 0).toFixed(2),
        currentStock: Number(it.initialStock || 0).toFixed(3),
        minStockLevel: Number(it.minStockLevel || 10).toFixed(3),
        trackExpiration: true,
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    });
    saveState(state);
    return ok({ importedCount: items.length }) as ApiResponse<T>;
  }
  if (cleanPath === '/products') {
    if (method === 'POST') {
      const b = body as Record<string, unknown>;
      const id = Math.max(0, ...state.products.map((p) => p.id)) + 1;
      const prod = {
        id,
        name: String(b.name),
        sku: String(b.sku),
        barcode: (b.barcode as string) || null,
        imageUrl: (b.imageUrl as string) || null,
        description: (b.description as string) || null,
        categoryId: Number(b.categoryId),
        supplierId: b.supplierId ? Number(b.supplierId) : null,
        baseUnitId: Number(b.baseUnitId),
        purchasePrice: Number(b.purchasePrice || 0).toFixed(2),
        sellingPrice: Number(b.sellingPrice || 0).toFixed(2),
        currentStock: Number(b.initialStock || 0).toFixed(3),
        minStockLevel: Number(b.minStockLevel || 10).toFixed(3),
        trackExpiration: Boolean(b.trackExpiration ?? true),
        status: (b.status as 'active' | 'inactive' | 'archived') || 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      state.products.unshift(prod);
      saveState(state);
      return ok(enrichProduct(prod)) as ApiResponse<T>;
    }
    let list = state.products.map(enrichProduct);
    if (q.status && q.status !== 'all') list = list.filter((p) => p.status === q.status);
    if (q.search) {
      const s = q.search.toLowerCase();
      list = list.filter((p) => p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s));
    }
    if (q.categoryId) list = list.filter((p) => p.categoryId === Number(q.categoryId));
    if (q.stockStatus === 'low_stock') list = list.filter((p) => Number(p.currentStock) > 0 && Number(p.currentStock) <= Number(p.minStockLevel));
    if (q.stockStatus === 'out_of_stock') list = list.filter((p) => Number(p.currentStock) <= 0);
    if (q.stockStatus === 'in_stock') list = list.filter((p) => Number(p.currentStock) > Number(p.minStockLevel));
    const paged = paginate(list, Number(q.page || 1), Number(q.limit || 15));
    return ok(paged.data, paged.meta) as ApiResponse<T>;
  }
  if (cleanPath.startsWith('/products/')) {
    const id = Number(cleanPath.split('/')[2]);
    if (method === 'PATCH') {
      const b = body as Record<string, unknown>;
      state.products = state.products.map((p) =>
        p.id === id
          ? {
              ...p,
              ...(b.name !== undefined ? { name: String(b.name) } : {}),
              ...(b.sku !== undefined ? { sku: String(b.sku) } : {}),
              ...(b.categoryId !== undefined ? { categoryId: Number(b.categoryId) } : {}),
              ...(b.supplierId !== undefined ? { supplierId: b.supplierId ? Number(b.supplierId) : null } : {}),
              ...(b.baseUnitId !== undefined ? { baseUnitId: Number(b.baseUnitId) } : {}),
              ...(b.purchasePrice !== undefined ? { purchasePrice: Number(b.purchasePrice).toFixed(2) } : {}),
              ...(b.sellingPrice !== undefined ? { sellingPrice: Number(b.sellingPrice).toFixed(2) } : {}),
              ...(b.minStockLevel !== undefined ? { minStockLevel: Number(b.minStockLevel).toFixed(3) } : {}),
              ...(b.status !== undefined ? { status: b.status as 'active' | 'inactive' | 'archived' } : {}),
              updatedAt: new Date().toISOString(),
            }
          : p
      );
      saveState(state);
    } else if (method === 'DELETE') {
      state.products = state.products.map((p) => (p.id === id ? { ...p, status: 'archived' } : p));
      saveState(state);
      return ok({ mode: 'archived' }) as ApiResponse<T>;
    }
    const found = state.products.find((p) => p.id === id)!;
    return ok({
      ...enrichProduct(found),
      conversions: state.conversions.filter((c) => c.productId === id),
      batches: state.batches.filter((b) => b.productId === id),
      movements: state.movements.filter((m) => m.productId === id),
    }) as ApiResponse<T>;
  }

  // Inventory & Movements
  if (cleanPath === '/inventory') {
    let list = state.products.filter((p) => p.status !== 'archived').map((p) => {
      const ep = enrichProduct(p);
      return {
        id: ep.id,
        name: ep.name,
        sku: ep.sku,
        categoryName: ep.categoryName,
        baseUnitAbbr: ep.baseUnitAbbr,
        purchasePrice: ep.purchasePrice,
        sellingPrice: ep.sellingPrice,
        currentStock: ep.currentStock,
        minStockLevel: ep.minStockLevel,
        stockValue: (Number(ep.currentStock) * Number(ep.purchasePrice)).toFixed(2),
        trackExpiration: ep.trackExpiration,
        status: ep.status,
      };
    });
    if (q.search) list = list.filter((p) => p.name.toLowerCase().includes(q.search.toLowerCase()));
    const paged = paginate(list, Number(q.page || 1), Number(q.limit || 15));
    return ok(paged.data, paged.meta) as ApiResponse<T>;
  }
  if (cleanPath === '/inventory/adjustments' && method === 'POST') {
    const b = body as { productId: number; adjustmentType: string; quantity: number; reason: string };
    const prod = state.products.find((p) => p.id === Number(b.productId))!;
    const prev = Number(prod.currentStock);
    const next = b.adjustmentType === 'addition' ? prev + b.quantity : b.adjustmentType === 'correction' ? b.quantity : Math.max(0, prev - b.quantity);
    prod.currentStock = next.toFixed(3);
    state.movements.unshift({
      id: Math.max(0, ...state.movements.map((m) => m.id)) + 1,
      productId: prod.id,
      batchId: null,
      movementType: b.adjustmentType === 'addition' ? 'adjustment_in' : 'adjustment_out',
      quantity: b.quantity.toFixed(3),
      previousStock: prev.toFixed(3),
      newStock: prod.currentStock,
      referenceType: 'stock_adjustment',
      referenceId: null,
      referenceCode: `ADJ-DEMO`,
      userId: 1,
      reason: b.reason,
      createdAt: new Date().toISOString(),
    });
    saveState(state);
    return ok(prod) as ApiResponse<T>;
  }
  if (cleanPath === '/inventory/movements') {
    const prodMap = new Map(state.products.map((p) => [p.id, p]));
    const batchMap = new Map(state.batches.map((b) => [b.id, b]));
    const items = state.movements.map((m) => {
      const p = prodMap.get(m.productId);
      const u = p ? unitMap.get(p.baseUnitId) : undefined;
      return {
        ...m,
        productName: p?.name ?? 'Product',
        productSku: p?.sku ?? '',
        unitAbbr: u?.abbreviation ?? 'pcs',
        batchNumber: m.batchId ? batchMap.get(m.batchId)?.batchNumber ?? null : null,
        userName: state.user.fullName,
      };
    });
    const paged = paginate(items, Number(q.page || 1), Number(q.limit || 20));
    return ok(paged.data, paged.meta) as ApiResponse<T>;
  }

  // Batches
  if (cleanPath === '/batches/summary') {
    const today = offsetDateStr(0);
    const in7 = offsetDateStr(7);
    const in30 = offsetDateStr(30);
    const in60 = offsetDateStr(60);
    return ok({
      expiredCount: state.batches.filter((b) => b.expirationDate && b.expirationDate < today && Number(b.quantityRemaining) > 0).length,
      expiring7Count: state.batches.filter((b) => b.expirationDate && b.expirationDate >= today && b.expirationDate <= in7 && b.status === 'active').length,
      expiring30Count: state.batches.filter((b) => b.expirationDate && b.expirationDate >= today && b.expirationDate <= in30 && b.status === 'active').length,
      expiring60Count: state.batches.filter((b) => b.expirationDate && b.expirationDate >= today && b.expirationDate <= in60 && b.status === 'active').length,
    }) as ApiResponse<T>;
  }
  if (cleanPath === '/batches') {
    const prodMap = new Map(state.products.map((p) => [p.id, p]));
    const items = state.batches.map((b) => {
      const p = prodMap.get(b.productId);
      return {
        ...b,
        productName: p?.name ?? 'Product',
        productSku: p?.sku ?? '',
        unitAbbr: p ? unitMap.get(p.baseUnitId)?.abbreviation ?? 'pcs' : 'pcs',
        supplierName: b.supplierId ? supMap.get(b.supplierId)?.name ?? null : null,
      };
    });
    const paged = paginate(items, Number(q.page || 1), Number(q.limit || 15));
    return ok(paged.data, paged.meta) as ApiResponse<T>;
  }

  // Suppliers & Customers
  if (cleanPath === '/suppliers') {
    if (method === 'POST') {
      const created = { id: Math.max(0, ...state.suppliers.map((s) => s.id)) + 1, ...(body as Record<string, unknown>), outstandingBalance: '0.00', createdAt: new Date().toISOString() } as DemoState['suppliers'][number];
      state.suppliers.push(created);
      saveState(state);
      return ok(created) as ApiResponse<T>;
    }
    const paged = paginate(state.suppliers, Number(q.page || 1), Number(q.limit || 15));
    return ok(paged.data, paged.meta) as ApiResponse<T>;
  }
  if (cleanPath.startsWith('/suppliers/')) {
    const id = Number(cleanPath.split('/')[2]);
    const s = state.suppliers.find((x) => x.id === id)!;
    return ok({ ...s, purchases: state.purchases.filter((p) => p.supplierId === id), payments: [] }) as ApiResponse<T>;
  }
  if (cleanPath === '/customers') {
    if (method === 'POST') {
      const created = { id: Math.max(0, ...state.customers.map((c) => c.id)) + 1, ...(body as Record<string, unknown>), outstandingBalance: '0.00', isActive: true, createdAt: new Date().toISOString() } as DemoState['customers'][number];
      state.customers.push(created);
      saveState(state);
      return ok(created) as ApiResponse<T>;
    }
    const paged = paginate(state.customers, Number(q.page || 1), Number(q.limit || 15));
    return ok(paged.data, paged.meta) as ApiResponse<T>;
  }
  if (cleanPath.startsWith('/customers/')) {
    const id = Number(cleanPath.split('/')[2]);
    const c = state.customers.find((x) => x.id === id)!;
    return ok({ ...c, sales: state.sales.filter((s) => s.customerId === id), payments: [] }) as ApiResponse<T>;
  }

  // Purchases
  if (cleanPath === '/purchases') {
    const items = state.purchases.map((p) => ({
      ...p,
      supplierName: supMap.get(p.supplierId)?.name ?? 'Supplier',
      userName: state.user.fullName,
    }));
    const paged = paginate(items, Number(q.page || 1), Number(q.limit || 15));
    return ok(paged.data, paged.meta) as ApiResponse<T>;
  }
  if (cleanPath.startsWith('/purchases/')) {
    const id = Number(cleanPath.split('/')[2]);
    const po = state.purchases.find((p) => p.id === id)!;
    return ok({
      ...po,
      supplierName: supMap.get(po.supplierId)?.name ?? 'Supplier',
      userName: state.user.fullName,
      items: po.items.map((it) => {
        const prod = state.products.find((p) => p.id === it.productId);
        return {
          ...it,
          productName: prod?.name ?? 'Product',
          productSku: prod?.sku ?? '',
          unitName: unitMap.get(it.unitId)?.name ?? 'Unit',
          unitAbbr: unitMap.get(it.unitId)?.abbreviation ?? 'pcs',
        };
      }),
      payments: [],
    }) as ApiResponse<T>;
  }

  // Sales
  if (cleanPath === '/sales') {
    if (method === 'POST') {
      const b = body as { customerId?: number | null; discountAmount?: number; paidAmount?: number; paymentMethod?: string; notes?: string | null; items: Array<{ productId: number; unitId?: number; quantity: number; unitPrice?: number }> };
      const prodMap = new Map(state.products.map((p) => [p.id, p]));
      let subtotal = 0;
      let totalCost = 0;
      const newItems = b.items.map((it, i) => {
        const prod = prodMap.get(it.productId)!;
        const unitPrice = it.unitPrice ?? Number(prod.sellingPrice);
        const lineTotal = unitPrice * it.quantity;
        const lineCost = Number(prod.purchasePrice) * it.quantity;
        subtotal += lineTotal;
        totalCost += lineCost;
        prod.currentStock = Math.max(0, Number(prod.currentStock) - it.quantity).toFixed(3);
        return {
          id: Date.now() + i,
          productId: prod.id,
          unitId: it.unitId ?? prod.baseUnitId,
          batchId: null,
          quantity: it.quantity.toFixed(3),
          baseQuantity: it.quantity.toFixed(3),
          quantityReturned: '0.000',
          unitPrice: unitPrice.toFixed(2),
          unitCost: prod.purchasePrice,
          discountAmount: '0.00',
          lineTotal: lineTotal.toFixed(2),
          lineProfit: (lineTotal - lineCost).toFixed(2),
        };
      });
      const total = Math.max(0, subtotal - (b.discountAmount ?? 0));
      const paid = b.paidAmount ?? total;
      const due = Math.max(0, total - paid);
      const id = Math.max(0, ...state.sales.map((s) => s.id)) + 1;
      const created = {
        id,
        invoiceNumber: `INV-DEMO-${String(id).padStart(4, '0')}`,
        customerId: b.customerId ?? 1,
        userId: 1,
        status: (due > 0 ? 'partially_paid' : 'completed') as 'completed' | 'partially_paid',
        saleDate: new Date().toISOString(),
        subtotal: subtotal.toFixed(2),
        discountAmount: (b.discountAmount ?? 0).toFixed(2),
        taxAmount: '0.00',
        totalAmount: total.toFixed(2),
        paidAmount: paid.toFixed(2),
        balanceDue: due.toFixed(2),
        totalCost: totalCost.toFixed(2),
        grossProfit: (total - totalCost).toFixed(2),
        paymentMethod: b.paymentMethod || 'Cash',
        notes: b.notes ?? null,
        items: newItems,
      };
      state.sales.unshift(created);
      saveState(state);
      return ok({ ...created, customerName: custMap.get(created.customerId!)?.fullName ?? 'Walk-in Customer', cashierName: state.user.fullName }) as ApiResponse<T>;
    }
    const items = state.sales.map((s) => ({
      ...s,
      customerName: s.customerId ? custMap.get(s.customerId)?.fullName ?? 'Walk-in Customer' : 'Walk-in Customer',
      cashierName: state.user.fullName,
    }));
    const paged = paginate(items, Number(q.page || 1), Number(q.limit || 15));
    return ok(paged.data, paged.meta) as ApiResponse<T>;
  }
  if (cleanPath.startsWith('/sales/')) {
    const id = Number(cleanPath.split('/')[2]);
    const sale = state.sales.find((s) => s.id === id)!;
    if (cleanPath.endsWith('/cancel') && method === 'POST') {
      sale.status = 'cancelled';
      sale.balanceDue = '0.00';
      saveState(state);
    }
    const prodMap = new Map(state.products.map((p) => [p.id, p]));
    return ok({
      ...sale,
      customerName: sale.customerId ? custMap.get(sale.customerId)?.fullName ?? 'Walk-in Customer' : 'Walk-in Customer',
      cashierName: state.user.fullName,
      items: sale.items.map((it) => {
        const prod = prodMap.get(it.productId);
        return {
          ...it,
          productName: prod?.name ?? 'Product',
          productSku: prod?.sku ?? '',
          unitName: unitMap.get(it.unitId)?.name ?? 'Unit',
          unitAbbr: unitMap.get(it.unitId)?.abbreviation ?? 'pcs',
          batchNumber: null,
        };
      }),
      payments: [],
    }) as ApiResponse<T>;
  }

  // Expenses
  if (cleanPath === '/expenses/categories') {
    if (method === 'POST') {
      const b = body as { name: string; description?: string };
      const created = { id: Math.max(0, ...state.expenseCategories.map((c) => c.id)) + 1, name: b.name, description: b.description ?? null, isSystem: false };
      state.expenseCategories.push(created);
      saveState(state);
      return ok(created) as ApiResponse<T>;
    }
    return ok(state.expenseCategories) as ApiResponse<T>;
  }
  if (cleanPath === '/expenses') {
    if (method === 'POST') {
      const b = body as Record<string, unknown>;
      const created = {
        id: Math.max(0, ...state.expenses.map((e) => e.id)) + 1,
        expenseCategoryId: Number(b.expenseCategoryId),
        description: String(b.description),
        amount: Number(b.amount).toFixed(2),
        paymentMethod: String(b.paymentMethod || 'Cash'),
        expenseDate: String(b.expenseDate),
        recordedById: 1,
        notes: (b.notes as string) || null,
        attachmentUrl: (b.attachmentUrl as string) || null,
        attachmentName: (b.attachmentName as string) || null,
        createdAt: new Date().toISOString(),
      };
      state.expenses.unshift(created);
      saveState(state);
      return ok(created) as ApiResponse<T>;
    }
    const expCatMap = new Map(state.expenseCategories.map((c) => [c.id, c.name]));
    const items = state.expenses.map((e) => ({
      ...e,
      categoryName: expCatMap.get(e.expenseCategoryId) ?? 'Other',
      recordedByName: state.user.fullName,
    }));
    const totalAmount = items.reduce((s, e) => s + Number(e.amount), 0).toFixed(2);
    const paged = paginate(items, Number(q.page || 1), Number(q.limit || 15));
    return ok({ items: paged.data, totalAmount }, paged.meta) as ApiResponse<T>;
  }

  // Dashboard
  if (cleanPath === '/dashboard') {
    const today = offsetDateStr(0);
    const period = (q.period as 'daily' | 'weekly' | 'monthly' | 'yearly') || 'daily';
    const activeProds = state.products.filter((p) => p.status !== 'archived');
    const totalInvCost = activeProds.reduce((s, p) => s + Number(p.currentStock) * Number(p.purchasePrice), 0);
    const totalInvRetail = activeProds.reduce((s, p) => s + Number(p.currentStock) * Number(p.sellingPrice), 0);
    const todaySales = state.sales.filter((s) => s.status !== 'cancelled' && s.saleDate.slice(0, 10) === today);
    const todayExp = state.expenses.filter((e) => e.expenseDate === today).reduce((s, e) => s + Number(e.amount), 0);
    const todayGross = todaySales.reduce((s, x) => s + Number(x.grossProfit), 0);

    const endStr = q.endDate || today;
    const startStr = q.startDate || offsetDateStr(period === 'monthly' ? -330 : period === 'weekly' ? -77 : -13);

    // Continuous 14-day or filtered trend
    const buckets: string[] = [];
    const cur = new Date(`${startStr}T00:00:00.000Z`);
    const endD = new Date(`${endStr}T00:00:00.000Z`);
    while (cur <= endD && buckets.length < 60) {
      buckets.push(cur.toISOString().slice(0, 10));
      cur.setUTCDate(cur.getUTCDate() + (period === 'weekly' ? 7 : period === 'monthly' ? 30 : 1));
    }

    const trendSeries = buckets.map((b) => {
      const matchingSales = state.sales.filter((s) => s.status !== 'cancelled' && s.saleDate.slice(0, 10) === b);
      const rev = matchingSales.reduce((x, s) => x + Number(s.subtotal), 0);
      const cogs = matchingSales.reduce((x, s) => x + Number(s.totalCost), 0);
      const gp = matchingSales.reduce((x, s) => x + Number(s.grossProfit), 0);
      const exp = state.expenses.filter((e) => e.expenseDate === b).reduce((x, e) => x + Number(e.amount), 0);
      const pur = state.purchases.filter((p) => p.orderDate.slice(0, 10) === b).reduce((x, p) => x + Number(p.totalCost), 0);
      return { period: b, revenue: rev, cogs, grossProfit: gp, expenses: exp, netProfit: gp - exp, purchases: pur, purchaseCount: pur > 0 ? 1 : 0, salesCount: matchingSales.length };
    });

    const months: string[] = [];
    const now = new Date();
    for (let i = 11; i >= 0; i--) {
      months.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
    }
    const monthlyRevenue = months.map((m) => {
      const ms = state.sales.filter((s) => s.status !== 'cancelled' && s.saleDate.slice(0, 7) === m);
      const rev = ms.reduce((x, s) => x + Number(s.subtotal), 0);
      const cogs = ms.reduce((x, s) => x + Number(s.totalCost), 0);
      const gp = ms.reduce((x, s) => x + Number(s.grossProfit), 0);
      const pur = state.purchases.filter((p) => p.orderDate.slice(0, 7) === m).reduce((x, p) => x + Number(p.totalCost), 0);
      const exp = state.expenses.filter((e) => e.expenseDate.slice(0, 7) === m).reduce((x, e) => x + Number(e.amount), 0);
      return { month: m, revenue: rev, cogs, gross_profit: gp, purchases: pur, expenses: exp, net_profit: gp - exp };
    });

    const prodSalesMap = new Map<number, { productId: number; productName: string; sku: string; unitAbbr: string; quantitySold: number; revenue: number; profit: number }>();
    const prodMap = new Map(state.products.map((p) => [p.id, p]));
    state.sales.forEach((s) => {
      s.items.forEach((it) => {
        const p = prodMap.get(it.productId);
        if (!p) return;
        const curEntry = prodSalesMap.get(p.id) ?? { productId: p.id, productName: p.name, sku: p.sku, unitAbbr: unitMap.get(p.baseUnitId)?.abbreviation ?? 'pcs', quantitySold: 0, revenue: 0, profit: 0 };
        curEntry.quantitySold += Number(it.quantity);
        curEntry.revenue += Number(it.lineTotal);
        curEntry.profit += Number(it.lineProfit);
        prodSalesMap.set(p.id, curEntry);
      });
    });
    const bestSellingProducts = Array.from(prodSalesMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8)
      .map((b) => ({ ...b, marginPct: b.revenue > 0 ? Number(((b.profit / b.revenue) * 100).toFixed(1)) : 0 }));

    const catValMap = new Map<string, { category: string; product_count: number; stock_value: number; retail_value: number }>();
    activeProds.forEach((p) => {
      const cat = catMap.get(p.categoryId);
      const parentName = cat?.parentName || cat?.name || 'Other';
      const curCat = catValMap.get(parentName) ?? { category: parentName, product_count: 0, stock_value: 0, retail_value: 0 };
      curCat.product_count += 1;
      curCat.stock_value += Number(p.currentStock) * Number(p.purchasePrice);
      curCat.retail_value += Number(p.currentStock) * Number(p.sellingPrice);
      catValMap.set(parentName, curCat);
    });
    const invCatsRaw = Array.from(catValMap.values()).filter((c) => c.stock_value > 0);
    const totalCatVal = invCatsRaw.reduce((s, c) => s + c.stock_value, 0);
    const inventoryByCategory = invCatsRaw.map((c) => ({
      ...c,
      percentage: totalCatVal > 0 ? Number(((c.stock_value / totalCatVal) * 100).toFixed(1)) : 0,
    }));

    const pmMap = new Map<string, { method: string; count: number; amount: number }>();
    state.sales.forEach((s) => {
      const curPm = pmMap.get(s.paymentMethod) ?? { method: s.paymentMethod, count: 0, amount: 0 };
      curPm.count += 1;
      curPm.amount += Number(s.totalAmount);
      pmMap.set(s.paymentMethod, curPm);
    });
    const totalPm = Array.from(pmMap.values()).reduce((s, x) => s + x.amount, 0);
    const paymentMethods = Array.from(pmMap.values()).map((pm) => ({
      ...pm,
      percentage: totalPm > 0 ? Number(((pm.amount / totalPm) * 100).toFixed(1)) : 0,
    }));

    const periodRev = trendSeries.reduce((s, r) => s + r.revenue, 0);
    const periodCogs = trendSeries.reduce((s, r) => s + r.cogs, 0);
    const periodGp = trendSeries.reduce((s, r) => s + r.grossProfit, 0);
    const periodExp = trendSeries.reduce((s, r) => s + r.expenses, 0);
    const periodNet = periodGp - periodExp;
    const periodPur = trendSeries.reduce((s, r) => s + r.purchases, 0);
    const periodOrders = trendSeries.reduce((s, r) => s + r.salesCount, 0);

    return ok({
      kpis: {
        totalProducts: activeProds.length,
        totalCategories: state.categories.filter((c) => c.status === 'active').length,
        totalInventoryValue: totalInvCost.toFixed(2),
        potentialRetailValue: totalInvRetail.toFixed(2),
        totalSalesToday: todaySales.reduce((s, x) => s + Number(x.totalAmount), 0).toFixed(2),
        salesCountToday: todaySales.length,
        totalPurchasesToday: '0.00',
        purchasesCountToday: 0,
        todayExpenses: todayExp.toFixed(2),
        todayGrossProfit: todayGross.toFixed(2),
        todayProfit: (todayGross - todayExp).toFixed(2),
        healthyStockProducts: activeProds.filter((p) => Number(p.currentStock) > Number(p.minStockLevel)).length,
        lowStockProducts: activeProds.filter((p) => Number(p.currentStock) > 0 && Number(p.currentStock) <= Number(p.minStockLevel)).length,
        outOfStockProducts: activeProds.filter((p) => Number(p.currentStock) <= 0).length,
        expiringSoonProducts: 3,
        expiredProducts: 1,
        totalSuppliers: state.suppliers.length,
        totalCustomers: state.customers.filter((c) => c.customerType === 'regular').length,
      },
      periodSummary: {
        startDate: startStr,
        endDate: endStr,
        period,
        revenue: periodRev.toFixed(2),
        cogs: periodCogs.toFixed(2),
        grossProfit: periodGp.toFixed(2),
        grossMarginPct: periodRev > 0 ? Number(((periodGp / periodRev) * 100).toFixed(1)) : 0,
        expenses: periodExp.toFixed(2),
        netProfit: periodNet.toFixed(2),
        netMarginPct: periodRev > 0 ? Number(((periodNet / periodRev) * 100).toFixed(1)) : 0,
        purchases: periodPur.toFixed(2),
        salesCount: periodOrders,
        avgOrderValue: periodOrders > 0 ? (periodRev / periodOrders).toFixed(2) : '0.00',
        revenueDeltaPct: 14.2,
        profitDeltaPct: 11.8,
      },
      stockHealth: {
        totalActiveSkus: activeProds.length,
        healthyCount: activeProds.filter((p) => Number(p.currentStock) > Number(p.minStockLevel)).length,
        lowStockCount: activeProds.filter((p) => Number(p.currentStock) > 0 && Number(p.currentStock) <= Number(p.minStockLevel)).length,
        outOfStockCount: activeProds.filter((p) => Number(p.currentStock) <= 0).length,
        expiredCount: 1,
        expiring7Count: 2,
        expiring30Count: 3,
        expiring60Count: 4,
      },
      charts: {
        trendSeries,
        monthlyRevenue,
        bestSellingProducts,
        inventoryByCategory,
        paymentMethods,
      },
      recentSales: state.sales.slice(0, 5).map((s) => ({
        id: s.id,
        invoiceNumber: s.invoiceNumber,
        customerName: s.customerId ? custMap.get(s.customerId)?.fullName ?? 'Walk-in Customer' : 'Walk-in Customer',
        totalAmount: s.totalAmount,
        status: s.status,
        saleDate: s.saleDate,
      })),
      recentPurchases: state.purchases.slice(0, 5).map((p) => ({
        id: p.id,
        purchaseNumber: p.purchaseNumber,
        supplierName: supMap.get(p.supplierId)?.name ?? 'Supplier',
        totalCost: p.totalCost,
        status: p.status,
        orderDate: p.orderDate,
      })),
      recentMovements: state.movements.slice(0, 6).map((m) => {
        const p = prodMap.get(m.productId);
        return {
          id: m.id,
          productName: p?.name ?? 'Product',
          unitAbbr: p ? unitMap.get(p.baseUnitId)?.abbreviation ?? 'pcs' : 'pcs',
          movementType: m.movementType,
          quantity: m.quantity,
          newStock: m.newStock,
          userName: state.user.fullName,
          createdAt: m.createdAt,
        };
      }),
      alerts: {
        lowStock: activeProds
          .filter((p) => Number(p.currentStock) <= Number(p.minStockLevel))
          .slice(0, 6)
          .map((p) => ({
            id: p.id,
            name: p.name,
            currentStock: p.currentStock,
            minStockLevel: p.minStockLevel,
            unitAbbr: unitMap.get(p.baseUnitId)?.abbreviation ?? 'pcs',
          })),
        expiring: state.batches
          .filter((b) => b.expirationDate && b.expirationDate <= offsetDateStr(30))
          .slice(0, 6)
          .map((b) => ({
            id: b.id,
            batchNumber: b.batchNumber,
            productName: prodMap.get(b.productId)?.name ?? 'Product',
            expirationDate: b.expirationDate!,
            quantityRemaining: b.quantityRemaining,
          })),
      },
    }) as ApiResponse<T>;
  }

  // Reports
  if (cleanPath === '/reports/sales') {
    const prodMap = new Map(state.products.map((p) => [p.id, p]));
    const byCatMap = new Map<number, { categoryId: number; categoryName: string; revenue: number; profit: number; unitsSold: number }>();
    const byProdMap = new Map<number, { productId: number; productName: string; sku: string; unitAbbr: string; quantitySold: number; revenue: number; profit: number }>();
    state.sales.forEach((s) => {
      s.items.forEach((it) => {
        const p = prodMap.get(it.productId);
        if (!p) return;
        const cat = catMap.get(p.categoryId);
        const cEntry = byCatMap.get(p.categoryId) ?? { categoryId: p.categoryId, categoryName: cat?.name ?? 'General', revenue: 0, profit: 0, unitsSold: 0 };
        cEntry.revenue += Number(it.lineTotal);
        cEntry.profit += Number(it.lineProfit);
        cEntry.unitsSold += Number(it.quantity);
        byCatMap.set(p.categoryId, cEntry);

        const pEntry = byProdMap.get(p.id) ?? { productId: p.id, productName: p.name, sku: p.sku, unitAbbr: unitMap.get(p.baseUnitId)?.abbreviation ?? 'pcs', quantitySold: 0, revenue: 0, profit: 0 };
        pEntry.quantitySold += Number(it.quantity);
        pEntry.revenue += Number(it.lineTotal);
        pEntry.profit += Number(it.lineProfit);
        byProdMap.set(p.id, pEntry);
      });
    });

    return ok({
      periodSeries: state.sales.slice(-10).map((s) => ({
        period: s.saleDate.slice(0, 10),
        transactions: 1,
        revenue: s.subtotal,
        cogs: s.totalCost,
        gross_profit: s.grossProfit,
      })),
      byProduct: Array.from(byProdMap.values()).map((r) => ({
        ...r,
        quantitySold: r.quantitySold.toFixed(3),
        revenue: r.revenue.toFixed(2),
        profit: r.profit.toFixed(2),
      })),
      byCategory: Array.from(byCatMap.values()).map((c) => ({
        ...c,
        revenue: c.revenue.toFixed(2),
        profit: c.profit.toFixed(2),
        unitsSold: c.unitsSold.toFixed(2),
      })),
      byCashier: [
        {
          userId: 1,
          cashierName: state.user.fullName,
          transactions: state.sales.length,
          totalSales: state.sales.reduce((s, x) => s + Number(x.totalAmount), 0).toFixed(2),
          grossProfit: state.sales.reduce((s, x) => s + Number(x.grossProfit), 0).toFixed(2),
        },
      ],
      byPaymentMethod: ['Cash', 'Mobile Money', 'Bank Transfer'].map((m) => {
        const list = state.sales.filter((s) => s.paymentMethod === m);
        return { method: m, transactions: list.length, amount: list.reduce((s, x) => s + Number(x.totalAmount), 0).toFixed(2) };
      }),
      topCustomers: state.customers.map((c) => {
        const list = state.sales.filter((s) => s.customerId === c.id);
        return { customerId: c.id, customerName: c.fullName, customerType: c.customerType, orders: list.length, totalSpent: list.reduce((s, x) => s + Number(x.totalAmount), 0).toFixed(2), grossProfit: list.reduce((s, x) => s + Number(x.grossProfit), 0).toFixed(2) };
      }),
    }) as ApiResponse<T>;
  }
  if (cleanPath === '/reports/purchases') {
    return ok({
      history: state.purchases.map((p) => ({
        id: p.id,
        purchaseNumber: p.purchaseNumber,
        supplierName: supMap.get(p.supplierId)?.name ?? 'Supplier',
        status: p.status,
        orderDate: p.orderDate,
        totalCost: p.totalCost,
        paidAmount: p.paidAmount,
        balanceDue: p.balanceDue,
      })),
      bySupplier: state.suppliers.map((s) => {
        const list = state.purchases.filter((p) => p.supplierId === s.id);
        return {
          supplierId: s.id,
          supplierName: s.name,
          orderCount: list.length,
          totalPurchased: list.reduce((x, p) => x + Number(p.totalCost), 0).toFixed(2),
          totalPaid: list.reduce((x, p) => x + Number(p.paidAmount), 0).toFixed(2),
          outstandingBalance: s.outstandingBalance,
        };
      }),
    }) as ApiResponse<T>;
  }
  if (cleanPath === '/reports/inventory') {
    const stock = state.products.map((p) => {
      const ep = enrichProduct(p);
      return {
        id: ep.id,
        name: ep.name,
        sku: ep.sku,
        categoryName: ep.categoryName,
        unitAbbr: ep.baseUnitAbbr,
        currentStock: ep.currentStock,
        minStockLevel: ep.minStockLevel,
        purchasePrice: ep.purchasePrice,
        sellingPrice: ep.sellingPrice,
        stockValuation: (Number(ep.currentStock) * Number(ep.purchasePrice)).toFixed(2),
        retailValuation: (Number(ep.currentStock) * Number(ep.sellingPrice)).toFixed(2),
      };
    });
    return ok({
      summary: {
        totalSkus: stock.length,
        totalCostValuation: stock.reduce((s, x) => s + Number(x.stockValuation), 0).toFixed(2),
        totalRetailValuation: stock.reduce((s, x) => s + Number(x.retailValuation), 0).toFixed(2),
        lowStockCount: stock.filter((x) => Number(x.currentStock) > 0 && Number(x.currentStock) <= Number(x.minStockLevel)).length,
        outOfStockCount: stock.filter((x) => Number(x.currentStock) <= 0).length,
        expiredCount: 1,
      },
      currentStock: stock,
      lowStock: [],
      outOfStock: [],
      expiredBatches: [],
      recentMovements: [],
    }) as ApiResponse<T>;
  }
  if (cleanPath === '/reports/financial') {
    const rev = state.sales.reduce((s, x) => s + Number(x.subtotal), 0);
    const cogs = state.sales.reduce((s, x) => s + Number(x.totalCost), 0);
    const gp = rev - cogs;
    const opex = state.expenses.reduce((s, e) => s + Number(e.amount), 0);
    const net = gp - opex;
    return ok({
      period: { startDate: offsetDateStr(-29), endDate: offsetDateStr(0) },
      statement: {
        revenue: rev.toFixed(2),
        taxCollected: '0.00',
        grossBilled: rev.toFixed(2),
        cogs: cogs.toFixed(2),
        grossProfit: gp.toFixed(2),
        grossMarginPct: rev > 0 ? Number(((gp / rev) * 100).toFixed(2)) : 0,
        operatingExpenses: opex.toFixed(2),
        netOperatingProfit: net.toFixed(2),
        netMarginPct: rev > 0 ? Number(((net / rev) * 100).toFixed(2)) : 0,
        totalCustomerReceivables: state.customers.reduce((s, c) => s + Number(c.outstandingBalance), 0).toFixed(2),
        totalSupplierPayables: state.suppliers.reduce((s, x) => s + Number(x.outstandingBalance), 0).toFixed(2),
      },
      financialTrend: Array.from({ length: 14 }, (_, idx) => {
        const d = offsetDateStr(idx - 13);
        const ds = state.sales.filter((s) => s.saleDate.slice(0, 10) === d);
        const dr = ds.reduce((x, s) => x + Number(s.subtotal), 0);
        const dgp = ds.reduce((x, s) => x + Number(s.grossProfit), 0);
        const de = state.expenses.filter((e) => e.expenseDate === d).reduce((x, e) => x + Number(e.amount), 0);
        return { date: d, revenue: dr, grossProfit: dgp, expenses: de, netProfit: dgp - de };
      }),
      expenseBreakdown: state.expenseCategories.map((ec) => {
        const list = state.expenses.filter((e) => e.expenseCategoryId === ec.id);
        return { categoryId: ec.id, categoryName: ec.name, totalAmount: list.reduce((s, e) => s + Number(e.amount), 0).toFixed(2), count: list.length };
      }),
      customerBalances: state.customers.filter((c) => Number(c.outstandingBalance) > 0),
      supplierBalances: state.suppliers.filter((s) => Number(s.outstandingBalance) > 0),
    }) as ApiResponse<T>;
  }

  // Notifications, Users, Activity Logs
  if (cleanPath === '/notifications') {
    const unreadCount = state.notifications.filter((n) => !n.isRead).length;
    return ok({ items: state.notifications, unreadCount }) as ApiResponse<T>;
  }
  if (cleanPath.endsWith('/read') && method === 'PATCH') {
    const id = Number(cleanPath.split('/')[2]);
    state.notifications = state.notifications.map((n) => (n.id === id ? { ...n, isRead: true } : n));
    saveState(state);
    return ok(null) as ApiResponse<T>;
  }
  if (cleanPath === '/notifications/read-all' && method === 'POST') {
    state.notifications = state.notifications.map((n) => ({ ...n, isRead: true }));
    saveState(state);
    return ok(null) as ApiResponse<T>;
  }
  if (cleanPath === '/users/roles') {
    return ok({
      roles: state.roles,
      permissions: ALL_PERMISSIONS.map((code, idx) => ({
        id: idx + 1,
        code,
        name: code.replace(/[:_]/g, ' '),
        module: code.split(':')[0],
        description: null,
      })),
    }) as ApiResponse<T>;
  }
  if (cleanPath.startsWith('/users/roles/') && cleanPath.endsWith('/permissions') && method === 'PUT') {
    const roleId = Number(cleanPath.split('/')[3]);
    const permIdsList = ((body as { permissionIds?: number[] })?.permissionIds) ?? [];
    state.roles = state.roles.map((r) =>
      r.id === roleId ? { ...r, permissionIds: permIdsList } : r
    );
    if (state.user.roleId === roleId) {
      state.user.permissions = getDemoPermissionsForRole(state, roleId);
    }
    saveState(state);
    return ok({
      roles: state.roles,
      permissions: ALL_PERMISSIONS.map((code, idx) => ({
        id: idx + 1,
        code,
        name: code.replace(/[:_]/g, ' '),
        module: code.split(':')[0],
        description: null,
      })),
    }) as ApiResponse<T>;
  }
  if (cleanPath === '/users') {
    if (method === 'POST') {
      const b = (body || {}) as {
        fullName: string;
        email: string;
        phone?: string | null;
        password: string;
        roleId: number;
        isActive?: boolean;
        canOverrideNegativeStock?: boolean;
      };
      const emailNorm = b.email.trim().toLowerCase();
      if (state.users.some((u) => u.email.toLowerCase() === emailNorm)) {
        throw new ApiError('A user with this email already exists', 409, 'CONFLICT');
      }
      const roleRow = state.roles.find((r) => r.id === Number(b.roleId));
      if (!roleRow) {
        throw new ApiError('Role not found', 404, 'NOT_FOUND');
      }
      const created = {
        id: Math.max(0, ...state.users.map((u) => u.id)) + 1,
        fullName: b.fullName.trim(),
        email: emailNorm,
        phone: b.phone ?? null,
        roleId: roleRow.id,
        roleName: roleRow.name,
        isActive: b.isActive ?? true,
        canOverrideNegativeStock: Boolean(b.canOverrideNegativeStock),
        password: b.password,
        lastLoginAt: null,
        createdAt: new Date().toISOString(),
      };
      state.users.push(created);
      saveState(state);
      const { password: _pw, ...safeUser } = created;
      return ok(safeUser) as ApiResponse<T>;
    }

    let list = state.users.map(({ password: _pw, ...u }) => u);
    if (q.roleId) list = list.filter((u) => u.roleId === Number(q.roleId));
    if (q.isActive && q.isActive !== 'all') {
      list = list.filter((u) => String(u.isActive) === q.isActive);
    }
    if (q.search) {
      const s = q.search.toLowerCase();
      list = list.filter(
        (u) => u.fullName.toLowerCase().includes(s) || u.email.toLowerCase().includes(s)
      );
    }
    const paged = paginate(list, Number(q.page || 1), Number(q.limit || 15));
    return ok(paged.data, paged.meta) as ApiResponse<T>;
  }
  if (cleanPath.startsWith('/users/') && method === 'PATCH') {
    const id = Number(cleanPath.split('/')[2]);
    const b = (body || {}) as {
      fullName?: string;
      email?: string;
      phone?: string | null;
      roleId?: number;
      isActive?: boolean;
      canOverrideNegativeStock?: boolean;
      password?: string;
    };
    const existing = state.users.find((u) => u.id === id);
    if (!existing) throw new ApiError('User not found', 404, 'NOT_FOUND');

    if (b.email !== undefined) {
      const nextEmail = b.email.trim().toLowerCase();
      if (state.users.some((u) => u.id !== id && u.email.toLowerCase() === nextEmail)) {
        throw new ApiError('A user with this email already exists', 409, 'CONFLICT');
      }
      existing.email = nextEmail;
    }
    if (b.fullName !== undefined) existing.fullName = b.fullName.trim();
    if (b.phone !== undefined) existing.phone = b.phone;
    if (b.roleId !== undefined) {
      const r = state.roles.find((role) => role.id === Number(b.roleId));
      if (!r) throw new ApiError('Role not found', 404, 'NOT_FOUND');
      existing.roleId = r.id;
      existing.roleName = r.name;
    }
    if (b.isActive !== undefined) existing.isActive = b.isActive;
    if (b.canOverrideNegativeStock !== undefined) {
      existing.canOverrideNegativeStock = b.canOverrideNegativeStock;
    }
    if (b.password) existing.password = b.password;

    saveState(state);
    const { password: _pw, ...safeUser } = existing;
    return ok(safeUser) as ApiResponse<T>;
  }
  if (cleanPath === '/activity-logs') {
    const paged = paginate(state.activityLogs, Number(q.page || 1), Number(q.limit || 20));
    return ok(paged.data, paged.meta) as ApiResponse<T>;
  }

  return ok(null as unknown as T);
}
