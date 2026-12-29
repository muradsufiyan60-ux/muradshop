import { PERMISSIONS, SYSTEM_ROLES, type PermissionCode } from '../../config/constants';

export interface SeedPermission {
  code: PermissionCode;
  name: string;
  module: string;
  description: string;
}

export const SEED_PERMISSIONS: SeedPermission[] = [
  { code: PERMISSIONS.DASHBOARD_VIEW, name: 'View Dashboard', module: 'Dashboard', description: 'Access executive overview KPIs and charts' },
  { code: PERMISSIONS.PRODUCTS_VIEW, name: 'View Products', module: 'Products', description: 'View product catalog and stock levels' },
  { code: PERMISSIONS.PRODUCTS_MANAGE, name: 'Manage Products', module: 'Products', description: 'Create, update, and archive products' },
  { code: PERMISSIONS.PRODUCTS_IMPORT_EXPORT, name: 'Import/Export Products', module: 'Products', description: 'Bulk import and export product CSV/JSON' },
  { code: PERMISSIONS.CATEGORIES_VIEW, name: 'View Categories', module: 'Categories', description: 'View product categories and hierarchy' },
  { code: PERMISSIONS.CATEGORIES_MANAGE, name: 'Manage Categories', module: 'Categories', description: 'Create, edit, reassign, and archive categories' },
  { code: PERMISSIONS.INVENTORY_VIEW, name: 'View Inventory', module: 'Inventory', description: 'Monitor stock levels and stock movement ledger' },
  { code: PERMISSIONS.INVENTORY_ADJUST, name: 'Adjust Stock', module: 'Inventory', description: 'Record stock additions, deductions, damaged, and expired stock' },
  { code: PERMISSIONS.INVENTORY_OVERRIDE_NEGATIVE, name: 'Override Negative Stock', module: 'Inventory', description: 'Allow transactions that result in negative stock when enabled' },
  { code: PERMISSIONS.BATCHES_VIEW, name: 'View Batches & Expiration', module: 'Batches', description: 'View stock batches and expiration alerts' },
  { code: PERMISSIONS.BATCHES_MANAGE, name: 'Manage Batches', module: 'Batches', description: 'Update batch status and manage expired/quarantined batches' },
  { code: PERMISSIONS.SUPPLIERS_VIEW, name: 'View Suppliers', module: 'Suppliers', description: 'View supplier directory and balances' },
  { code: PERMISSIONS.SUPPLIERS_MANAGE, name: 'Manage Suppliers', module: 'Suppliers', description: 'Create and update suppliers' },
  { code: PERMISSIONS.PURCHASES_VIEW, name: 'View Purchases', module: 'Purchases', description: 'View purchase orders and supplier history' },
  { code: PERMISSIONS.PURCHASES_MANAGE, name: 'Manage Purchase Orders', module: 'Purchases', description: 'Create, edit, and cancel purchase orders' },
  { code: PERMISSIONS.PURCHASES_RECEIVE, name: 'Receive Stock from Purchases', module: 'Purchases', description: 'Receive full or partial purchase deliveries into inventory' },
  { code: PERMISSIONS.PURCHASES_RETURN, name: 'Process Purchase Returns', module: 'Purchases', description: 'Return purchased goods to suppliers' },
  { code: PERMISSIONS.PURCHASES_PAY, name: 'Record Supplier Payments', module: 'Purchases', description: 'Record payments against purchase orders' },
  { code: PERMISSIONS.SALES_VIEW, name: 'View Sales', module: 'Sales', description: 'View sales invoices and receipts' },
  { code: PERMISSIONS.SALES_CREATE, name: 'Process Sales', module: 'Sales', description: 'Create new POS and wholesale sales transactions' },
  { code: PERMISSIONS.SALES_DISCOUNT, name: 'Apply Sales Discounts', module: 'Sales', description: 'Apply line or order discounts on sales' },
  { code: PERMISSIONS.SALES_REFUND, name: 'Process Sales Returns', module: 'Sales', description: 'Process customer returns and refunds' },
  { code: PERMISSIONS.SALES_CANCEL, name: 'Cancel Sales', module: 'Sales', description: 'Cancel sales transactions and reverse stock' },
  { code: PERMISSIONS.CUSTOMERS_VIEW, name: 'View Customers', module: 'Customers', description: 'View customer profiles and balances' },
  { code: PERMISSIONS.CUSTOMERS_MANAGE, name: 'Manage Customers', module: 'Customers', description: 'Create and update customers' },
  { code: PERMISSIONS.CUSTOMERS_PAYMENTS, name: 'Record Customer Payments', module: 'Customers', description: 'Collect payments on outstanding customer balances' },
  { code: PERMISSIONS.EXPENSES_VIEW, name: 'View Expenses', module: 'Expenses', description: 'View business expense records' },
  { code: PERMISSIONS.EXPENSES_MANAGE, name: 'Manage Expenses', module: 'Expenses', description: 'Create, edit, and delete business expenses' },
  { code: PERMISSIONS.REPORTS_VIEW, name: 'View Operational Reports', module: 'Reports', description: 'View sales, purchase, and inventory reports' },
  { code: PERMISSIONS.REPORTS_FINANCIAL, name: 'View Financial Reports', module: 'Reports', description: 'View P&L, COGS, gross/net profit, and balances' },
  { code: PERMISSIONS.REPORTS_EXPORT, name: 'Export Reports', module: 'Reports', description: 'Export reports to PDF and Excel' },
  { code: PERMISSIONS.NOTIFICATIONS_VIEW, name: 'View Notifications', module: 'Notifications', description: 'View alerts and notification center' },
  { code: PERMISSIONS.NOTIFICATIONS_MANAGE, name: 'Manage Notifications', module: 'Notifications', description: 'Acknowledge and refresh system alerts' },
  { code: PERMISSIONS.USERS_VIEW, name: 'View Users', module: 'Administration', description: 'View staff accounts' },
  { code: PERMISSIONS.USERS_MANAGE, name: 'Manage Users', module: 'Administration', description: 'Create, edit, deactivate users, and assign roles' },
  { code: PERMISSIONS.ROLES_MANAGE, name: 'Manage Roles & Permissions', module: 'Administration', description: 'Configure role permission assignments' },
  { code: PERMISSIONS.ACTIVITY_LOGS_VIEW, name: 'View Activity Logs', module: 'Administration', description: 'Inspect system audit trails' },
  { code: PERMISSIONS.SETTINGS_VIEW, name: 'View Settings', module: 'Settings', description: 'View business settings' },
  { code: PERMISSIONS.SETTINGS_MANAGE, name: 'Manage Settings', module: 'Settings', description: 'Update business configuration, tax, and thresholds' },
];

export const ROLE_PERMISSION_MAP: Record<string, PermissionCode[]> = {
  [SYSTEM_ROLES.ADMINISTRATOR]: SEED_PERMISSIONS.map((p) => p.code),
  [SYSTEM_ROLES.MANAGER]: [
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.PRODUCTS_VIEW,
    PERMISSIONS.PRODUCTS_MANAGE,
    PERMISSIONS.PRODUCTS_IMPORT_EXPORT,
    PERMISSIONS.CATEGORIES_VIEW,
    PERMISSIONS.CATEGORIES_MANAGE,
    PERMISSIONS.INVENTORY_VIEW,
    PERMISSIONS.INVENTORY_ADJUST,
    PERMISSIONS.BATCHES_VIEW,
    PERMISSIONS.BATCHES_MANAGE,
    PERMISSIONS.SUPPLIERS_VIEW,
    PERMISSIONS.SUPPLIERS_MANAGE,
    PERMISSIONS.PURCHASES_VIEW,
    PERMISSIONS.PURCHASES_MANAGE,
    PERMISSIONS.PURCHASES_RECEIVE,
    PERMISSIONS.PURCHASES_RETURN,
    PERMISSIONS.PURCHASES_PAY,
    PERMISSIONS.SALES_VIEW,
    PERMISSIONS.SALES_CREATE,
    PERMISSIONS.SALES_DISCOUNT,
    PERMISSIONS.SALES_REFUND,
    PERMISSIONS.SALES_CANCEL,
    PERMISSIONS.CUSTOMERS_VIEW,
    PERMISSIONS.CUSTOMERS_MANAGE,
    PERMISSIONS.CUSTOMERS_PAYMENTS,
    PERMISSIONS.EXPENSES_VIEW,
    PERMISSIONS.EXPENSES_MANAGE,
    PERMISSIONS.REPORTS_VIEW,
    PERMISSIONS.REPORTS_EXPORT,
    PERMISSIONS.NOTIFICATIONS_VIEW,
    PERMISSIONS.NOTIFICATIONS_MANAGE,
    PERMISSIONS.SETTINGS_VIEW,
  ],
  [SYSTEM_ROLES.CASHIER]: [
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.PRODUCTS_VIEW,
    PERMISSIONS.CATEGORIES_VIEW,
    PERMISSIONS.SALES_VIEW,
    PERMISSIONS.SALES_CREATE,
    PERMISSIONS.CUSTOMERS_VIEW,
    PERMISSIONS.CUSTOMERS_MANAGE,
    PERMISSIONS.CUSTOMERS_PAYMENTS,
    PERMISSIONS.NOTIFICATIONS_VIEW,
  ],
  [SYSTEM_ROLES.STOREKEEPER]: [
    PERMISSIONS.DASHBOARD_VIEW,
    PERMISSIONS.PRODUCTS_VIEW,
    PERMISSIONS.CATEGORIES_VIEW,
    PERMISSIONS.INVENTORY_VIEW,
    PERMISSIONS.INVENTORY_ADJUST,
    PERMISSIONS.BATCHES_VIEW,
    PERMISSIONS.BATCHES_MANAGE,
    PERMISSIONS.SUPPLIERS_VIEW,
    PERMISSIONS.PURCHASES_VIEW,
    PERMISSIONS.PURCHASES_RECEIVE,
    PERMISSIONS.NOTIFICATIONS_VIEW,
  ],
};

export const ROLE_DESCRIPTIONS: Record<string, string> = {
  [SYSTEM_ROLES.ADMINISTRATOR]: 'Full access to the entire system, users, permissions, financial reports, and settings.',
  [SYSTEM_ROLES.MANAGER]: 'Manage inventory, products, categories, suppliers, purchases, sales, expenses, and operational reports.',
  [SYSTEM_ROLES.CASHIER]: 'Process sales, view available products and sales history, and manage customer transactions.',
  [SYSTEM_ROLES.STOREKEEPER]: 'Manage incoming stock, monitor inventory, record stock adjustments, and monitor expiration dates.',
};

export interface SeedCategoryNode {
  name: string;
  slug: string;
  icon: string;
  description: string;
  children: Array<{ name: string; slug: string; description: string }>;
}

export const SEED_CATEGORIES: SeedCategoryNode[] = [
  {
    name: 'Vegetables',
    slug: 'vegetables',
    icon: 'Carrot',
    description: 'Fresh produce and farm vegetables',
    children: [
      { name: 'Tomatoes', slug: 'vegetables-tomatoes', description: 'Fresh red and plum tomatoes' },
      { name: 'Onions', slug: 'vegetables-onions', description: 'Red and white onions' },
      { name: 'Potatoes', slug: 'vegetables-potatoes', description: 'Fresh cooking potatoes' },
      { name: 'Carrots', slug: 'vegetables-carrots', description: 'Fresh carrots' },
      { name: 'Cabbage', slug: 'vegetables-cabbage', description: 'Green and red cabbage' },
      { name: 'Other vegetables', slug: 'vegetables-other', description: 'Seasonal and other fresh vegetables' },
    ],
  },
  {
    name: 'Grains and Rice',
    slug: 'grains-and-rice',
    icon: 'Wheat',
    description: 'Staple grains, rice, and flour products',
    children: [
      { name: 'Rice', slug: 'grains-rice', description: 'Basmati, parboiled, and white rice' },
      { name: 'Wheat', slug: 'grains-wheat', description: 'Whole and cracked wheat' },
      { name: 'Flour', slug: 'grains-flour', description: 'All-purpose, bread, and teff flour' },
      { name: 'Other grains', slug: 'grains-other', description: 'Lentils, barley, and assorted grains' },
    ],
  },
  {
    name: 'Pasta Products',
    slug: 'pasta-products',
    icon: 'Utensils',
    description: 'Dry pasta and noodle varieties',
    children: [
      { name: 'Macaroni', slug: 'pasta-macaroni', description: 'Elbow and tube macaroni' },
      { name: 'Spaghetti', slug: 'pasta-spaghetti', description: 'Long spaghetti pasta' },
      { name: 'Other pasta products', slug: 'pasta-other', description: 'Fettuccine, penne, and noodles' },
    ],
  },
  {
    name: 'Soft Drinks and Beverages',
    slug: 'soft-drinks-and-beverages',
    icon: 'CupSoda',
    description: 'Carbonated drinks, water, and juices',
    children: [
      { name: 'Coca-Cola', slug: 'beverages-coca-cola', description: 'Coca-Cola soft drinks' },
      { name: 'Pepsi', slug: 'beverages-pepsi', description: 'Pepsi soft drinks' },
      { name: 'Bottled water', slug: 'beverages-bottled-water', description: 'Still and sparkling bottled water' },
      { name: 'Juice', slug: 'beverages-juice', description: 'Packaged fruit juices and nectars' },
      { name: 'Other soft drinks', slug: 'beverages-other', description: 'Energy drinks and assorted beverages' },
    ],
  },
  {
    name: 'Biscuits and Snacks',
    slug: 'biscuits-and-snacks',
    icon: 'Cookie',
    description: 'Packaged biscuits, cookies, and savory snacks',
    children: [
      { name: 'Biscuits', slug: 'snacks-biscuits', description: 'Tea biscuits and cream crackers' },
      { name: 'Cookies', slug: 'snacks-cookies', description: 'Baked cookies and sweet treats' },
      { name: 'Chips', slug: 'snacks-chips', description: 'Potato and corn chips' },
      { name: 'Other snacks', slug: 'snacks-other', description: 'Nuts, wafers, and confectionery' },
    ],
  },
  {
    name: 'Cooking Essentials',
    slug: 'cooking-essentials',
    icon: 'CookingPot',
    description: 'Oils, seasonings, sugar, and kitchen staples',
    children: [
      { name: 'Cooking oil', slug: 'cooking-oil', description: 'Vegetable, sunflower, and olive oils' },
      { name: 'Salt', slug: 'cooking-salt', description: 'Iodized table and sea salt' },
      { name: 'Sugar', slug: 'cooking-sugar', description: 'White and brown sugar' },
      { name: 'Spices', slug: 'cooking-spices', description: 'Whole and ground spices and herbs' },
      { name: 'Other cooking ingredients', slug: 'cooking-other', description: 'Tomato paste, vinegar, and sauces' },
    ],
  },
  {
    name: 'Other Grocery Products',
    slug: 'other-grocery-products',
    icon: 'ShoppingBasket',
    description: 'Household and miscellaneous grocery consumables',
    children: [
      { name: 'Additional products', slug: 'other-additional-products', description: 'General grocery and household essentials' },
    ],
  },
];

export const SEED_UNITS = [
  { name: 'Kilogram', abbreviation: 'kg', unitType: 'weight', isBaseUnit: true },
  { name: 'Gram', abbreviation: 'g', unitType: 'weight', isBaseUnit: true },
  { name: 'Liter', abbreviation: 'L', unitType: 'volume', isBaseUnit: true },
  { name: 'Milliliter', abbreviation: 'ml', unitType: 'volume', isBaseUnit: true },
  { name: 'Piece', abbreviation: 'pcs', unitType: 'count', isBaseUnit: true },
  { name: 'Packet', abbreviation: 'pkt', unitType: 'packaging', isBaseUnit: false },
  { name: 'Box', abbreviation: 'box', unitType: 'packaging', isBaseUnit: false },
  { name: 'Carton', abbreviation: 'ctn', unitType: 'packaging', isBaseUnit: false },
  { name: 'Bag', abbreviation: 'bag', unitType: 'packaging', isBaseUnit: false },
  { name: 'Bottle', abbreviation: 'btl', unitType: 'packaging', isBaseUnit: true },
];

export const SEED_GLOBAL_CONVERSIONS = [
  { fromAbbr: 'kg', toAbbr: 'g', factor: '1000.000000' },
  { fromAbbr: 'g', toAbbr: 'kg', factor: '0.001000' },
  { fromAbbr: 'L', toAbbr: 'ml', factor: '1000.000000' },
  { fromAbbr: 'ml', toAbbr: 'L', factor: '0.001000' },
];

export const SEED_EXPENSE_CATEGORIES = [
  { name: 'Rent', description: 'Store and warehouse rental costs' },
  { name: 'Electricity', description: 'Electric utility and refrigeration power bills' },
  { name: 'Transportation', description: 'Delivery, fuel, and logistics expenses' },
  { name: 'Employee salaries', description: 'Staff payroll and wages' },
  { name: 'Maintenance', description: 'Equipment, shelving, and facility upkeep' },
  { name: 'Other expenses', description: 'Miscellaneous operational expenditures' },
];
