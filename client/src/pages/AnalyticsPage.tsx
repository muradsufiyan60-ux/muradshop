import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { CreditCard, Percent, Receipt, TrendingUp, Users, Wallet } from 'lucide-react';
import { reportService } from '@/services/financeService';
import { useAuth } from '@/hooks/useAuth';
import { useFormatters } from '@/hooks/useFormatters';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { ChartTooltip } from '@/components/charts/ChartTooltip';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

const COLORS = [
  '#047857',
  '#10B981',
  '#0EA5E9',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#065F46',
  '#14B8A6',
];

function formatShortDate(d: string) {
  const [y, m, day] = d.split('-');
  if (!y || !m || !day) return d;
  const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(day)));
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function AnalyticsPage() {
  const { hasPermission } = useAuth();
  const canFinancial = hasPermission('reports:financial');
  const { formatCurrency, formatCompactCurrency } = useFormatters();

  const [preset, setPreset] = useState<'7d' | '30d' | '90d' | 'ytd' | 'custom'>('30d');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 29);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  const applyPreset = (p: '7d' | '30d' | '90d' | 'ytd') => {
    setPreset(p);
    const end = new Date();
    const start = new Date();
    if (p === '7d') start.setUTCDate(end.getUTCDate() - 6);
    else if (p === '30d') start.setUTCDate(end.getUTCDate() - 29);
    else if (p === '90d') start.setUTCDate(end.getUTCDate() - 89);
    else if (p === 'ytd') start.setUTCMonth(0, 1);

    setStartDate(start.toISOString().slice(0, 10));
    setEndDate(end.toISOString().slice(0, 10));
  };

  const { data: salesData, isLoading: salesLoading } = useQuery({
    queryKey: ['analytics', 'sales', startDate, endDate],
    queryFn: () => reportService.sales({ startDate, endDate, granularity: 'daily' }),
  });

  const { data: financialData, isLoading: finLoading } = useQuery({
    queryKey: ['analytics', 'financial', startDate, endDate],
    queryFn: () => reportService.financial({ startDate, endDate, granularity: 'daily' }),
    enabled: canFinancial,
  });

  const { data: purchaseData, isLoading: purLoading } = useQuery({
    queryKey: ['analytics', 'purchases', startDate, endDate],
    queryFn: () => reportService.purchases({ startDate, endDate, granularity: 'daily' }),
  });

  const categoryChartData = (salesData?.byCategory ?? []).map((c) => ({
    name: c.categoryName,
    revenue: Number(c.revenue),
    profit: Number(c.profit),
  }));

  const rawExpenses = (financialData?.expenseBreakdown ?? []).filter(
    (e) => Number(e.totalAmount) > 0
  );
  const totalExpenses = rawExpenses.reduce((s, e) => s + Number(e.totalAmount), 0);
  const expenseChartData = rawExpenses.map((e) => ({
    name: e.categoryName,
    value: Number(e.totalAmount),
    pct: totalExpenses > 0 ? Number(((Number(e.totalAmount) / totalExpenses) * 100).toFixed(1)) : 0,
  }));

  const paymentData = (salesData?.byPaymentMethod ?? []).map((pm) => ({
    name: pm.method,
    value: Number(pm.amount),
    transactions: pm.transactions,
  }));

  const supplierSpendData = (purchaseData?.bySupplier ?? [])
    .filter((s) => Number(s.totalPurchased) > 0 || Number(s.outstandingBalance) > 0)
    .slice(0, 8)
    .map((s) => ({
      name: s.supplierName,
      purchased: Number(s.totalPurchased),
      paid: Number(s.totalPaid),
      balance: Number(s.outstandingBalance),
    }));

  const st = financialData?.statement;
  const totalSalesRev = (salesData?.periodSeries ?? []).reduce(
    (s, r) => s + Number(r.revenue),
    0
  );
  const totalSalesOrders = (salesData?.periodSeries ?? []).reduce(
    (s, r) => s + Number(r.transactions),
    0
  );
  const totalGrossProfit = (salesData?.periodSeries ?? []).reduce(
    (s, r) => s + Number(r.gross_profit),
    0
  );
  const grossMargin =
    st?.grossMarginPct ??
    (totalSalesRev > 0 ? Number(((totalGrossProfit / totalSalesRev) * 100).toFixed(1)) : 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business Analytics"
        description="Visual profitability margins, category performance, expense allocation, and customer/supplier analytics."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border bg-card p-0.5">
              {(
                [
                  { id: '7d', label: '7D' },
                  { id: '30d', label: '30D' },
                  { id: '90d', label: '90D' },
                  { id: 'ytd', label: 'YTD' },
                ] as const
              ).map((p) => (
                <Button
                  key={p.id}
                  type="button"
                  size="sm"
                  variant={preset === p.id ? 'default' : 'ghost'}
                  className="h-8 px-2.5 text-xs"
                  onClick={() => applyPreset(p.id)}
                >
                  {p.label}
                </Button>
              ))}
            </div>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPreset('custom');
              }}
              className="h-9 w-[145px] text-xs"
            />
            <Input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPreset('custom');
              }}
              className="h-9 w-[145px] text-xs"
            />
          </div>
        }
      />

      {/* Analytics KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Period Net Sales"
          value={formatCurrency(st?.revenue ?? totalSalesRev)}
          subtitle={`${totalSalesOrders} completed orders`}
          icon={TrendingUp}
          tone="default"
          loading={salesLoading}
        />
        <StatCard
          title="Gross Profit & Margin"
          value={formatCurrency(st?.grossProfit ?? totalGrossProfit)}
          subtitle={`Gross margin: ${grossMargin}%`}
          icon={Percent}
          tone="success"
          loading={salesLoading}
        />
        {canFinancial ? (
          <>
            <StatCard
              title="Operating Expenses"
              value={formatCurrency(st?.operatingExpenses)}
              subtitle={`Payables: ${formatCurrency(st?.totalSupplierPayables)}`}
              icon={Receipt}
              tone="warning"
              loading={finLoading}
            />
            <StatCard
              title="Net Operating Profit"
              value={formatCurrency(st?.netOperatingProfit)}
              subtitle={`Net margin: ${st?.netMarginPct ?? 0}%`}
              icon={Wallet}
              tone={Number(st?.netOperatingProfit ?? 0) >= 0 ? 'success' : 'danger'}
              loading={finLoading}
            />
          </>
        ) : (
          <>
            <StatCard
              title="Avg Order Value"
              value={formatCurrency(totalSalesOrders > 0 ? totalSalesRev / totalSalesOrders : 0)}
              subtitle="Per customer invoice"
              icon={CreditCard}
              loading={salesLoading}
            />
            <StatCard
              title="Active Categories Sold"
              value={categoryChartData.length}
              subtitle="With sales in range"
              icon={Users}
              loading={salesLoading}
            />
          </>
        )}
      </div>

      {/* Profitability Trajectory */}
      {canFinancial ? (
        <Card className="min-w-0 overflow-hidden">
          <CardHeader>
            <CardTitle>Daily Revenue, Gross Profit &amp; Net Profit Trajectory</CardTitle>
            <CardDescription>
              Daily financial performance after deducting COGS and operating expenses
            </CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            {finLoading ? (
              <Skeleton className="h-full w-full rounded-lg" />
            ) : !financialData?.financialTrend?.some((d) => d.revenue > 0 || d.expenses > 0) ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No financial transactions recorded in the selected date window.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart
                  data={financialData.financialTrend}
                  margin={{ top: 10, right: 16, left: 4, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="anaRev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#047857" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#047857" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="anaNet" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/60" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(v) => formatShortDate(String(v))}
                    tick={{ fontSize: 11, fill: 'currentColor' }}
                    className="text-muted-foreground"
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactCurrency(v)}
                    tick={{ fontSize: 11, fill: 'currentColor' }}
                    className="text-muted-foreground"
                    axisLine={false}
                    tickLine={false}
                    width={72}
                  />
                  <Tooltip
                    content={
                      <ChartTooltip
                        labelFormatter={(lbl) => formatShortDate(String(lbl))}
                      />
                    }
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Revenue"
                    stroke="#047857"
                    strokeWidth={2.2}
                    fill="url(#anaRev)"
                  />
                  <Area
                    type="monotone"
                    dataKey="netProfit"
                    name="Net Profit"
                    stroke="#10B981"
                    strokeWidth={2.2}
                    fill="url(#anaNet)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="min-w-0 overflow-hidden">
          <CardHeader>
            <CardTitle>Category Revenue &amp; Profit Comparison</CardTitle>
            <CardDescription>Sales performance across grocery categories</CardDescription>
          </CardHeader>
          <CardContent className="h-[320px]">
            {salesLoading ? (
              <Skeleton className="h-full w-full rounded-lg" />
            ) : categoryChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No category sales data in the selected range.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={categoryChartData} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/60" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: 'currentColor' }}
                    className="text-muted-foreground"
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => (String(v).length > 14 ? `${String(v).slice(0, 13)}…` : String(v))}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactCurrency(v)}
                    tick={{ fontSize: 11, fill: 'currentColor' }}
                    className="text-muted-foreground"
                    axisLine={false}
                    tickLine={false}
                    width={72}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="revenue" name="Revenue" fill="#047857" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="profit" name="Gross Profit" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 overflow-hidden">
          <CardHeader>
            <CardTitle>Operating Expense Mix</CardTitle>
            <CardDescription>Share of expenses by category</CardDescription>
          </CardHeader>
          <CardContent className="min-h-[320px]">
            {!canFinancial ? (
              <div className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">
                Financial analytics permission required to view expense breakdown.
              </div>
            ) : finLoading ? (
              <Skeleton className="h-[280px] w-full rounded-lg" />
            ) : expenseChartData.length === 0 ? (
              <div className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">
                No operating expenses recorded in this period.
              </div>
            ) : (
              <div className="grid items-center gap-4 sm:grid-cols-12">
                <div className="relative h-[260px] sm:col-span-6">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie
                        data={expenseChartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={90}
                        paddingAngle={3}
                      >
                        {expenseChartData.map((_, i) => (
                          <Cell key={i} fill={COLORS[i % COLORS.length]} stroke="transparent" />
                        ))}
                      </Pie>
                      <Tooltip
                        content={
                          <ChartTooltip
                            extraRow={(raw) => ({
                              label: 'Share',
                              value: `${raw.pct ?? 0}%`,
                            })}
                          />
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Total
                    </span>
                    <span className="text-xs font-bold tabular-nums">
                      {formatCompactCurrency(totalExpenses)}
                    </span>
                  </div>
                </div>
                <div className="space-y-2.5 sm:col-span-6">
                  {expenseChartData.map((exp, i) => (
                    <div key={exp.name} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 truncate">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: COLORS[i % COLORS.length] }}
                        />
                        <span className="truncate font-medium">{exp.name}</span>
                      </span>
                      <span className="ml-2 shrink-0 tabular-nums text-muted-foreground">
                        {formatCurrency(exp.value)} ({exp.pct}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Supplier Procurement Volume & Payables */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader>
            <CardTitle>Supplier Procurement &amp; Payables</CardTitle>
            <CardDescription>Purchased volume vs paid amount by supplier</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            {purLoading ? (
              <Skeleton className="h-full w-full rounded-lg" />
            ) : supplierSpendData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No supplier purchases recorded in this period.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={supplierSpendData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} className="stroke-border/60" />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => formatCompactCurrency(v)}
                    tick={{ fontSize: 11, fill: 'currentColor' }}
                    className="text-muted-foreground"
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={130}
                    tick={{ fontSize: 11, fill: 'currentColor' }}
                    className="text-foreground"
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => (String(v).length > 18 ? `${String(v).slice(0, 17)}…` : String(v))}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="purchased" name="Purchased" fill="#0EA5E9" radius={[0, 4, 4, 0]} maxBarSize={18} />
                  <Bar dataKey="paid" name="Paid" fill="#10B981" radius={[0, 4, 4, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Payment Channels & Top Customers */}
        <Card>
          <CardHeader>
            <CardTitle>Top Customers &amp; Payment Channels</CardTitle>
            <CardDescription>Highest revenue customers and payment breakdown</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {salesLoading ? (
              <Skeleton className="h-[240px] w-full rounded-lg" />
            ) : (
              <>
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Payment Channels
                  </p>
                  {paymentData.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No payments recorded.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {paymentData.map((pm, idx) => (
                        <div key={pm.name} className="rounded-lg border p-2.5 text-xs">
                          <div className="flex items-center gap-1.5 text-muted-foreground">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: COLORS[idx % COLORS.length] }}
                            />
                            <span className="truncate font-medium">{pm.name}</span>
                          </div>
                          <p className="mt-1 font-bold tabular-nums">{formatCurrency(pm.value)}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {pm.transactions} orders
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Top Customers
                  </p>
                  {!salesData?.topCustomers?.length ? (
                    <p className="text-xs text-muted-foreground">No customer orders in range.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-[160px] overflow-y-auto pr-1">
                      {salesData.topCustomers.map((c) => (
                        <div
                          key={c.customerId}
                          className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-medium">{c.customerName}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {c.orders} order(s) · {c.customerType === 'walk_in' ? 'Walk-in' : 'Regular'}
                            </p>
                          </div>
                          <div className="text-right tabular-nums">
                            <p className="font-semibold">{formatCurrency(c.totalSpent)}</p>
                            <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                              Profit: {formatCurrency(c.grossProfit)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
