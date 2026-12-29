import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Ban, Banknote, Eye, PackageCheck, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import {
  purchaseService,
  supplierService,
  type PurchaseDTO,
} from '@/services/operationsService';
import { productService, unitService } from '@/services/inventoryService';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useSettings } from '@/hooks/useSettings';
import { useFormatters } from '@/hooks/useFormatters';
import { getCompatibleUnits } from '@/lib/unitConversion';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, type ColumnDef } from '@/components/common/DataTable';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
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

interface DraftPurchaseLine {
  productId: string;
  unitId: string;
  quantityOrdered: number;
  unitPurchasePrice: number;
  batchNumber: string;
  expirationDate: string;
}

export function PurchasesPage() {
  const { hasPermission } = useAuth();
  const { paymentMethods } = useSettings();
  const { formatCurrency, formatDate, formatDateTime, formatQuantity } = useFormatters();
  const canManage = hasPermission('purchases:manage');
  const canReceive = hasPermission('purchases:receive');
  const canPay = hasPermission('purchases:pay');
  const canReturn = hasPermission('purchases:return');
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [poStatus, setPoStatus] = useState<'ordered' | 'draft'>('ordered');
  const [expectedDate, setExpectedDate] = useState('');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [additionalCosts, setAdditionalCosts] = useState('0');
  const [paidAmount, setPaidAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<DraftPurchaseLine[]>([
    { productId: '', unitId: '', quantityOrdered: 1, unitPurchasePrice: 0, batchNumber: '', expirationDate: '' },
  ]);

  const [detailId, setDetailId] = useState<number | null>(null);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [receiveLines, setReceiveLines] = useState<
    Record<number, { qty: string; batchNumber: string; expirationDate: string }>
  >({});
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [returnQtys, setReturnQtys] = useState<Record<number, string>>({});

  const { data: res, isLoading } = useQuery({
    queryKey: ['purchases', page, debouncedSearch, statusFilter],
    queryFn: () =>
      purchaseService.list({
        page,
        limit: 15,
        search: debouncedSearch || undefined,
        status: statusFilter,
      }),
  });

  const { data: suppliersRes } = useQuery({
    queryKey: ['suppliers', 'select'],
    queryFn: () => supplierService.list({ limit: 100, status: 'active' }),
  });

  const { data: productsRes } = useQuery({
    queryKey: ['products', 'select'],
    queryFn: () => productService.list({ limit: 100, status: 'active' }),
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
    queryKey: ['purchase-detail', detailId],
    queryFn: () => purchaseService.getById(detailId!),
    enabled: Boolean(detailId),
  });

  const products = productsRes?.data ?? [];
  const productMap = new Map(products.map((p) => [String(p.id), p]));

  const subtotal = lines.reduce(
    (sum, l) => sum + (Number(l.quantityOrdered) || 0) * (Number(l.unitPurchasePrice) || 0),
    0
  );
  const totalCost = Math.max(
    0,
    subtotal - (Number(discountAmount) || 0) + (Number(additionalCosts) || 0)
  );

  const createMutation = useMutation({
    mutationFn: () =>
      purchaseService.create({
        supplierId: Number(supplierId),
        status: poStatus,
        expectedDate: expectedDate || null,
        discountAmount: Number(discountAmount) || 0,
        additionalCosts: Number(additionalCosts) || 0,
        paidAmount: Number(paidAmount) || 0,
        paymentMethod,
        notes: notes || null,
        items: lines.map((l) => ({
          productId: Number(l.productId),
          unitId: l.unitId ? Number(l.unitId) : undefined,
          quantityOrdered: Number(l.quantityOrdered),
          unitPurchasePrice: Number(l.unitPurchasePrice),
          batchNumber: l.batchNumber || null,
          expirationDate: l.expirationDate || null,
        })),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Purchase order created');
      setCreateOpen(false);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create PO'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'ordered' | 'cancelled' }) =>
      purchaseService.updateStatus(id, status),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-detail', detailId] });
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(
        vars.status === 'ordered' ? 'Purchase order confirmed' : 'Purchase order cancelled'
      );
      setCancelConfirmOpen(false);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Status update failed'),
  });

  const receiveMutation = useMutation({
    mutationFn: () => {
      const items = Object.entries(receiveLines)
        .filter(([, v]) => Number(v.qty) > 0)
        .map(([itemId, v]) => ({
          purchaseItemId: Number(itemId),
          quantityReceived: Number(v.qty),
          batchNumber: v.batchNumber || null,
          expirationDate: v.expirationDate || null,
        }));
      return purchaseService.receive(detail!.id, { items });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-detail', detailId] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['batches'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Goods received into inventory');
      setReceiveOpen(false);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Receive failed'),
  });

  const paymentMutation = useMutation({
    mutationFn: () =>
      purchaseService.recordPayment(detail!.id, {
        amount: Number(payAmt),
        paymentMethod: payMethod,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-detail', detailId] });
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      toast.success('Supplier payment recorded');
      setPayOpen(false);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Payment failed'),
  });

  const returnMutation = useMutation({
    mutationFn: () => {
      const items = Object.entries(returnQtys)
        .filter(([, qty]) => Number(qty) > 0)
        .map(([itemId, qty]) => ({
          purchaseItemId: Number(itemId),
          quantityReturned: Number(qty),
        }));
      return purchaseService.processReturn(detail!.id, { reason: returnReason, items });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['purchases'] });
      queryClient.invalidateQueries({ queryKey: ['purchase-detail', detailId] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      toast.success('Purchase return processed');
      setReturnOpen(false);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Return failed'),
  });

  const openReceiveModal = () => {
    if (!detail?.items) return;
    const init: typeof receiveLines = {};
    for (const item of detail.items) {
      const rem = Math.max(0, Number(item.quantityOrdered) - Number(item.quantityReceived));
      init[item.id] = {
        qty: rem > 0 ? String(rem) : '0',
        batchNumber: item.batchNumber || '',
        expirationDate: item.expirationDate || '',
      };
    }
    setReceiveLines(init);
    setReceiveOpen(true);
  };

  const openReturnModal = () => {
    if (!detail?.items) return;
    const init: Record<number, string> = {};
    for (const item of detail.items) {
      init[item.id] = '0';
    }
    setReturnQtys(init);
    setReturnReason('');
    setReturnOpen(true);
  };

  const columns: ColumnDef<PurchaseDTO>[] = [
    {
      key: 'po',
      header: 'Purchase #',
      render: (r) => (
        <div>
          <p className="font-medium font-mono text-xs">{r.purchaseNumber}</p>
          <p className="text-xs text-muted-foreground">{formatDateTime(r.orderDate)}</p>
        </div>
      ),
    },
    {
      key: 'supplier',
      header: 'Supplier',
      render: (r) => <span className="font-medium">{r.supplierName}</span>,
    },
    {
      key: 'total',
      header: 'Total Cost',
      render: (r) => (
        <div className="tabular-nums text-xs">
          <p className="text-sm font-semibold">{formatCurrency(r.totalCost)}</p>
          <p className="text-muted-foreground">Due: {formatCurrency(r.balanceDue)}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge
          variant={
            r.status === 'received'
              ? 'success'
              : r.status === 'partially_received'
                ? 'warning'
                : r.status === 'cancelled'
                  ? 'destructive'
                  : 'secondary'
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
          Manage
        </Button>
      ),
    },
  ];

  const totalReceiveQty = Object.values(receiveLines).reduce(
    (s, v) => s + (Number(v.qty) || 0),
    0
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchase Management"
        description="Create purchase orders, receive partial or full deliveries into batches, record supplier payments, and handle returns."
        actions={
          canManage ? (
            <Button
              onClick={() => {
                setSupplierId('');
                setExpectedDate('');
                setDiscountAmount('0');
                setAdditionalCosts('0');
                setPaidAmount('0');
                setPaymentMethod(paymentMethods[0] ?? 'Cash');
                setNotes('');
                setLines([
                  {
                    productId: '',
                    unitId: '',
                    quantityOrdered: 1,
                    unitPurchasePrice: 0,
                    batchNumber: '',
                    expirationDate: '',
                  },
                ]);
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              New Purchase Order
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search PO # or supplier..."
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
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="ordered">Ordered</SelectItem>
            <SelectItem value="partially_received">Partially Received</SelectItem>
            <SelectItem value="received">Received</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={res?.data ?? []}
        getRowKey={(r) => r.id}
        loading={isLoading}
        page={res?.meta?.page ?? 1}
        totalPages={res?.meta?.totalPages ?? 1}
        total={res?.meta?.total}
        onPageChange={setPage}
      />

      {/* Create Purchase Order Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>Create Purchase Order</DialogTitle>
            <DialogDescription>
              Stock will only increase after goods are received into inventory.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1.5">
                <Label>Supplier</Label>
                <Select value={supplierId} onValueChange={setSupplierId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose supplier..." />
                  </SelectTrigger>
                  <SelectContent>
                    {(suppliersRes?.data ?? []).map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Initial Status</Label>
                <Select
                  value={poStatus}
                  onValueChange={(v) => setPoStatus(v as 'ordered' | 'draft')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ordered">Ordered (Confirmed)</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Expected Delivery</Label>
                <Input
                  type="date"
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Payment Method</Label>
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

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Order Items</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      {
                        productId: '',
                        unitId: '',
                        quantityOrdered: 1,
                        unitPurchasePrice: 0,
                        batchNumber: '',
                        expirationDate: '',
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Row
                </Button>
              </div>

              <div className="space-y-2">
                {lines.map((line, idx) => {
                  const selectedProd = productMap.get(line.productId);
                  const compatibleUnits = getCompatibleUnits(
                    selectedProd?.id,
                    selectedProd?.baseUnitId,
                    units,
                    conversions
                  );

                  return (
                    <div
                      key={idx}
                      className="grid gap-2 rounded-lg border p-2.5 sm:grid-cols-12 items-end"
                    >
                      <div className="sm:col-span-3 space-y-1">
                        <Label className="text-xs">Product</Label>
                        <Select
                          value={line.productId}
                          onValueChange={(val) => {
                            const p = productMap.get(val);
                            setLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      productId: val,
                                      unitId: p ? String(p.baseUnitId) : '',
                                      unitPurchasePrice: p ? Number(p.purchasePrice) : 0,
                                    }
                                  : row
                              )
                            );
                          }}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Product..." />
                          </SelectTrigger>
                          <SelectContent>
                            {products.map((p) => (
                              <SelectItem key={p.id} value={String(p.id)}>
                                {p.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <Label className="text-xs">Unit</Label>
                        <Select
                          value={line.unitId}
                          onValueChange={(val) => {
                            const opt = compatibleUnits.find((c) => String(c.unit.id) === val);
                            const mult = opt?.multiplierToBase ?? 1;
                            const baseCost = selectedProd ? Number(selectedProd.purchasePrice) : 0;
                            setLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      unitId: val,
                                      unitPurchasePrice:
                                        baseCost > 0
                                          ? Number((baseCost * mult).toFixed(2))
                                          : row.unitPurchasePrice,
                                    }
                                  : row
                              )
                            );
                          }}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Unit" />
                          </SelectTrigger>
                          <SelectContent>
                            {(compatibleUnits.length > 0
                              ? compatibleUnits.map((o) => o.unit)
                              : units
                            ).map((u) => (
                              <SelectItem key={u.id} value={String(u.id)}>
                                {u.abbreviation}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <Label className="text-xs">Qty</Label>
                        <Input
                          type="number"
                          step="0.001"
                          value={line.quantityOrdered}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, quantityOrdered: Number(e.target.value) }
                                  : row
                              )
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <Label className="text-xs">Unit Cost</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={line.unitPurchasePrice}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, unitPurchasePrice: Number(e.target.value) }
                                  : row
                              )
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-1 space-y-1">
                        <Label className="text-xs">Batch #</Label>
                        <Input
                          placeholder="Opt."
                          value={line.batchNumber}
                          onChange={(e) =>
                            setLines((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, batchNumber: e.target.value } : row
                              )
                            )
                          }
                        />
                      </div>
                      <div className="sm:col-span-2 flex items-end justify-between gap-1">
                        <div className="flex-1 space-y-1">
                          <Label className="text-xs">Expiry</Label>
                          <Input
                            type="date"
                            title="Expiration date (optional)"
                            value={line.expirationDate}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, expirationDate: e.target.value } : row
                                )
                              )
                            }
                          />
                        </div>
                        {lines.length > 1 ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              setLines((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4 rounded-lg border bg-muted/30 p-3">
              <div className="space-y-1">
                <Label className="text-xs">Discount</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Additional Costs</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={additionalCosts}
                  onChange={(e) => setAdditionalCosts(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Paid Now</Label>
                <Input
                  type="number"
                  step="0.01"
                  disabled={poStatus === 'draft'}
                  value={poStatus === 'draft' ? '0' : paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                />
              </div>
              <div className="flex flex-col justify-end text-right">
                <span className="text-xs text-muted-foreground">Total Purchase Cost</span>
                <span className="text-lg font-bold tabular-nums">{formatCurrency(totalCost)}</span>
              </div>
            </div>

            <div className="space-y-1">
              <Label>Notes</Label>
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={
                !supplierId ||
                lines.some((l) => !l.productId || l.quantityOrdered <= 0) ||
                createMutation.isPending
              }
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending ? 'Creating...' : 'Create Purchase Order'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Purchase Detail & Actions Modal */}
      <Dialog open={Boolean(detailId)} onOpenChange={(o) => !o && setDetailId(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{detail?.purchaseNumber ?? 'Purchase Order'}</DialogTitle>
            <DialogDescription>
              Supplier: {detail?.supplierName} · Status: {detail?.status.replace(/_/g, ' ')}
              {detail?.expectedDate ? ` · Expected: ${formatDate(detail.expectedDate)}` : ''}
            </DialogDescription>
          </DialogHeader>

          {detail ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Total Cost</p>
                  <p className="text-base font-bold tabular-nums">
                    {formatCurrency(detail.totalCost)}
                  </p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Paid</p>
                  <p className="text-base font-bold tabular-nums text-emerald-600">
                    {formatCurrency(detail.paidAmount)}
                  </p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Balance Due</p>
                  <p className="text-base font-bold tabular-nums text-amber-600">
                    {formatCurrency(detail.balanceDue)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {canManage && detail.status === 'draft' ? (
                  <Button
                    size="sm"
                    disabled={statusMutation.isPending}
                    onClick={() => statusMutation.mutate({ id: detail.id, status: 'ordered' })}
                  >
                    Mark as Ordered
                  </Button>
                ) : null}
                {canReceive &&
                (detail.status === 'ordered' || detail.status === 'partially_received') ? (
                  <Button size="sm" onClick={openReceiveModal}>
                    <PackageCheck className="h-4 w-4" />
                    Receive Goods
                  </Button>
                ) : null}
                {canPay &&
                detail.status !== 'draft' &&
                detail.status !== 'cancelled' &&
                Number(detail.balanceDue) > 0 ? (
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
                    Record Payment
                  </Button>
                ) : null}
                {canReturn &&
                (detail.status === 'partially_received' || detail.status === 'received') ? (
                  <Button size="sm" variant="outline" onClick={openReturnModal}>
                    <RotateCcw className="h-4 w-4" />
                    Purchase Return
                  </Button>
                ) : null}
                {canManage && (detail.status === 'draft' || detail.status === 'ordered') ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setCancelConfirmOpen(true)}
                  >
                    <Ban className="h-4 w-4" />
                    Cancel Order
                  </Button>
                ) : null}
              </div>

              <div className="space-y-2">
                <h4 className="text-sm font-semibold">Line Items</h4>
                {detail.items?.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between rounded-md border px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium">{it.productName}</p>
                      <p className="text-muted-foreground">
                        Ordered: {formatQuantity(it.quantityOrdered)} {it.unitAbbr} · Received:{' '}
                        {formatQuantity(it.quantityReceived)} · Returned:{' '}
                        {formatQuantity(it.quantityReturned)}
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="font-semibold">{formatCurrency(it.lineTotal)}</p>
                      <p className="text-muted-foreground">
                        @ {formatCurrency(it.unitPurchasePrice)} / {it.unitAbbr}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Receive Goods Modal */}
      <Dialog open={receiveOpen} onOpenChange={setReceiveOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Receive Purchased Goods</DialogTitle>
            <DialogDescription>
              Enter received quantities, batch numbers, and expiration dates (supports partial delivery).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 max-h-80 overflow-y-auto">
            {detail?.items?.map((it) => {
              const rem = Math.max(0, Number(it.quantityOrdered) - Number(it.quantityReceived));
              if (rem <= 0) return null;
              const entry = receiveLines[it.id] || {
                qty: '0',
                batchNumber: '',
                expirationDate: '',
              };
              return (
                <div key={it.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-4">
                  <div className="sm:col-span-1">
                    <p className="text-sm font-medium">{it.productName}</p>
                    <p className="text-xs text-muted-foreground">
                      Remaining: {formatQuantity(rem)} {it.unitAbbr}
                    </p>
                  </div>
                  <div>
                    <Label className="text-xs">Receive Qty ({it.unitAbbr})</Label>
                    <Input
                      type="number"
                      step="0.001"
                      value={entry.qty}
                      onChange={(e) =>
                        setReceiveLines((p) => ({
                          ...p,
                          [it.id]: { ...entry, qty: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Batch # (opt.)</Label>
                    <Input
                      value={entry.batchNumber}
                      onChange={(e) =>
                        setReceiveLines((p) => ({
                          ...p,
                          [it.id]: { ...entry, batchNumber: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div>
                    <Label className="text-xs">Expiry Date</Label>
                    <Input
                      type="date"
                      value={entry.expirationDate}
                      onChange={(e) =>
                        setReceiveLines((p) => ({
                          ...p,
                          [it.id]: { ...entry, expirationDate: e.target.value },
                        }))
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReceiveOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => receiveMutation.mutate()}
              disabled={totalReceiveQty <= 0 || receiveMutation.isPending}
            >
              {receiveMutation.isPending ? 'Receiving...' : 'Confirm Stock Receipt'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Supplier Payment Modal */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Record Supplier Payment</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Amount</Label>
              <Input type="number" step="0.01" value={payAmt} onChange={(e) => setPayAmt(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Method</Label>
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
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => paymentMutation.mutate()} disabled={paymentMutation.isPending}>
              Save Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Purchase Return Modal */}
      <Dialog open={returnOpen} onOpenChange={setReturnOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Process Purchase Return</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {detail?.items?.map((it) => {
              const returnable = Math.max(
                0,
                Number(it.quantityReceived) - Number(it.quantityReturned)
              );
              if (returnable <= 0) return null;
              return (
                <div key={it.id} className="flex items-center justify-between gap-3 rounded-md border p-2.5">
                  <div className="text-xs">
                    <p className="font-medium">{it.productName}</p>
                    <p className="text-muted-foreground">
                      Returnable: {formatQuantity(returnable)} {it.unitAbbr}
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
            <div className="space-y-1">
              <Label>Return Reason</Label>
              <Textarea
                rows={2}
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
              />
            </div>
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
              Confirm Return
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={cancelConfirmOpen}
        onOpenChange={setCancelConfirmOpen}
        title="Cancel Purchase Order"
        description={`Cancel ${detail?.purchaseNumber}? Any unpaid supplier payable from this order will be reversed.`}
        confirmLabel="Cancel Order"
        destructive
        loading={statusMutation.isPending}
        onConfirm={() =>
          detail && statusMutation.mutate({ id: detail.id, status: 'cancelled' })
        }
      />
    </div>
  );
}
