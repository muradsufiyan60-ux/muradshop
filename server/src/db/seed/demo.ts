import { eq, sql } from 'drizzle-orm';
import { db, closeDatabase } from '../index';
import {
  categories,
  customers,
  expenseCategories,
  expenses,
  productUnits,
  products,
  purchaseItems,
  purchasePayments,
  purchases,
  roles,
  saleItems,
  salePayments,
  sales,
  stockBatches,
  stockMovements,
  suppliers,
  unitConversions,
  users,
} from '../schema/index';
import { seedReferenceData, seedAdminFromEnv } from './index';
import { syncSystemNotifications } from '../../modules/notifications/notifications.service';
import { SYSTEM_ROLES } from '../../config/constants';

function daysAgoDate(days: number): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d;
}

function dateStrOffset(daysOffset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export async function runDemoSeed(): Promise<void> {
  await db.transaction(async (tx) => {
    await seedReferenceData(tx);
    await seedAdminFromEnv(tx);
  });

  const [existingDemo] = await db
    .select({ id: products.id })
    .from(products)
    .where(sql`${products.sku} LIKE 'MS-%'`)
    .limit(1);

  if (existingDemo) {
    console.log('Demo grocery dataset already exists. Skipping demo seed.');
    return;
  }

  const [adminRole] = await db
    .select()
    .from(roles)
    .where(eq(roles.name, SYSTEM_ROLES.ADMINISTRATOR))
    .limit(1);

  const [adminUser] = await db
    .select()
    .from(users)
    .where(eq(users.roleId, adminRole.id))
    .limit(1);

  if (!adminUser) {
    throw new Error('Administrator user not found.');
  }

  const allCats = await db.select().from(categories);
  const catBySlug = new Map(allCats.map((c) => [c.slug, c.id]));

  const allUnits = await db.select().from(productUnits);
  const unitByAbbr = new Map(allUnits.map((u) => [u.abbreviation, u.id]));

  const allExpCats = await db.select().from(expenseCategories);
  const expCatByName = new Map(allExpCats.map((c) => [c.name, c.id]));

  const kgId = unitByAbbr.get('kg')!;
  const ltrId = unitByAbbr.get('L')!;
  const pcsId = unitByAbbr.get('pcs')!;
  const pktId = unitByAbbr.get('pkt')!;
  const btlId = unitByAbbr.get('btl')!;
  const ctnId = unitByAbbr.get('ctn')!;
  const bagId = unitByAbbr.get('bag')!;
  const boxId = unitByAbbr.get('box')!;

  await db.transaction(async (tx) => {
    // 1. Suppliers
    const insertedSuppliers = await tx
      .insert(suppliers)
      .values([
        {
          name: 'Addis Fresh Produce PLC',
          contactPerson: 'Mekonnen Tadesse',
          phone: '+251911204455',
          email: 'orders@addisfresh.et',
          address: 'Atkilt Tera, Addis Ababa',
          businessDescription: 'Farm-fresh tomatoes, onions, potatoes, and seasonal produce',
          outstandingBalance: '14500.00',
          status: 'active',
        },
        {
          name: 'Sheba Grain & Flour Mills',
          contactPerson: 'Hanna Kebede',
          phone: '+251912789012',
          email: 'sales@shebamills.et',
          address: 'Akaki Kaliti Industrial Zone',
          businessDescription: 'Rice, teff flour, pasta, sugar, and wholesale grains',
          outstandingBalance: '0.00',
          status: 'active',
        },
        {
          name: 'Ethio Beverage & Snack Dist.',
          contactPerson: 'Dawit Girma',
          phone: '+251913456789',
          email: 'supply@ethiobev.et',
          address: 'Bole Bulbula, Addis Ababa',
          businessDescription: 'Soft drinks, bottled water, juices, biscuits, and cooking oils',
          outstandingBalance: '8200.00',
          status: 'active',
        },
      ])
      .returning();

    const [supProduce, supGrains, supBev] = insertedSuppliers;

    // 2. Regular Customers
    const insertedCustomers = await tx
      .insert(customers)
      .values([
        {
          fullName: 'Selam Mini Supermarket',
          phone: '+251911554433',
          email: 'selam.market@gmail.com',
          address: 'Bole Medhanialem',
          customerType: 'regular',
          outstandingBalance: '6400.00',
          isActive: true,
        },
        {
          fullName: 'Bole Cafe & Bistro',
          phone: '+251922667788',
          email: 'kitchen@bolecafe.et',
          address: 'Cameroon Street, Bole',
          customerType: 'regular',
          outstandingBalance: '2850.00',
          isActive: true,
        },
        {
          fullName: 'Habesha Family Mart',
          phone: '+251933112233',
          address: 'CMC Michael',
          customerType: 'regular',
          outstandingBalance: '0.00',
          isActive: true,
        },
        {
          fullName: 'Abebe Bikila',
          phone: '+251944889900',
          address: 'Kazanchis',
          customerType: 'regular',
          outstandingBalance: '0.00',
          isActive: true,
        },
      ])
      .returning();

    const [custSelam, custCafe, custHabesha, custAbebe] = insertedCustomers;
    const [walkInCustomer] = await tx
      .select()
      .from(customers)
      .where(eq(customers.customerType, 'walk_in'))
      .limit(1);

    // 3. 18 Grocery Products across all 7 categories
    const catalogSpecs = [
      {
        name: 'Fresh Red Tomatoes',
        sku: 'MS-VEG-001',
        cat: 'vegetables-tomatoes',
        sup: supProduce.id,
        unit: kgId,
        cost: 42,
        price: 65,
        stock: 38,
        min: 15,
        trackExp: true,
        expOffset: 5,
      },
      {
        name: 'Red Onions (Adama)',
        sku: 'MS-VEG-002',
        cat: 'vegetables-onions',
        sup: supProduce.id,
        unit: kgId,
        cost: 58,
        price: 82,
        stock: 110,
        min: 25,
        trackExp: true,
        expOffset: 18,
      },
      {
        name: 'Cooking Potatoes',
        sku: 'MS-VEG-003',
        cat: 'vegetables-potatoes',
        sup: supProduce.id,
        unit: kgId,
        cost: 34,
        price: 52,
        stock: 12,
        min: 20, // Low stock!
        trackExp: true,
        expOffset: 24,
      },
      {
        name: 'Basmati Rice (Loose)',
        sku: 'MS-GRN-001',
        cat: 'grains-rice',
        sup: supGrains.id,
        unit: kgId,
        cost: 125,
        price: 165,
        stock: 240,
        min: 40,
        trackExp: true,
        expOffset: 240,
      },
      {
        name: 'White Teff Flour',
        sku: 'MS-GRN-002',
        cat: 'grains-flour',
        sup: supGrains.id,
        unit: kgId,
        cost: 110,
        price: 145,
        stock: 180,
        min: 35,
        trackExp: true,
        expOffset: 150,
      },
      {
        name: 'All-Purpose Wheat Flour',
        sku: 'MS-GRN-003',
        cat: 'grains-flour',
        sup: supGrains.id,
        unit: kgId,
        cost: 76,
        price: 102,
        stock: 150,
        min: 30,
        trackExp: true,
        expOffset: 120,
      },
      {
        name: 'Long Spaghetti 500g',
        sku: 'MS-PST-001',
        cat: 'pasta-spaghetti',
        sup: supGrains.id,
        unit: pktId,
        cost: 54,
        price: 75,
        stock: 140,
        min: 25,
        trackExp: true,
        expOffset: 200,
      },
      {
        name: 'Elbow Macaroni 500g',
        sku: 'MS-PST-002',
        cat: 'pasta-macaroni',
        sup: supGrains.id,
        unit: pktId,
        cost: 52,
        price: 72,
        stock: 18,
        min: 24, // Low stock!
        trackExp: true,
        expOffset: 180,
      },
      {
        name: 'Coca-Cola 330ml',
        sku: 'MS-BEV-001',
        cat: 'beverages-coca-cola',
        sup: supBev.id,
        unit: btlId,
        cost: 28,
        price: 42,
        stock: 288,
        min: 48,
        trackExp: true,
        expOffset: 95,
      },
      {
        name: 'Pepsi 330ml',
        sku: 'MS-BEV-002',
        cat: 'beverages-pepsi',
        sup: supBev.id,
        unit: btlId,
        cost: 27,
        price: 40,
        stock: 192,
        min: 48,
        trackExp: true,
        expOffset: 85,
      },
      {
        name: 'Highland Spring Water 1L',
        sku: 'MS-BEV-003',
        cat: 'beverages-bottled-water',
        sup: supBev.id,
        unit: btlId,
        cost: 16,
        price: 26,
        stock: 320,
        min: 60,
        trackExp: true,
        expOffset: 300,
      },
      {
        name: 'Tropical Mango Juice 1L',
        sku: 'MS-BEV-004',
        cat: 'beverages-juice',
        sup: supBev.id,
        unit: btlId,
        cost: 95,
        price: 135,
        stock: 46,
        min: 15,
        trackExp: true,
        expOffset: 4, // Expiring within 7 days!
      },
      {
        name: 'Tea Digestive Biscuits',
        sku: 'MS-SNK-001',
        cat: 'snacks-biscuits',
        sup: supBev.id,
        unit: pktId,
        cost: 35,
        price: 52,
        stock: 96,
        min: 20,
        trackExp: true,
        expOffset: 50,
      },
      {
        name: 'Choco Chip Cookies',
        sku: 'MS-SNK-002',
        cat: 'snacks-cookies',
        sup: supBev.id,
        unit: pktId,
        cost: 48,
        price: 70,
        stock: 0,
        min: 15, // Out of stock!
        trackExp: true,
        expOffset: 45,
      },
      {
        name: 'Sunflower Cooking Oil',
        sku: 'MS-OIL-001',
        cat: 'cooking-oil',
        sup: supBev.id,
        unit: ltrId,
        cost: 235,
        price: 295,
        stock: 135,
        min: 30,
        trackExp: true,
        expOffset: 270,
      },
      {
        name: 'Refined White Sugar',
        sku: 'MS-OIL-002',
        cat: 'cooking-sugar',
        sup: supGrains.id,
        unit: kgId,
        cost: 98,
        price: 130,
        stock: 165,
        min: 30,
        trackExp: true,
        expOffset: 365,
      },
      {
        name: 'Iodized Table Salt 1kg',
        sku: 'MS-OIL-003',
        cat: 'cooking-salt',
        sup: supGrains.id,
        unit: pktId,
        cost: 22,
        price: 35,
        stock: 110,
        min: 20,
        trackExp: false,
        expOffset: null as number | null,
      },
      {
        name: 'Ethiopian Berbere Spice 500g',
        sku: 'MS-OTH-001',
        cat: 'cooking-spices',
        sup: supProduce.id,
        unit: pcsId,
        cost: 195,
        price: 275,
        stock: 42,
        min: 10,
        trackExp: true,
        expOffset: 110,
      },
    ];

    const createdProducts: Array<{
      id: number;
      name: string;
      sku: string;
      unitId: number;
      cost: number;
      price: number;
      stock: number;
      batchId: number | null;
    }> = [];

    for (const spec of catalogSpecs) {
      const catId = catBySlug.get(spec.cat) ?? allCats[0].id;
      const [prod] = await tx
        .insert(products)
        .values({
          name: spec.name,
          sku: spec.sku,
          categoryId: catId,
          supplierId: spec.sup,
          baseUnitId: spec.unit,
          purchasePrice: spec.cost.toFixed(2),
          sellingPrice: spec.price.toFixed(2),
          currentStock: spec.stock.toFixed(3),
          minStockLevel: spec.min.toFixed(3),
          trackExpiration: spec.trackExp,
          status: 'active',
        })
        .returning();

      // Add packaging conversions for beverages, snacks, pasta, and grains
      if (spec.unit === btlId) {
        await tx.insert(unitConversions).values({
          productId: prod.id,
          fromUnitId: ctnId,
          toUnitId: btlId,
          conversionFactor: '24.000000',
        });
      } else if (spec.unit === kgId) {
        await tx.insert(unitConversions).values({
          productId: prod.id,
          fromUnitId: bagId,
          toUnitId: kgId,
          conversionFactor: '50.000000',
        });
      } else if (spec.unit === pktId) {
        await tx.insert(unitConversions).values({
          productId: prod.id,
          fromUnitId: boxId,
          toUnitId: pktId,
          conversionFactor: '12.000000',
        });
      }

      let batchId: number | null = null;
      if (spec.stock > 0) {
        const activeBatchQty = spec.sku === 'MS-VEG-001' ? spec.stock - 4 : spec.stock;
        const [batch] = await tx
          .insert(stockBatches)
          .values({
            batchNumber: `BATCH-${spec.sku}`,
            productId: prod.id,
            supplierId: spec.sup,
            quantityReceived: activeBatchQty.toFixed(3),
            quantityRemaining: activeBatchQty.toFixed(3),
            unitCost: spec.cost.toFixed(2),
            purchaseDate: dateStrOffset(-15),
            expirationDate: spec.expOffset !== null ? dateStrOffset(spec.expOffset) : null,
            status: 'active',
          })
          .returning();
        batchId = batch.id;

        await tx.insert(stockMovements).values({
          productId: prod.id,
          batchId: batch.id,
          movementType: 'purchase_receipt',
          quantity: spec.stock.toFixed(3),
          previousStock: '0.000',
          newStock: spec.stock.toFixed(3),
          referenceType: 'initial_seed',
          referenceCode: `INIT-${spec.sku}`,
          userId: adminUser.id,
          reason: 'Opening store inventory',
          createdAt: daysAgoDate(15),
        });
      }

      createdProducts.push({
        id: prod.id,
        name: prod.name,
        sku: prod.sku,
        unitId: spec.unit,
        cost: spec.cost,
        price: spec.price,
        stock: spec.stock,
        batchId,
      });
    }

    // Add 1 expired batch for Fresh Red Tomatoes so expiry monitor shows expired alert clearly
    const tomato = createdProducts[0];
    await tx.insert(stockBatches).values({
      batchNumber: 'BATCH-EXP-TOMATO',
      productId: tomato.id,
      supplierId: supProduce.id,
      quantityReceived: '4.000',
      quantityRemaining: '4.000',
      unitCost: '42.00',
      purchaseDate: dateStrOffset(-14),
      expirationDate: dateStrOffset(-2),
      status: 'active',
    });

    // 4. Historical Purchases across recent months (so Monthly Trajectory & Purchase Trends look rich)
    const purchaseSeeds = [
      { daysAgo: 150, sup: supGrains.id, total: 48500, paid: 48500, status: 'received' as const },
      { daysAgo: 120, sup: supBev.id, total: 36400, paid: 36400, status: 'received' as const },
      { daysAgo: 90, sup: supProduce.id, total: 24200, paid: 24200, status: 'received' as const },
      { daysAgo: 60, sup: supGrains.id, total: 54000, paid: 54000, status: 'received' as const },
      { daysAgo: 30, sup: supBev.id, total: 41200, paid: 33000, status: 'received' as const },
      { daysAgo: 10, sup: supProduce.id, total: 28500, paid: 14000, status: 'partially_received' as const },
      { daysAgo: 2, sup: supGrains.id, total: 31800, paid: 31800, status: 'received' as const },
    ];

    for (let i = 0; i < purchaseSeeds.length; i++) {
      const ps = purchaseSeeds[i];
      const dt = daysAgoDate(ps.daysAgo);
      const poNo = `PO-DEMO-${String(i + 1).padStart(4, '0')}`;
      const bal = ps.total - ps.paid;
      const [po] = await tx
        .insert(purchases)
        .values({
          purchaseNumber: poNo,
          supplierId: ps.sup,
          userId: adminUser.id,
          status: ps.status,
          orderDate: dt,
          receivedDate: dt,
          subtotal: ps.total.toFixed(2),
          discountAmount: '0.00',
          additionalCosts: '0.00',
          totalCost: ps.total.toFixed(2),
          paidAmount: ps.paid.toFixed(2),
          balanceDue: bal.toFixed(2),
          notes: 'Wholesale grocery replenishment',
        })
        .returning();

      const pTarget = createdProducts[(i * 2) % createdProducts.length];
      await tx.insert(purchaseItems).values({
        purchaseId: po.id,
        productId: pTarget.id,
        unitId: pTarget.unitId,
        quantityOrdered: '100.000',
        quantityReceived: ps.status === 'received' ? '100.000' : '50.000',
        quantityReturned: '0.000',
        baseMultiplier: '1.000000',
        unitPurchasePrice: (ps.total / 100).toFixed(2),
        lineTotal: ps.total.toFixed(2),
      });

      if (ps.paid > 0) {
        await tx.insert(purchasePayments).values({
          purchaseId: po.id,
          supplierId: ps.sup,
          userId: adminUser.id,
          amount: ps.paid.toFixed(2),
          paymentMethod: i % 2 === 0 ? 'Bank Transfer' : 'Cash',
          paymentDate: dt,
        });
      }
    }

    // 5. Realistic Sales across the past 6 months + continuous last 14 days (including today!)
    const paymentChannels = ['Cash', 'Mobile Money', 'Bank Transfer'];
    const customerList = [
      walkInCustomer?.id ?? custSelam.id,
      custSelam.id,
      custCafe.id,
      custHabesha.id,
      custAbebe.id,
    ];

    const salesSchedule: Array<{
      daysAgo: number;
      customerIdx: number;
      channelIdx: number;
      lineSpecs: Array<{ prodIdx: number; qty: number }>;
      unpaidAmt?: number;
    }> = [
      // Past months for 12-month trajectory
      { daysAgo: 155, customerIdx: 1, channelIdx: 2, lineSpecs: [{ prodIdx: 3, qty: 90 }, { prodIdx: 14, qty: 40 }] },
      { daysAgo: 140, customerIdx: 0, channelIdx: 0, lineSpecs: [{ prodIdx: 4, qty: 80 }, { prodIdx: 8, qty: 120 }] },
      { daysAgo: 122, customerIdx: 2, channelIdx: 1, lineSpecs: [{ prodIdx: 5, qty: 110 }, { prodIdx: 6, qty: 90 }] },
      { daysAgo: 95, customerIdx: 1, channelIdx: 2, lineSpecs: [{ prodIdx: 14, qty: 55 }, { prodIdx: 15, qty: 75 }] },
      { daysAgo: 68, customerIdx: 3, channelIdx: 0, lineSpecs: [{ prodIdx: 3, qty: 120 }, { prodIdx: 9, qty: 150 }] },
      { daysAgo: 42, customerIdx: 2, channelIdx: 1, lineSpecs: [{ prodIdx: 1, qty: 95 }, { prodIdx: 17, qty: 45 }] },
      // Last 14 days daily curve
      { daysAgo: 13, customerIdx: 0, channelIdx: 0, lineSpecs: [{ prodIdx: 0, qty: 14 }, { prodIdx: 8, qty: 36 }] },
      { daysAgo: 12, customerIdx: 1, channelIdx: 1, lineSpecs: [{ prodIdx: 3, qty: 30 }, { prodIdx: 14, qty: 15 }] },
      { daysAgo: 11, customerIdx: 0, channelIdx: 0, lineSpecs: [{ prodIdx: 1, qty: 24 }, { prodIdx: 6, qty: 30 }] },
      { daysAgo: 10, customerIdx: 2, channelIdx: 2, lineSpecs: [{ prodIdx: 4, qty: 35 }, { prodIdx: 15, qty: 28 }] },
      { daysAgo: 9, customerIdx: 0, channelIdx: 0, lineSpecs: [{ prodIdx: 10, qty: 60 }, { prodIdx: 12, qty: 25 }] },
      { daysAgo: 8, customerIdx: 3, channelIdx: 1, lineSpecs: [{ prodIdx: 3, qty: 42 }, { prodIdx: 11, qty: 18 }] },
      { daysAgo: 7, customerIdx: 1, channelIdx: 2, lineSpecs: [{ prodIdx: 14, qty: 24 }, { prodIdx: 5, qty: 45 }], unpaidAmt: 6400 },
      { daysAgo: 6, customerIdx: 0, channelIdx: 0, lineSpecs: [{ prodIdx: 0, qty: 18 }, { prodIdx: 8, qty: 48 }] },
      { daysAgo: 5, customerIdx: 4, channelIdx: 1, lineSpecs: [{ prodIdx: 17, qty: 14 }, { prodIdx: 15, qty: 22 }] },
      { daysAgo: 4, customerIdx: 2, channelIdx: 2, lineSpecs: [{ prodIdx: 1, qty: 30 }, { prodIdx: 14, qty: 16 }], unpaidAmt: 2850 },
      { daysAgo: 3, customerIdx: 0, channelIdx: 0, lineSpecs: [{ prodIdx: 3, qty: 28 }, { prodIdx: 9, qty: 40 }] },
      { daysAgo: 2, customerIdx: 3, channelIdx: 1, lineSpecs: [{ prodIdx: 4, qty: 26 }, { prodIdx: 6, qty: 32 }] },
      { daysAgo: 1, customerIdx: 0, channelIdx: 0, lineSpecs: [{ prodIdx: 14, qty: 20 }, { prodIdx: 8, qty: 60 }] },
      // Today's sales (2 invoices)
      { daysAgo: 0, customerIdx: 0, channelIdx: 0, lineSpecs: [{ prodIdx: 3, qty: 15 }, { prodIdx: 0, qty: 10 }, { prodIdx: 8, qty: 24 }] },
      { daysAgo: 0, customerIdx: 3, channelIdx: 1, lineSpecs: [{ prodIdx: 14, qty: 12 }, { prodIdx: 15, qty: 18 }, { prodIdx: 17, qty: 6 }] },
    ];

    for (let i = 0; i < salesSchedule.length; i++) {
      const sSpec = salesSchedule[i];
      const dt = daysAgoDate(sSpec.daysAgo);
      const invNo = `INV-DEMO-${String(i + 1).padStart(4, '0')}`;

      let subtotalNum = 0;
      let totalCostNum = 0;

      const linePayloads = sSpec.lineSpecs.map((ls) => {
        const prod = createdProducts[ls.prodIdx];
        const lineTotal = ls.qty * prod.price;
        const lineCost = ls.qty * prod.cost;
        subtotalNum += lineTotal;
        totalCostNum += lineCost;
        return {
          productId: prod.id,
          unitId: prod.unitId,
          batchId: prod.batchId,
          quantity: ls.qty.toFixed(3),
          baseQuantity: ls.qty.toFixed(3),
          quantityReturned: '0.000',
          unitPrice: prod.price.toFixed(2),
          unitCost: prod.cost.toFixed(2),
          discountAmount: '0.00',
          lineTotal: lineTotal.toFixed(2),
          lineProfit: (lineTotal - lineCost).toFixed(2),
        };
      });

      const balanceDue = Math.min(subtotalNum, sSpec.unpaidAmt ?? 0);
      const paidAmount = subtotalNum - balanceDue;
      const grossProfit = subtotalNum - totalCostNum;
      const custId = customerList[sSpec.customerIdx];
      const method = paymentChannels[sSpec.channelIdx];

      const [sale] = await tx
        .insert(sales)
        .values({
          invoiceNumber: invNo,
          customerId: custId,
          userId: adminUser.id,
          status: balanceDue > 0 ? 'partially_paid' : 'completed',
          saleDate: dt,
          subtotal: subtotalNum.toFixed(2),
          discountAmount: '0.00',
          taxAmount: '0.00',
          totalAmount: subtotalNum.toFixed(2),
          paidAmount: paidAmount.toFixed(2),
          balanceDue: balanceDue.toFixed(2),
          totalCost: totalCostNum.toFixed(2),
          grossProfit: grossProfit.toFixed(2),
          paymentMethod: method,
          notes: 'Seeded grocery sale',
        })
        .returning();

      await tx.insert(saleItems).values(linePayloads.map((lp) => ({ saleId: sale.id, ...lp })));

      if (paidAmount > 0) {
        await tx.insert(salePayments).values({
          saleId: sale.id,
          customerId: custId,
          userId: adminUser.id,
          amount: paidAmount.toFixed(2),
          paymentMethod: method,
          paymentDate: dt,
        });
      }
    }

    // 6. Operating Expenses across recent months & days
    const expenseSeeds = [
      { cat: 'Rent', desc: 'Monthly shop & warehouse rent', amt: 18500, daysAgo: 145, method: 'Bank Transfer' },
      { cat: 'Employee salaries', desc: 'Monthly staff payroll', amt: 22000, daysAgo: 140, method: 'Bank Transfer' },
      { cat: 'Rent', desc: 'Monthly shop & warehouse rent', amt: 18500, daysAgo: 115, method: 'Bank Transfer' },
      { cat: 'Electricity', desc: 'Cold storage & lighting utility bill', amt: 3200, daysAgo: 105, method: 'Mobile Money' },
      { cat: 'Rent', desc: 'Monthly shop & warehouse rent', amt: 18500, daysAgo: 85, method: 'Bank Transfer' },
      { cat: 'Transportation', desc: 'Produce truck delivery & unloading', amt: 4100, daysAgo: 72, method: 'Cash' },
      { cat: 'Rent', desc: 'Monthly shop & warehouse rent', amt: 18500, daysAgo: 55, method: 'Bank Transfer' },
      { cat: 'Employee salaries', desc: 'Monthly staff payroll', amt: 22000, daysAgo: 48, method: 'Bank Transfer' },
      { cat: 'Maintenance', desc: 'Display shelving & scale calibration', amt: 2450, daysAgo: 25, method: 'Cash' },
      { cat: 'Electricity', desc: 'Refrigeration & POS utility bill', amt: 3450, daysAgo: 11, method: 'Mobile Money' },
      { cat: 'Transportation', desc: 'Wholesale delivery logistics', amt: 1800, daysAgo: 6, method: 'Cash' },
      { cat: 'Other expenses', desc: 'Packaging bags & thermal receipt rolls', amt: 950, daysAgo: 2, method: 'Cash' },
      { cat: 'Transportation', desc: 'Morning fresh vegetable transport', amt: 650, daysAgo: 0, method: 'Cash' },
    ];

    for (const es of expenseSeeds) {
      const catId = expCatByName.get(es.cat) ?? allExpCats[0].id;
      await tx.insert(expenses).values({
        expenseCategoryId: catId,
        description: es.desc,
        amount: es.amt.toFixed(2),
        paymentMethod: es.method,
        expenseDate: dateStrOffset(-es.daysAgo),
        recordedById: adminUser.id,
      });
    }
  });

  await syncSystemNotifications();
  console.log('Seeded realistic Murad Shop grocery demo dataset successfully.');
}

if (require.main === module) {
  runDemoSeed()
    .then(async () => {
      await closeDatabase();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Demo seed failed:', err);
      await closeDatabase();
      process.exit(1);
    });
}
