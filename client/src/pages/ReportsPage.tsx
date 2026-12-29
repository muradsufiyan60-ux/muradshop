import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { reportService } from '@/services/financeService';
import { categoryService, productService } from '@/services/inventoryService';
import { useAuth } from '@/hooks/useAuth';
import { useFormatters } from '@/hooks/useFormatters';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';

export function ReportsPage() {
  const { hasPermission } = useAuth();
  const { currency, formatCurrency, formatDate, formatQuantity } = useFormatters();
  const canFinancial = hasPermission('reports:financial');
  const canExport = hasPermission('reports:export');

  const [tab, setTab] = useState<'sales' | 'purchases' | 'inventory' | 'financial'>('sales');
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('daily');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 29);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [categoryId, setCategoryId] = useState('all');
  const [productId, setProductId] = useState('all');

  const filterParams = {
    startDate,
    endDate,
    granularity,
    categoryId: categoryId !== 'all' ? categoryId : undefined,
    productId: productId !== 'all' ? productId : undefined,
  };

  const { data: categories = [] } = useQuery({
    queryKey: ['categories', 'active'],
    queryFn: () => categoryService.list({ status: 'active' }),
  });

  const { data: productsRes } = useQuery({
    queryKey: ['products', 'report-filter'],
    queryFn: () => productService.list({ limit: 100 }),
  });

  const { data: salesData, isLoading: salesLoading } = useQuery({
    queryKey: ['reports', 'sales', filterParams],
    queryFn: () => reportService.sales(filterParams),
    enabled: tab === 'sales',
  });

  const { data: purchaseData, isLoading: purLoading } = useQuery({
    queryKey: ['reports', 'purchases', filterParams],
    queryFn: () => reportService.purchases(filterParams),
    enabled: tab === 'purchases',
  });

  const { data: inventoryData, isLoading: invLoading } = useQuery({
    queryKey: ['reports', 'inventory', filterParams],
    queryFn: () => reportService.inventory(filterParams),
    enabled: tab === 'inventory',
  });

  const { data: financialData, isLoading: finLoading } = useQuery({
    queryKey: ['reports', 'financial', filterParams],
    queryFn: () => reportService.financial(filterParams),
    enabled: tab === 'financial' && canFinancial,
  });

  const getExportTable = (): { title: string; headers: string[]; rows: (string | number)[][] } => {
    if (tab === 'sales' && salesData) {
      return {
        title: 'Sales by Product Report',
        headers: ['Product', 'SKU', 'Qty Sold', `Revenue (${currency})`, `Gross Profit (${currency})`],
        rows: salesData.byProduct.map((r) => [
          r.productName,
          r.sku,
          `${r.quantitySold} ${r.unitAbbr}`,
          r.revenue,
          r.profit,
        ]),
      };
    }
    if (tab === 'purchases' && purchaseData) {
      return {
        title: 'Supplier Purchase Summary',
        headers: [
          'Supplier',
          'Orders',
          `Total Purchased (${currency})`,
          `Paid (${currency})`,
          `Outstanding Balance (${currency})`,
        ],
        rows: purchaseData.bySupplier.map((s) => [
          s.supplierName,
          s.orderCount,
          s.totalPurchased,
          s.totalPaid,
          s.outstandingBalance,
        ]),
      };
    }
    if (tab === 'inventory' && inventoryData) {
      return {
        title: 'Inventory Valuation Report',
        headers: [
          'Product',
          'SKU',
          'Category',
          'On Hand',
          `Cost Valuation (${currency})`,
          `Retail Valuation (${currency})`,
        ],
        rows: inventoryData.currentStock.map((p) => [
          p.name,
          p.sku,
          p.categoryName,
          `${p.currentStock} ${p.unitAbbr}`,
          p.stockValuation,
          p.retailValuation,
        ]),
      };
    }
    if (tab === 'financial' && financialData) {
      const st = financialData.statement;
      return {
        title: 'Income Statement & Balances',
        headers: ['Line Item', `Amount (${currency})`],
        rows: [
          ['Net Sales Revenue', st.revenue],
          ['Cost of Goods Sold (COGS)', st.cogs],
          ['Gross Profit', st.grossProfit],
          ['Operating Expenses', st.operatingExpenses],
          ['Net Operating Profit', st.netOperatingProfit],
          ['Customer Receivables', st.totalCustomerReceivables],
          ['Supplier Payables', st.totalSupplierPayables],
        ],
      };
    }
    return { title: 'Murad Shop Report', headers: [], rows: [] };
  };

  const handleExportPdf = () => {
    const { title, headers, rows } = getExportTable();
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text('Murad Shop', 14, 16);
    doc.setFontSize(11);
    doc.text(`${title} (${startDate} to ${endDate})`, 14, 24);
    autoTable(doc, {
      startY: 30,
      head: [headers],
      body: rows,
      headStyles: { fillColor: [4, 120, 87] },
    });
    doc.save(`murad-shop-${tab}-report-${endDate}.pdf`);
  };

  const handleExportExcel = () => {
    const { title, headers, rows } = getExportTable();
    const ws = XLSX.utils.aoa_to_sheet([
      [title],
      [`Period: ${startDate} to ${endDate}`],
      [],
      headers,
      ...rows,
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tab.toUpperCase());
    XLSX.writeFile(wb, `murad-shop-${tab}-report-${endDate}.xlsx`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial &amp; Operational Reports"
        description="Comprehensive sales, purchase, inventory valuation, and profit &amp; loss statements with PDF &amp; Excel exports."
        actions={
          <div className="no-print flex flex-wrap gap-2">
            {canExport ? (
              <>
                <Button variant="outline" onClick={handleExportPdf}>
                  <Download className="h-4 w-4" />
                  Export PDF
                </Button>
                <Button variant="outline" onClick={handleExportExcel}>
                  <FileSpreadsheet className="h-4 w-4" />
                  Export Excel
                </Button>
              </>
            ) : null}
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print
            </Button>
          </div>
        }
      />

      {/* Shared Report Filters */}
      <div className="no-print flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
        <Input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="w-[150px]"
        />
        <Input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="w-[150px]"
        />
        <Select value={granularity} onValueChange={(v) => setGranularity(v as typeof granularity)}>
          <SelectTrigger className="w-[130px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="daily">Daily</SelectItem>
            <SelectItem value="weekly">Weekly</SelectItem>
            <SelectItem value="monthly">Monthly</SelectItem>
            <SelectItem value="yearly">Yearly</SelectItem>
          </SelectContent>
        </Select>
        <Select value={categoryId} onValueChange={setCategoryId}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="All Categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={String(c.id)}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={productId} onValueChange={setProductId}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="All Products" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Products</SelectItem>
            {(productsRes?.data ?? []).map((p) => (
              <SelectItem key={p.id} value={String(p.id)}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList className="no-print">
          <TabsTrigger value="sales">Sales Reports</TabsTrigger>
          <TabsTrigger value="purchases">Purchase Reports</TabsTrigger>
          <TabsTrigger value="inventory">Inventory Reports</TabsTrigger>
          {canFinancial ? (
            <TabsTrigger value="financial">Financial Statement (P&amp;L)</TabsTrigger>
          ) : null}
        </TabsList>

        <TabsContent value="sales" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Sales by Period ({granularity})</CardTitle>
            </CardHeader>
            <CardContent>
              {salesLoading ? (
                <Skeleton className="h-32 w-full" />
              ) : !(salesData?.periodSeries ?? []).length ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No sales activity in the selected filter window.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Period</TableHead>
                      <TableHead>Orders</TableHead>
                      <TableHead>Net Revenue</TableHead>
                      <TableHead>COGS</TableHead>
                      <TableHead>Gross Profit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(salesData?.periodSeries ?? []).map((row) => (
                      <TableRow key={row.period}>
                        <TableCell>{row.period}</TableCell>
                        <TableCell className="tabular-nums">{row.transactions}</TableCell>
                        <TableCell className="tabular-nums">{formatCurrency(row.revenue)}</TableCell>
                        <TableCell className="tabular-nums">{formatCurrency(row.cogs)}</TableCell>
                        <TableCell className="tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(row.gross_profit)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Sales by Product</CardTitle>
              </CardHeader>
              <CardContent>
                {salesLoading ? (
                  <Skeleton className="h-32 w-full" />
                ) : !(salesData?.byProduct ?? []).length ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No product sales recorded in this range.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead>Qty Sold</TableHead>
                        <TableHead>Revenue</TableHead>
                        <TableHead>Profit</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(salesData?.byProduct ?? []).map((p) => (
                        <TableRow key={p.productId}>
                          <TableCell className="font-medium">{p.productName}</TableCell>
                          <TableCell className="tabular-nums">
                            {formatQuantity(p.quantitySold)} {p.unitAbbr}
                          </TableCell>
                          <TableCell className="tabular-nums">{formatCurrency(p.revenue)}</TableCell>
                          <TableCell className="tabular-nums">{formatCurrency(p.profit)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Sales by Cashier &amp; Category</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Cashier</TableHead>
                      <TableHead>Orders</TableHead>
                      <TableHead>Total Sales</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(salesData?.byCashier ?? []).map((c) => (
                      <TableRow key={c.userId}>
                        <TableCell className="font-medium">{c.cashierName}</TableCell>
                        <TableCell className="tabular-nums">{c.transactions}</TableCell>
                        <TableCell className="tabular-nums">{formatCurrency(c.totalSales)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead>Revenue</TableHead>
                      <TableHead>Profit</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(salesData?.byCategory ?? []).map((c) => (
                      <TableRow key={c.categoryId}>
                        <TableCell className="font-medium">{c.categoryName}</TableCell>
                        <TableCell className="tabular-nums">{formatCurrency(c.revenue)}</TableCell>
                        <TableCell className="tabular-nums">{formatCurrency(c.profit)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="purchases" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Supplier Purchases &amp; Outstanding Balances</CardTitle>
            </CardHeader>
            <CardContent>
              {purLoading ? (
                <Skeleton className="h-32 w-full" />
              ) : !(purchaseData?.bySupplier ?? []).length ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No suppliers found.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Orders</TableHead>
                      <TableHead>Total Purchased</TableHead>
                      <TableHead>Paid</TableHead>
                      <TableHead>Outstanding Balance</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(purchaseData?.bySupplier ?? []).map((s) => (
                      <TableRow key={s.supplierId}>
                        <TableCell className="font-medium">{s.supplierName}</TableCell>
                        <TableCell className="tabular-nums">{s.orderCount}</TableCell>
                        <TableCell className="tabular-nums">
                          {formatCurrency(s.totalPurchased)}
                        </TableCell>
                        <TableCell className="tabular-nums">{formatCurrency(s.totalPaid)}</TableCell>
                        <TableCell className="tabular-nums font-semibold">
                          {formatCurrency(s.outstandingBalance)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Purchase Order History</CardTitle>
            </CardHeader>
            <CardContent>
              {purLoading ? (
                <Skeleton className="h-32 w-full" />
              ) : !(purchaseData?.history ?? []).length ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No purchase orders in this period.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>PO #</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(purchaseData?.history ?? []).map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-mono text-xs">{p.purchaseNumber}</TableCell>
                        <TableCell>{p.supplierName}</TableCell>
                        <TableCell>{formatDate(p.orderDate)}</TableCell>
                        <TableCell className="capitalize">{p.status.replace(/_/g, ' ')}</TableCell>
                        <TableCell className="tabular-nums">{formatCurrency(p.totalCost)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="inventory" className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total Cost Valuation</CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {invLoading ? '—' : formatCurrency(inventoryData?.summary.totalCostValuation)}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Potential Retail Valuation</CardDescription>
                <CardTitle className="text-2xl tabular-nums text-primary">
                  {invLoading ? '—' : formatCurrency(inventoryData?.summary.totalRetailValuation)}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Alerts (Low / Out / Expired)</CardDescription>
                <CardTitle className="text-2xl tabular-nums">
                  {inventoryData?.summary.lowStockCount ?? 0} /{' '}
                  {inventoryData?.summary.outOfStockCount ?? 0} /{' '}
                  {inventoryData?.summary.expiredCount ?? 0}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Stock Valuation Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              {invLoading ? (
                <Skeleton className="h-36 w-full" />
              ) : !(inventoryData?.currentStock ?? []).length ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No products matching filter.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>On Hand</TableHead>
                      <TableHead>Cost Value</TableHead>
                      <TableHead>Retail Value</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(inventoryData?.currentStock ?? []).map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-medium">{p.name}</TableCell>
                        <TableCell>{p.categoryName}</TableCell>
                        <TableCell className="tabular-nums">
                          {formatQuantity(p.currentStock)} {p.unitAbbr}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {formatCurrency(p.stockValuation)}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {formatCurrency(p.retailValuation)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {canFinancial ? (
          <TabsContent value="financial" className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <StatCard
                title="Net Sales Revenue"
                value={formatCurrency(financialData?.statement.revenue)}
                icon={FileSpreadsheet}
                loading={finLoading}
              />
              <StatCard
                title="Cost of Goods Sold"
                value={formatCurrency(financialData?.statement.cogs)}
                icon={FileSpreadsheet}
                loading={finLoading}
              />
              <StatCard
                title="Gross Profit"
                value={formatCurrency(financialData?.statement.grossProfit)}
                subtitle={`Margin: ${financialData?.statement.grossMarginPct ?? 0}%`}
                icon={FileSpreadsheet}
                tone="success"
                loading={finLoading}
              />
              <StatCard
                title="Operating Expenses"
                value={formatCurrency(financialData?.statement.operatingExpenses)}
                icon={FileSpreadsheet}
                tone="warning"
                loading={finLoading}
              />
              <StatCard
                title="Net Operating Profit"
                value={formatCurrency(financialData?.statement.netOperatingProfit)}
                subtitle={`Net margin: ${financialData?.statement.netMarginPct ?? 0}%`}
                icon={FileSpreadsheet}
                tone={
                  Number(financialData?.statement.netOperatingProfit ?? 0) >= 0
                    ? 'success'
                    : 'danger'
                }
                loading={finLoading}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Operating Expense Breakdown</CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Category</TableHead>
                        <TableHead>Entries</TableHead>
                        <TableHead>Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(financialData?.expenseBreakdown ?? []).map((e) => (
                        <TableRow key={e.categoryId}>
                          <TableCell className="font-medium">{e.categoryName}</TableCell>
                          <TableCell className="tabular-nums">{e.count}</TableCell>
                          <TableCell className="tabular-nums">
                            {formatCurrency(e.totalAmount)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Receivables &amp; Payables</CardTitle>
                  <CardDescription>
                    Receivables: {formatCurrency(financialData?.statement.totalCustomerReceivables)} ·
                    Payables: {formatCurrency(financialData?.statement.totalSupplierPayables)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Customer (Receivable)</TableHead>
                        <TableHead>Balance</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(financialData?.customerBalances ?? []).map((c) => (
                        <TableRow key={c.id}>
                          <TableCell>{c.fullName}</TableCell>
                          <TableCell className="tabular-nums font-semibold">
                            {formatCurrency(c.outstandingBalance)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>

                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Supplier (Payable)</TableHead>
                        <TableHead>Balance</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(financialData?.supplierBalances ?? []).map((s) => (
                        <TableRow key={s.id}>
                          <TableCell>{s.name}</TableCell>
                          <TableCell className="tabular-nums font-semibold">
                            {formatCurrency(s.outstandingBalance)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}
