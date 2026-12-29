import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Package,
  FolderTree,
  Wallet,
  ShoppingCart,
  ClipboardList,
  TrendingUp,
  AlertTriangle,
  PackageX,
  CalendarClock,
  Truck,
  ArrowRight,
  RefreshCw,
  Plus,
  CreditCard,
  ShieldCheck,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  ComposedChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import { dashboardService } from '@/services/inventoryService';
import { useAuth } from '@/hooks/useAuth';
import { useFormatters } from '@/hooks/useFormatters';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
import { ChartTooltip } from '@/components/charts/ChartTooltip';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { formatCompactNumber } from '@/lib/formatters';

const CHART_COLORS = [
  '#047857',
  '#10B981',
  '#0EA5E9',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#065F46',
  '#14B8A6',
];

function formatBucketLabel(bucket: string, period: 'daily' | 'weekly' | 'monthly' | 'yearly') {
  if (!bucket) return '';
  if (period === 'yearly') return bucket.slice(0, 4);
  if (period === 'monthly') {
    const [y, m] = bucket.split('-');
    const d = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
    return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  }
  const [y, m, d] = bucket.split('-');
  const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function formatMonthLabel(ym: string) {
  const [y, m] = ym.split('-');
  const d = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
  return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const { formatCurrency, formatCompactCurrency, formatDate, formatDateTime, formatQuantity } =
    useFormatters();

  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('daily');
  const [preset, setPreset] = useState<'14d' | '7d' | '30d' | '90d' | '12m' | 'custom'>('14d');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [bestSellerMetric, setBestSellerMetric] = useState<'revenue' | 'profit' | 'quantitySold'>(
    'revenue'
  );

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['dashboard', period, startDate, endDate],
    queryFn: () =>
      dashboardService.getOverview({
        period,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      }),
  });

  const applyPreset = (nextPreset: '7d' | '14d' | '30d' | '90d' | '12m') => {
    setPreset(nextPreset);
    if (nextPreset === '14d') {
      setPeriod('daily');
      setStartDate('');
      setEndDate('');
      return;
    }
    const end = new Date();
    const start = new Date();
    if (nextPreset === '7d') {
      setPeriod('daily');
      start.setUTCDate(end.getUTCDate() - 6);
    } else if (nextPreset === '30d') {
      setPeriod('daily');
      start.setUTCDate(end.getUTCDate() - 29);
    } else if (nextPreset === '90d') {
      setPeriod('weekly');
      start.setUTCDate(end.getUTCDate() - 89);
    } else if (nextPreset === '12m') {
      setPeriod('monthly');
      start.setUTCMonth(end.getUTCMonth() - 11);
      start.setUTCDate(1);
    }
    setStartDate(start.toISOString().slice(0, 10));
    setEndDate(end.toISOString().slice(0, 10));
  };

  const kpis = data?.kpis;
  const summary = data?.periodSummary;
  const stockHealth = data?.stockHealth;
  const charts = data?.charts;

  const totalHealthSkus = Math.max(1, stockHealth?.totalActiveSkus ?? 0);
  const healthyPct = Math.round(((stockHealth?.healthyCount ?? 0) / totalHealthSkus) * 100);
  const lowPct = Math.round(((stockHealth?.lowStockCount ?? 0) / totalHealthSkus) * 100);
  const outPct = Math.max(0, 100 - healthyPct - lowPct);

  const hasTrendActivity = Boolean(
    charts?.trendSeries.some(
      (p) => p.revenue > 0 || p.cogs > 0 || p.purchases > 0 || p.expenses > 0
    )
  );
  const hasMonthlyActivity = Boolean(
    charts?.monthlyRevenue.some((m) => m.revenue > 0 || m.purchases > 0 || m.gross_profit !== 0)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Dashboard"
        description="Real-time grocery inventory valuation, sales velocity, profit margins, and stock health."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {hasPermission('sales:create') ? (
              <Button size="sm" onClick={() => navigate('/sales')}>
                <Plus className="h-4 w-4" />
                New Sale
              </Button>
            ) : null}
            {hasPermission('purchases:manage') ? (
              <Button size="sm" variant="outline" onClick={() => navigate('/purchases')}>
                <ClipboardList className="h-4 w-4" />
                New Purchase
              </Button>
            ) : null}
            <Button
              size="icon"
              variant="outline"
              onClick={() => refetch()}
              title="Refresh dashboard"
              aria-label="Refresh dashboard"
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        }
      />

      {/* Interactive Date Presets & Granularity Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: '7d', label: '7D' },
              { id: '14d', label: '14D' },
              { id: '30d', label: '30D' },
              { id: '90d', label: '90D' },
              { id: '12m', label: '12M' },
            ] as const
          ).map((item) => (
            <Button
              key={item.id}
              type="button"
              size="sm"
              variant={preset === item.id ? 'default' : 'ghost'}
              className="h-8 px-3 text-xs font-semibold"
              onClick={() => applyPreset(item.id)}
            >
              {item.label}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={period}
            onValueChange={(val) => {
              setPeriod(val as typeof period);
              setPreset('custom');
            }}
          >
            <SelectTrigger className="h-8 w-[120px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="daily">Daily</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="yearly">Yearly</SelectItem>
            </SelectContent>
          </Select>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPreset('custom');
            }}
            className="h-8 w-[140px] text-xs"
            aria-label="Start date"
          />
          <Input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPreset('custom');
            }}
            className="h-8 w-[140px] text-xs"
            aria-label="End date"
          />
          {(startDate || endDate) && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs"
              onClick={() => applyPreset('14d')}
            >
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Primary Financial KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Sales Today"
          value={formatCurrency(kpis?.totalSalesToday)}
          subtitle={`${kpis?.salesCountToday ?? 0} order(s) · Purchases: ${formatCurrency(kpis?.totalPurchasesToday)}`}
          icon={ShoppingCart}
          tone="default"
          loading={isLoading}
          onClick={() => navigate('/sales')}
        />
        <StatCard
          title="Today's Net Profit"
          value={formatCurrency(kpis?.todayProfit)}
          subtitle={`Gross: ${formatCurrency(kpis?.todayGrossProfit)} · Exp: ${formatCurrency(kpis?.todayExpenses)}`}
          icon={TrendingUp}
          tone={Number(kpis?.todayProfit ?? 0) >= 0 ? 'success' : 'danger'}
          loading={isLoading}
          onClick={() => navigate('/analytics')}
        />
        <StatCard
          title="Period Net Revenue"
          value={formatCurrency(summary?.revenue)}
          trend={
            summary?.revenueDeltaPct !== null && summary?.revenueDeltaPct !== undefined
              ? { value: summary.revenueDeltaPct }
              : undefined
          }
          subtitle={`${summary?.salesCount ?? 0} orders · Avg: ${formatCurrency(summary?.avgOrderValue)}`}
          icon={CreditCard}
          tone="success"
          loading={isLoading}
          onClick={() => navigate('/reports')}
        />
        <StatCard
          title="Inventory Cost Value"
          value={formatCurrency(kpis?.totalInventoryValue)}
          subtitle={`Retail value: ${formatCurrency(kpis?.potentialRetailValue)}`}
          icon={Wallet}
          tone="default"
          loading={isLoading}
          onClick={() => navigate('/inventory')}
        />
      </div>

      {/* Secondary Operational & Alert KPIs (spacious 6-col grid) */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          title="Active Products"
          value={kpis?.totalProducts ?? 0}
          subtitle={`${kpis?.healthyStockProducts ?? 0} healthy stock`}
          icon={Package}
          loading={isLoading}
          onClick={() => navigate('/products')}
        />
        <StatCard
          title="Categories"
          value={kpis?.totalCategories ?? 0}
          subtitle="Active taxonomy"
          icon={FolderTree}
          loading={isLoading}
          onClick={() => navigate('/categories')}
        />
        <StatCard
          title="Low Stock"
          value={kpis?.lowStockProducts ?? 0}
          subtitle="At or below min"
          icon={AlertTriangle}
          tone={kpis?.lowStockProducts ? 'warning' : 'default'}
          loading={isLoading}
          onClick={() => navigate('/inventory')}
        />
        <StatCard
          title="Out of Stock"
          value={kpis?.outOfStockProducts ?? 0}
          subtitle="Requires restock"
          icon={PackageX}
          tone={kpis?.outOfStockProducts ? 'danger' : 'default'}
          loading={isLoading}
          onClick={() => navigate('/inventory')}
        />
        <StatCard
          title="Expiring (30d)"
          value={kpis?.expiringSoonProducts ?? 0}
          subtitle={`${kpis?.expiredProducts ?? 0} expired batches`}
          icon={CalendarClock}
          tone={kpis?.expiringSoonProducts || kpis?.expiredProducts ? 'warning' : 'default'}
          loading={isLoading}
          onClick={() => navigate('/batches')}
        />
        <StatCard
          title="Partners"
          value={`${kpis?.totalSuppliers ?? 0} / ${kpis?.totalCustomers ?? 0}`}
          subtitle="Suppliers / Regulars"
          icon={Truck}
          loading={isLoading}
          onClick={() => navigate('/suppliers')}
        />
      </div>

      {/* Interactive Analytics Graphics */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* 1. Sales Overview (Area Gradient) */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
            <div>
              <CardTitle>Sales Overview</CardTitle>
              <CardDescription>Net sales revenue vs Cost of Goods Sold</CardDescription>
            </div>
            {summary ? (
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="success" className="tabular-nums">
                  Margin {summary.grossMarginPct}%
                </Badge>
              </div>
            ) : null}
          </CardHeader>
          <CardContent className="h-[290px] pt-2">
            {isLoading ? (
              <Skeleton className="h-full w-full rounded-lg" />
            ) : !hasTrendActivity ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No sales recorded in the selected date window.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart data={charts?.trendSeries ?? []} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="salesRevGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.38} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="salesCogsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/60" />
                  <XAxis
                    dataKey="period"
                    tickFormatter={(v) => formatBucketLabel(String(v), period)}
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
                        labelFormatter={(lbl) => formatBucketLabel(String(lbl), period)}
                        extraRow={(raw) => ({
                          label: 'Orders',
                          value: String(raw.salesCount ?? 0),
                        })}
                      />
                    }
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    name="Sales Revenue"
                    stroke="#047857"
                    strokeWidth={2.5}
                    fill="url(#salesRevGrad)"
                    activeDot={{ r: 5 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="cogs"
                    name="COGS"
                    stroke="#0EA5E9"
                    strokeWidth={2}
                    fill="url(#salesCogsGrad)"
                    activeDot={{ r: 4 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* 2. Monthly Revenue, Purchases & Gross Profit */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
            <div>
              <CardTitle>Monthly Financial Trajectory</CardTitle>
              <CardDescription>12-month Revenue, Purchases &amp; Gross Profit comparison</CardDescription>
            </div>
            <Badge variant="outline" className="text-[11px]">
              Last 12 Months
            </Badge>
          </CardHeader>
          <CardContent className="h-[290px] pt-2">
            {isLoading ? (
              <Skeleton className="h-full w-full rounded-lg" />
            ) : !hasMonthlyActivity ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No monthly revenue data available yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={charts?.monthlyRevenue ?? []} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/60" />
                  <XAxis
                    dataKey="month"
                    tickFormatter={(v) => formatMonthLabel(String(v))}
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
                        labelFormatter={(lbl) => formatMonthLabel(String(lbl))}
                      />
                    }
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="revenue" name="Revenue" fill="#047857" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="purchases" name="Purchases" fill="#0EA5E9" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="gross_profit" name="Gross Profit" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={24} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* 3. Profit & Expense Analysis (ComposedChart) */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
            <div>
              <CardTitle>Profit &amp; Expense Analysis</CardTitle>
              <CardDescription>Gross profit, operating expenses, and net operating profit</CardDescription>
            </div>
            {summary ? (
              <Badge
                variant={Number(summary.netProfit) >= 0 ? 'success' : 'destructive'}
                className="tabular-nums"
              >
                Net: {formatCurrency(summary.netProfit)}
              </Badge>
            ) : null}
          </CardHeader>
          <CardContent className="h-[290px] pt-2">
            {isLoading ? (
              <Skeleton className="h-full w-full rounded-lg" />
            ) : !hasTrendActivity ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No profit or expense activity recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <ComposedChart data={charts?.trendSeries ?? []} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="profitAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#047857" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#047857" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/60" />
                  <XAxis
                    dataKey="period"
                    tickFormatter={(v) => formatBucketLabel(String(v), period)}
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
                  <ReferenceLine y={0} stroke="#64748b" strokeDasharray="3 3" />
                  <Tooltip
                    content={
                      <ChartTooltip
                        labelFormatter={(lbl) => formatBucketLabel(String(lbl), period)}
                      />
                    }
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="grossProfit"
                    name="Gross Profit"
                    stroke="#047857"
                    strokeWidth={2}
                    fill="url(#profitAreaGrad)"
                  />
                  <Bar
                    dataKey="expenses"
                    name="Expenses"
                    fill="#F59E0B"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={22}
                  />
                  <Line
                    type="monotone"
                    dataKey="netProfit"
                    name="Net Profit"
                    stroke="#10B981"
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* 4. Purchase Trends */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
            <div>
              <CardTitle>Purchase Trends</CardTitle>
              <CardDescription>Procurement spend across the selected period</CardDescription>
            </div>
            {summary ? (
              <Badge variant="outline" className="tabular-nums">
                Total: {formatCurrency(summary.purchases)}
              </Badge>
            ) : null}
          </CardHeader>
          <CardContent className="h-[290px] pt-2">
            {isLoading ? (
              <Skeleton className="h-full w-full rounded-lg" />
            ) : !charts?.trendSeries.some((p) => p.purchases > 0) ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No purchase orders recorded in this window.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={charts?.trendSeries ?? []} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="purchaseBarGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0EA5E9" stopOpacity={0.95} />
                      <stop offset="100%" stopColor="#0369A1" stopOpacity={0.85} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border/60" />
                  <XAxis
                    dataKey="period"
                    tickFormatter={(v) => formatBucketLabel(String(v), period)}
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
                        labelFormatter={(lbl) => formatBucketLabel(String(lbl), period)}
                        extraRow={(raw) => ({
                          label: 'Purchase Orders',
                          value: String(raw.purchaseCount ?? 0),
                        })}
                      />
                    }
                  />
                  <Bar
                    dataKey="purchases"
                    name="Purchases"
                    fill="url(#purchaseBarGrad)"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={32}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* 5. Best-Selling Products (Interactive Metric Switch) */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-2">
            <div>
              <CardTitle>Best-Selling Products</CardTitle>
              <CardDescription>Top performing grocery items in selected range</CardDescription>
            </div>
            <div className="flex rounded-lg border bg-muted/40 p-0.5">
              {(
                [
                  { id: 'revenue', label: 'Revenue' },
                  { id: 'profit', label: 'Profit' },
                  { id: 'quantitySold', label: 'Units' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setBestSellerMetric(m.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    bestSellerMetric === m.id
                      ? 'bg-card text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="h-[300px] pt-2">
            {isLoading ? (
              <Skeleton className="h-full w-full rounded-lg" />
            ) : !charts?.bestSellingProducts.length ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                Best-selling products will appear once sales are processed.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart
                  data={charts.bestSellingProducts}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} className="stroke-border/60" />
                  <XAxis
                    type="number"
                    tickFormatter={(v) =>
                      bestSellerMetric === 'quantitySold'
                        ? formatCompactNumber(v)
                        : formatCompactCurrency(v)
                    }
                    tick={{ fontSize: 11, fill: 'currentColor' }}
                    className="text-muted-foreground"
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="productName"
                    width={135}
                    tick={{ fontSize: 11, fill: 'currentColor' }}
                    className="text-foreground"
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => (String(v).length > 18 ? `${String(v).slice(0, 17)}…` : String(v))}
                  />
                  <Tooltip
                    content={
                      <ChartTooltip
                        valueType={bestSellerMetric === 'quantitySold' ? 'quantity' : 'currency'}
                        extraRow={(raw) => ({
                          label: 'Qty Sold / Margin',
                          value: `${formatQuantity(raw.quantitySold as number)} ${String(raw.unitAbbr ?? '')} (${raw.marginPct ?? 0}%)`,
                        })}
                      />
                    }
                  />
                  <Bar
                    dataKey={bestSellerMetric}
                    name={
                      bestSellerMetric === 'revenue'
                        ? 'Revenue'
                        : bestSellerMetric === 'profit'
                          ? 'Gross Profit'
                          : 'Quantity Sold'
                    }
                    radius={[0, 6, 6, 0]}
                    maxBarSize={22}
                  >
                    {charts.bestSellingProducts.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* 6. Inventory Distribution by Category (Interactive Donut + Breakdown) */}
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="pb-2">
            <CardTitle>Inventory Distribution by Category</CardTitle>
            <CardDescription>Stock cost valuation split across parent grocery categories</CardDescription>
          </CardHeader>
          <CardContent className="min-h-[300px] pt-2">
            {isLoading ? (
              <Skeleton className="h-[260px] w-full rounded-lg" />
            ) : !charts?.inventoryByCategory.length ? (
              <div className="flex h-[260px] items-center justify-center text-sm text-muted-foreground">
                Add products with stock to view category valuation breakdown.
              </div>
            ) : (
              <div className="grid items-center gap-4 sm:grid-cols-12">
                <div className="relative h-[250px] sm:col-span-6">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie
                        data={charts.inventoryByCategory}
                        dataKey="stock_value"
                        nameKey="category"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={88}
                        paddingAngle={3}
                      >
                        {charts.inventoryByCategory.map((_, index) => (
                          <Cell
                            key={index}
                            fill={CHART_COLORS[index % CHART_COLORS.length]}
                            stroke="transparent"
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        content={
                          <ChartTooltip
                            extraRow={(raw) => ({
                              label: 'Share / SKUs',
                              value: `${raw.percentage ?? 0}% (${raw.product_count ?? 0} SKUs)`,
                            })}
                          />
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Total Cost
                    </span>
                    <span className="text-xs font-bold tabular-nums text-foreground">
                      {formatCompactCurrency(kpis?.totalInventoryValue)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 sm:col-span-6">
                  {charts.inventoryByCategory.map((cat, index) => (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 truncate font-medium">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: CHART_COLORS[index % CHART_COLORS.length] }}
                          />
                          <span className="truncate">{cat.category}</span>
                        </span>
                        <span className="ml-2 shrink-0 font-semibold tabular-nums">
                          {cat.percentage}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>{cat.product_count} SKUs</span>
                        <span className="tabular-nums">{formatCurrency(cat.stock_value)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 7. Executive Inventory Health, Batch Expiry Risk & Payment Mix */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-primary" />
                Inventory Health &amp; FEFO Expiry Risk
              </CardTitle>
              <CardDescription>
                Live SKU stock coverage and batch expiration horizon
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/batches')}>
              Manage Batches <ArrowRight className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-5">
            {isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>Stock Level Coverage ({stockHealth?.totalActiveSkus ?? 0} Active SKUs)</span>
                    <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {healthyPct}% Healthy
                    </span>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="bg-emerald-500 transition-all"
                      style={{ width: `${healthyPct}%` }}
                      title={`Healthy: ${stockHealth?.healthyCount ?? 0}`}
                    />
                    <div
                      className="bg-amber-500 transition-all"
                      style={{ width: `${lowPct}%` }}
                      title={`Low Stock: ${stockHealth?.lowStockCount ?? 0}`}
                    />
                    <div
                      className="bg-red-500 transition-all"
                      style={{ width: `${outPct}%` }}
                      title={`Out of Stock: ${stockHealth?.outOfStockCount ?? 0}`}
                    />
                  </div>
                  <div className="flex flex-wrap gap-4 pt-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                      Healthy ({stockHealth?.healthyCount ?? 0})
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                      Low Stock ({stockHealth?.lowStockCount ?? 0})
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
                      Out of Stock ({stockHealth?.outOfStockCount ?? 0})
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    {
                      label: 'Expired',
                      count: stockHealth?.expiredCount ?? 0,
                      tone: 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300',
                    },
                    {
                      label: '<= 7 Days',
                      count: stockHealth?.expiring7Count ?? 0,
                      tone: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
                    },
                    {
                      label: '<= 30 Days',
                      count: stockHealth?.expiring30Count ?? 0,
                      tone: 'border-amber-500/20 bg-amber-500/5 text-amber-700 dark:text-amber-300',
                    },
                    {
                      label: '<= 60 Days',
                      count: stockHealth?.expiring60Count ?? 0,
                      tone: 'border-emerald-500/25 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300',
                    },
                  ].map((b) => (
                    <button
                      key={b.label}
                      type="button"
                      onClick={() => navigate('/batches')}
                      className={`rounded-xl border p-3 text-left transition-transform hover:-translate-y-0.5 ${b.tone}`}
                    >
                      <p className="text-[11px] font-semibold uppercase tracking-wider opacity-80">
                        {b.label}
                      </p>
                      <p className="mt-1 text-xl font-bold tabular-nums">{b.count}</p>
                      <p className="text-[11px] opacity-75">batches</p>
                    </button>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle>Payment Method Mix</CardTitle>
            <CardDescription>Sales volume by payment channel in selected window</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : !charts?.paymentMethods?.length ? (
              <div className="flex h-32 items-center justify-center text-sm text-muted-foreground">
                No payment transactions in selected window.
              </div>
            ) : (
              charts.paymentMethods.map((pm, idx) => (
                <div key={pm.method} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">
                      {pm.method}{' '}
                      <span className="text-muted-foreground">({pm.count} orders)</span>
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(pm.amount)} ({pm.percentage}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(4, pm.percentage)}%`,
                        backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Operational Feeds & Alerts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Important Business Alerts</CardTitle>
              <CardDescription>Low stock, out-of-stock, and expiring inventory</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/batches')}>
              View Batches <ArrowRight className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {data?.alerts.lowStock.length === 0 && data?.alerts.expiring.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                All active inventory levels and batch expiration windows look healthy.
              </p>
            ) : (
              <>
                {data?.alerts.lowStock.map((item) => (
                  <div
                    key={`low-${item.id}`}
                    className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium">{item.name}</p>
                      <p className="text-xs text-muted-foreground">
                        Min level: {formatQuantity(item.minStockLevel)} {item.unitAbbr}
                      </p>
                    </div>
                    <Badge variant={Number(item.currentStock) <= 0 ? 'destructive' : 'warning'}>
                      {Number(item.currentStock) <= 0
                        ? 'Out of Stock'
                        : `${formatQuantity(item.currentStock)} ${item.unitAbbr}`}
                    </Badge>
                  </div>
                ))}
                {data?.alerts.expiring.map((batch) => (
                  <div
                    key={`exp-${batch.id}`}
                    className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                  >
                    <div>
                      <p className="font-medium">{batch.productName}</p>
                      <p className="text-xs text-muted-foreground">Batch {batch.batchNumber}</p>
                    </div>
                    <Badge variant="warning">Expires {formatDate(batch.expirationDate)}</Badge>
                  </div>
                ))}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Stock Movements</CardTitle>
              <CardDescription>Latest audited inventory inflows and outflows</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/stock-movements')}>
              Full Ledger <ArrowRight className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {!data?.recentMovements.length ? (
              <p className="text-sm text-muted-foreground">No stock movements recorded yet.</p>
            ) : (
              data.recentMovements.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                >
                  <div>
                    <p className="font-medium">{m.productName}</p>
                    <p className="text-xs text-muted-foreground capitalize">
                      {m.movementType.replace(/_/g, ' ')} · by {m.userName}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium tabular-nums">
                      {formatQuantity(m.quantity)} {m.unitAbbr}
                    </p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(m.createdAt)}</p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Sales</CardTitle>
              <CardDescription>Latest completed and partially paid customer sales</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/sales')}>
              View Sales <ArrowRight className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {!data?.recentSales.length ? (
              <p className="text-sm text-muted-foreground">No sales recorded yet.</p>
            ) : (
              data.recentSales.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                >
                  <div>
                    <p className="font-medium font-mono text-xs">{s.invoiceNumber}</p>
                    <p className="text-xs text-muted-foreground">
                      {s.customerName || 'Walk-in Customer'} · {formatDateTime(s.saleDate)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold tabular-nums">{formatCurrency(s.totalAmount)}</p>
                    <Badge
                      variant={
                        s.status === 'completed'
                          ? 'success'
                          : s.status === 'partially_paid'
                            ? 'warning'
                            : 'secondary'
                      }
                    >
                      {s.status.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Purchases</CardTitle>
              <CardDescription>Latest supplier procurement orders</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/purchases')}>
              View Purchases <ArrowRight className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {!data?.recentPurchases.length ? (
              <p className="text-sm text-muted-foreground">No purchase orders recorded yet.</p>
            ) : (
              data.recentPurchases.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                >
                  <div>
                    <p className="font-medium font-mono text-xs">{p.purchaseNumber}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.supplierName} · {formatDateTime(p.orderDate)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold tabular-nums">{formatCurrency(p.totalCost)}</p>
                    <Badge
                      variant={
                        p.status === 'received'
                          ? 'success'
                          : p.status === 'partially_received'
                            ? 'warning'
                            : 'secondary'
                      }
                    >
                      {p.status.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
