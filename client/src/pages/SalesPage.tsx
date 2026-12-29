import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  Ban,
  Banknote,
  Eye,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { customerService, saleService, type SaleDTO } from '@/services/operationsService';
import { productService, unitService } from '@/services/inventoryService';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useSettings } from '@/hooks/useSettings';
import { useFormatters } from '@/hooks/useFormatters';
import { getCompatibleUnits } from '@/lib/unitConversion';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, type ColumnDef } from '@/components/common/DataTable';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface CartLine {
  productId: number;
  productName: string;
  baseUnitId: number;
  baseUnitAbbr: string;
  baseSellingPrice: number;
  availableBaseStock: number;
  unitId: number;
  multiplier: number;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
}

export function SalesPage() {
  const { user, hasPermission } = useAuth();
  const {
    paymentMethods,
    settings,
    taxEnabled,
    taxRate,
    taxLabel,
    showTaxOnReceipt,
    allowNegativeStock,
  } = useSettings();
  const { formatCurrency, formatDateTime, formatQuantity } = useFormatters();

  const canCreate = hasPermission('sales:create');
  const canDiscount = hasPermission('sales:discount');
  const canRefund = hasPermission('sales:refund');
  const canCancel = hasPermission('sales:cancel');
  const canCollect = hasPermission('customers:payments');
  const canOverrideNeg =
    allowNegativeStock &&
    (Boolean(user?.canOverrideNegativeStock) || hasPermission('inventory:override_negative'));

  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('all');

  const [posOpen, setPosOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [customerId, setCustomerId] = useState<string>('walk_in');
  const [orderDiscount, setOrderDiscount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [paidAmount, setPaidAmount] = useState('');
  const [overrideNegativeStock, setOverrideNegativeStock] = useState(false);
  const [notes, setNotes] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);

  const [detailId, setDetailId] = useState<number | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [returnQtys, setReturnQtys] = useState<Record<number, string>>({});
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const { data: salesRes, isLoading } = useQuery({
    queryKey: ['sales', page, debouncedSearch, statusFilter],
    queryFn: () =>
      saleService.list({
        page,
        limit: 15,
        search: debouncedSearch || undefined,
        status: statusFilter,
      }),
  });

  const { data: productsRes } = useQuery({
    queryKey: ['products', 'pos', productSearch],
    queryFn: () =>
      productService.list({ limit: 50, status: 'active', search: productSearch || undefined }),
  });

  const { data: customersRes } = useQuery({
    queryKey: ['customers', 'select'],
    queryFn: () => customerService.list({ limit: 100 }),
  });

  const { data: units = [] } = useQuery({
    queryKey: ['units'],
    queryFn: unitService.listUnits,
  });

  const { data: conversions = [] } = useQuery({
    queryKey: ['unit-conversions', 'all'],
    queryFn: () => unitService.listConversions(),
  });

  const { data: detail } = useQuery({
    queryKey: ['sale-detail', detailId],
    queryFn: () => saleService.getById(detailId!),
    enabled: Boolean(detailId),
  });

  const subtotal = cart.reduce(
    (sum, item) => sum + Math.max(0, item.quantity * item.unitPrice - item.discountAmount),
    0
  );
  const discountVal = canDiscount ? Math.min(subtotal, Math.max(0, Number(orderDiscount) || 0)) : 0;
  const netSubtotal = Math.max(0, subtotal - discountVal);
  const taxAmount = taxEnabled ? Number(((netSubtotal * taxRate) / 100).toFixed(2)) : 0;
  const totalAmount = Number((netSubtotal + taxAmount).toFixed(2));

  const createMutation = useMutation({
    mutationFn: () =>
      saleService.create({
        customerId: customerId !== 'walk_in' ? Number(customerId) : null,
        discountAmount: canDiscount ? Number(orderDiscount) || 0 : 0,
        paidAmount: paidAmount !== '' ? Number(paidAmount) : totalAmount,
        paymentMethod,
        overrideNegativeStock: canOverrideNeg ? overrideNegativeStock : false,
        notes: notes || null,
        items: cart.map((c) => ({
          productId: c.productId,
          unitId: c.unitId,
          quantity: c.quantity,
          unitPrice: c.unitPrice,
          discountAmount: canDiscount ? c.discountAmount : 0,
        })),
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['batches'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      toast.success(`Sale ${created.invoiceNumber} completed!`);
      setPosOpen(false);
      setCart([]);
      setDetailId(created.id);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Sale failed'),
  });

  const paymentMutation = useMutation({
    mutationFn: () =>
      saleService.recordPayment(detail!.id, {
        amount: Number(payAmt),
        paymentMethod: payMethod,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['sale-detail', detailId] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Payment recorded');
      setPayOpen(false);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Payment failed'),
  });

  const returnMutation = useMutation({
    mutationFn: () => {
      const items = Object.entries(returnQtys)
        .filter(([, q]) => Number(q) > 0)
        .map(([itemId, q]) => ({
          saleItemId: Number(itemId),
          quantityReturned: Number(q),
        }));
      return saleService.processReturn(detail!.id, { reason: returnReason, items });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['sale-detail', detailId] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['batches'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Sale return processed & stock restored');
      setReturnOpen(false);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Return failed'),
  });

  const cancelMutation = useMutation({
    mutationFn: () => saleService.cancel(detail!.id, { reason: cancelReason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['sale-detail', detailId] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['batches'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Sale cancelled & stock restored');
      setCancelOpen(false);
      setCancelReason('');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Cancel failed'),
  });

  const addToCart = (p: NonNullable<typeof productsRes>['data'][number]) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === p.id);
      if (existing) {
        return prev.map((c) =>
          c.productId === p.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      const sellPrice = Number(p.sellingPrice);
      return [
        ...prev,
        {
          productId: p.id,
          productName: p.name,
          baseUnitId: p.baseUnitId,
          baseUnitAbbr: p.baseUnitAbbr,
          baseSellingPrice: sellPrice,
          availableBaseStock: Number(p.currentStock),
          unitId: p.baseUnitId,
          multiplier: 1,
          quantity: 1,
          unitPrice: sellPrice,
          discountAmount: 0,
        },
      ];
    });
  };

  const handlePrintReceipt = () => {
    document.body.classList.add('printing-receipt');
    const cleanup = () => {
      document.body.classList.remove('printing-receipt');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    // Fallback cleanup if browser doesn't fire afterprint
    setTimeout(cleanup, 1000);
  };

  const columns: ColumnDef<SaleDTO>[] = [
    {
      key: 'invoice',
      header: 'Invoice #',
      render: (r) => (
        <div>
          <p className="font-medium font-mono text-xs">{r.invoiceNumber}</p>
          <p className="text-xs text-muted-foreground">{formatDateTime(r.saleDate)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: 'Customer',
      render: (r) => (
        <div>
          <p className="font-medium">{r.customerName || 'Walk-in Customer'}</p>
          <p className="text-xs text-muted-foreground">Cashier: {r.cashierName}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Total / Profit',
      render: (r) => (
        <div className="tabular-nums text-xs">
          <p className="text-sm font-semibold">{formatCurrency(r.totalAmount)}</p>
          <p className="text-emerald-600 dark:text-emerald-400">
            Profit: {formatCurrency(r.grossProfit)}
          </p>
        </div>
      ),
    },
    {
      key: 'payment',
      header: 'Payment',
      render: (r) => (
        <div className="text-xs">
          <p>{r.paymentMethod}</p>
          {Number(r.balanceDue) > 0 ? (
            <p className="text-amber-600 font-medium">Due: {formatCurrency(r.balanceDue)}</p>
          ) : (
            <p className="text-muted-foreground">Paid in full</p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge
          variant={
            r.status === 'completed'
              ? 'success'
              : r.status === 'partially_paid'
                ? 'warning'
                : 'destructive'
          }
        >
          {r.status.replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) => (
        <Button variant="ghost" size="sm" onClick={() => setDetailId(r.id)}>
          <Eye className="h-4 w-4" />
          Receipt
        </Button>
      ),
    },
  ];

  const hasAnyReturn = Boolean(detail?.items?.some((it) => Number(it.quantityReturned) > 0));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales &amp; POS"
        description="Process grocery sales with automatic FEFO batch deduction, profit calculation, receipts, and returns."
        actions={
          canCreate ? (
            <Button
              onClick={() => {
                setCart([]);
                setCustomerId('walk_in');
                setOrderDiscount('0');
                setPaymentMethod(paymentMethods[0] ?? 'Cash');
                setPaidAmount('');
                setOverrideNegativeStock(false);
                setNotes('');
                setPosOpen(true);
              }}
            >
              <ShoppingCart className="h-4 w-4" />
              New Sale
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search invoice # or customer..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="partially_paid">Partially Paid</SelectItem>
            <SelectItem value="refunded">Refunded</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={salesRes?.data ?? []}
        getRowKey={(r) => r.id}
        loading={isLoading}
        page={salesRes?.meta?.page ?? 1}
        totalPages={salesRes?.meta?.totalPages ?? 1}
        total={salesRes?.meta?.total}
        onPageChange={setPage}
      />

      {/* POS / New Sale Modal */}
      <Dialog open={posOpen} onOpenChange={setPosOpen}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>New Sales Transaction</DialogTitle>
            <DialogDescription>
              Select products, adjust quantities and compatible units, choose customer, and record payment.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left: Product Picker */}
            <div className="space-y-3 lg:col-span-5 border-r pr-0 lg:pr-4">
              <Input
                placeholder="Search products by name/SKU..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
              />
              <div className="max-h-96 space-y-1.5 overflow-y-auto">
                {(productsRes?.data ?? []).map((p) => {
                  const outOfStock = Number(p.currentStock) <= 0 && !overrideNegativeStock;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => addToCart(p)}
                      className="flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:bg-muted disabled:opacity-50"
                    >
                      <div>
                        <p className="font-medium">{p.name}</p>
                        <p className="text-xs text-muted-foreground">
                          Stock: {formatQuantity(p.currentStock)} {p.baseUnitAbbr}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold tabular-nums">
                          {formatCurrency(p.sellingPrice)}
                        </p>
                        <Plus className="ml-auto h-3.5 w-3.5 text-primary" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Cart & Payment */}
            <div className="space-y-4 lg:col-span-7">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label className="text-xs">Customer</Label>
                  <Select value={customerId} onValueChange={setCustomerId}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="walk_in">Walk-in Customer</SelectItem>
                      {(customersRes?.data ?? [])
                        .filter((c) => c.customerType === 'regular')
                        .map((c) => (
                          <SelectItem key={c.id} value={String(c.id)}>
                            {c.fullName}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Payment Method</Label>
                  <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {paymentMethods.map((m) => (
                        <SelectItem key={m} value={m}>
                          {m}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="max-h-60 space-y-2 overflow-y-auto rounded-lg border p-2.5">
                {cart.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    Click products on the left to add items to this sale.
                  </p>
                ) : (
                  cart.map((item) => {
                    const compatible = getCompatibleUnits(
                      item.productId,
                      item.baseUnitId,
                      units,
                      conversions
                    );
                    const availInSelectedUnit =
                      item.multiplier > 0
                        ? item.availableBaseStock / item.multiplier
                        : item.availableBaseStock;
                    const activeUnitAbbr =
                      compatible.find((u) => u.unit.id === item.unitId)?.unit.abbreviation ??
                      item.baseUnitAbbr;

                    return (
                      <div
                        key={item.productId}
                        className="grid grid-cols-12 items-center gap-1.5 rounded-md bg-muted/30 p-2 text-xs"
                      >
                        <div className="col-span-4">
                          <p className="font-medium truncate">{item.productName}</p>
                          <p className="text-[11px] text-muted-foreground">
                            Avail: {formatQuantity(availInSelectedUnit)} {activeUnitAbbr}
                          </p>
                        </div>
                        <div className="col-span-2">
                          <Select
                            value={String(item.unitId)}
                            onValueChange={(v) => {
                              const nextUnitId = Number(v);
                              const opt = compatible.find((c) => c.unit.id === nextUnitId);
                              const nextMult = opt?.multiplierToBase ?? 1;
                              setCart((prev) =>
                                prev.map((c) =>
                                  c.productId === item.productId
                                    ? {
                                        ...c,
                                        unitId: nextUnitId,
                                        multiplier: nextMult,
                                        unitPrice: Number(
                                          (c.baseSellingPrice * nextMult).toFixed(2)
                                        ),
                                      }
                                    : c
                                )
                              );
                            }}
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {compatible.map((opt) => (
                                <SelectItem key={opt.unit.id} value={String(opt.unit.id)}>
                                  {opt.unit.abbreviation}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="col-span-2">
                          <Input
                            type="number"
                            step="0.001"
                            min="0.001"
                            title="Quantity"
                            className="h-8 text-xs"
                            value={item.quantity}
                            onChange={(e) =>
                              setCart((prev) =>
                                prev.map((c) =>
                                  c.productId === item.productId
                                    ? { ...c, quantity: Number(e.target.value) }
                                    : c
                                )
                              )
                            }
                          />
                        </div>
                        <div className="col-span-2">
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            title="Unit price"
                            className="h-8 text-xs"
                            value={item.unitPrice}
                            onChange={(e) =>
                              setCart((prev) =>
                                prev.map((c) =>
                                  c.productId === item.productId
                                    ? { ...c, unitPrice: Number(e.target.value) }
                                    : c
                                )
                              )
                            }
                          />
                        </div>
                        <div className="col-span-1 text-right font-semibold tabular-nums">
                          {formatQuantity(
                            Math.max(0, item.quantity * item.unitPrice - item.discountAmount)
                          )}
                        </div>
                        <div className="col-span-1 text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() =>
                              setCart((prev) =>
                                prev.filter((c) => c.productId !== item.productId)
                              )
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3 rounded-lg border bg-muted/30 p-3">
                {canDiscount ? (
                  <div className="space-y-1">
                    <Label className="text-xs">Order Discount</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      value={orderDiscount}
                      onChange={(e) => setOrderDiscount(e.target.value)}
                    />
                  </div>
                ) : null}
                <div className="space-y-1">
                  <Label className="text-xs">Paid Amount (blank = full)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder={totalAmount.toFixed(2)}
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                  />
                </div>
                <div className="flex flex-col justify-end text-right text-xs">
                  <span className="text-muted-foreground">
                    Subtotal: {formatCurrency(subtotal)}
                  </span>
                  {taxEnabled ? (
                    <span className="text-muted-foreground">
                      {taxLabel} ({taxRate}%): {formatCurrency(taxAmount)}
                    </span>
                  ) : null}
                  <span className="mt-0.5 text-lg font-bold tabular-nums text-primary">
                    {formatCurrency(totalAmount)}
                  </span>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 items-center">
                <Input
                  placeholder="Sale notes (optional)..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="text-xs"
                />
                {canOverrideNeg ? (
                  <div className="flex items-center justify-between rounded-lg border px-3 py-1.5">
                    <Label className="text-xs">Override Negative Stock</Label>
                    <Switch
                      checked={overrideNegativeStock}
                      onCheckedChange={setOverrideNegativeStock}
                    />
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setPosOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={cart.length === 0 || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending ? 'Processing...' : 'Complete Sale'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Receipt / Sale Details Modal */}
      <Dialog open={Boolean(detailId)} onOpenChange={(o) => !o && setDetailId(null)}>
        <DialogContent className="max-w-2xl">
          {detail ? (
            <div className="printable-receipt space-y-4">
              <div className="border-b pb-3 text-center">
                {settings?.businessLogoUrl ? (
                  <img
                    src={settings.businessLogoUrl}
                    alt={settings.businessName}
                    className="mx-auto mb-2 h-10 object-contain"
                  />
                ) : null}
                <h3 className="text-lg font-bold">{settings?.businessName ?? 'Murad Shop'}</h3>
                {settings?.receiptHeader ? (
                  <p className="text-xs text-muted-foreground">{settings.receiptHeader}</p>
                ) : null}
                {settings?.businessAddress || settings?.businessPhone ? (
                  <p className="text-xs text-muted-foreground">
                    {[settings.businessAddress, settings.businessPhone].filter(Boolean).join(' · ')}
                  </p>
                ) : null}
              </div>

              <DialogHeader>
                <DialogTitle className="flex items-center justify-between text-base">
                  <span className="font-mono">{detail.invoiceNumber}</span>
                  <Badge
                    variant={
                      detail.status === 'completed'
                        ? 'success'
                        : detail.status === 'partially_paid'
                          ? 'warning'
                          : 'destructive'
                    }
                  >
                    {detail.status.replace(/_/g, ' ')}
                  </Badge>
                </DialogTitle>
                <DialogDescription>
                  Customer: {detail.customerName || 'Walk-in Customer'} · Cashier:{' '}
                  {detail.cashierName} · {formatDateTime(detail.saleDate)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-1.5 rounded-lg border p-3">
                {detail.items?.map((it) => (
                  <div key={it.id} className="flex items-center justify-between text-sm">
                    <div>
                      <span className="font-medium">{it.productName}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {formatQuantity(it.quantity)} {it.unitAbbr} ×{' '}
                        {formatCurrency(it.unitPrice)}
                        {Number(it.quantityReturned) > 0
                          ? ` (${formatQuantity(it.quantityReturned)} returned)`
                          : ''}
                      </span>
                    </div>
                    <span className="tabular-nums font-medium">{formatCurrency(it.lineTotal)}</span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-lg bg-muted/40 p-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">
                    Subtotal: {formatCurrency(detail.subtotal)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Discount: {formatCurrency(detail.discountAmount)}
                  </p>
                  {showTaxOnReceipt || Number(detail.taxAmount) > 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {taxLabel}: {formatCurrency(detail.taxAmount)}
                    </p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">Method: {detail.paymentMethod}</p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="font-bold text-base">Total: {formatCurrency(detail.totalAmount)}</p>
                  <p className="text-xs text-emerald-600">
                    Paid: {formatCurrency(detail.paidAmount)}
                  </p>
                  {Number(detail.balanceDue) > 0 ? (
                    <p className="text-xs text-amber-600">
                      Balance Due: {formatCurrency(detail.balanceDue)}
                    </p>
                  ) : null}
                </div>
              </div>

              {settings?.receiptFooter ? (
                <p className="pt-1 text-center text-xs text-muted-foreground">
                  {settings.receiptFooter}
                </p>
              ) : null}

              <div className="no-print flex flex-wrap justify-end gap-2 pt-2">
                <Button variant="outline" size="sm" onClick={handlePrintReceipt}>
                  <Printer className="h-4 w-4" />
                  Print Receipt
                </Button>
                {canCollect &&
                Number(detail.balanceDue) > 0 &&
                detail.status === 'partially_paid' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPayAmt(detail.balanceDue);
                      setPayMethod(paymentMethods[0] ?? 'Cash');
                      setPayOpen(true);
                    }}
                  >
                    <Banknote className="h-4 w-4" />
                    Collect Payment
                  </Button>
                ) : null}
                {canRefund && detail.status !== 'refunded' && detail.status !== 'cancelled' ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const init: Record<number, string> = {};
                      detail.items?.forEach((it) => (init[it.id] = '0'));
                      setReturnQtys(init);
                      setReturnReason('');
                      setReturnOpen(true);
                    }}
                  >
                    <RotateCcw className="h-4 w-4" />
                    Return / Refund
                  </Button>
                ) : null}
                {canCancel &&
                !hasAnyReturn &&
                detail.status !== 'refunded' &&
                detail.status !== 'cancelled' ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      setCancelReason('');
                      setCancelOpen(true);
                    }}
                  >
                    <Ban className="h-4 w-4" />
                    Cancel Sale
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Collect Payment Modal */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Record Sale Payment</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              type="number"
              step="0.01"
              value={payAmt}
              onChange={(e) => setPayAmt(e.target.value)}
            />
            <Select value={payMethod} onValueChange={setPayMethod}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {paymentMethods.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => paymentMutation.mutate()} disabled={paymentMutation.isPending}>
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Sale Return Modal */}
      <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Process Sales Return</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {detail?.items?.map((it) => {
              const rem = Math.max(0, Number(it.quantity) - Number(it.quantityReturned));
              if (rem <= 0) return null;
              return (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-2 rounded-md border p-2.5"
                >
                  <div className="text-xs">
                    <p className="font-medium">{it.productName}</p>
                    <p className="text-muted-foreground">
                      Returnable: {formatQuantity(rem)} {it.unitAbbr}
                    </p>
                  </div>
                  <Input
                    type="number"
                    step="0.001"
                    className="w-28"
                    value={returnQtys[it.id] ?? '0'}
                    onChange={(e) =>
                      setReturnQtys((p) => ({ ...p, [it.id]: e.target.value }))
                    }
                  />
                </div>
              );
            })}
            <Textarea
              rows={2}
              placeholder="Return reason..."
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReturnOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={returnReason.trim().length < 3 || returnMutation.isPending}
              onClick={() => returnMutation.mutate()}
            >
              Confirm Refund
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Sale Modal */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Sale {detail?.invoiceNumber}</DialogTitle>
            <DialogDescription>
              Cancelling reverses stock back into inventory and clears any unpaid invoice balance.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Cancellation Reason</Label>
            <Textarea
              rows={3}
              placeholder="Explain why this sale is being cancelled..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>
              Keep Sale
            </Button>
            <Button
              variant="destructive"
              disabled={cancelReason.trim().length < 3 || cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              {cancelMutation.isPending ? 'Cancelling...' : 'Confirm Cancel'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
