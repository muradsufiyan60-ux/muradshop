import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Search, SlidersHorizontal } from 'lucide-react';
import {
  inventoryService,
  productService,
  unitService,
} from '@/services/inventoryService';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useFormatters } from '@/hooks/useFormatters';
import { getCompatibleUnits } from '@/lib/unitConversion';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, type ColumnDef } from '@/components/common/DataTable';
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

const adjustmentSchema = z.object({
  productId: z.string().min(1, 'Select a product'),
  adjustmentType: z.enum(['addition', 'deduction', 'damaged', 'expired', 'correction', 'transfer']),
  quantity: z.coerce.number().positive('Quantity must be > 0'),
  unitId: z.string().optional(),
  locationFrom: z.string().trim().optional(),
  locationTo: z.string().trim().optional(),
  batchNumber: z.string().trim().optional(),
  expirationDate: z.string().trim().optional(),
  reason: z.string().trim().min(3, 'Reason is required (min 3 chars)'),
});

type AdjustmentValues = z.infer<typeof adjustmentSchema>;

interface InventoryRow {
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
}

export function InventoryPage() {
  const { hasPermission } = useAuth();
  const { formatCurrency, formatQuantity } = useFormatters();
  const canAdjust = hasPermission('inventory:adjust');
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [stockStatus, setStockStatus] = useState('all');
  const [adjustOpen, setAdjustOpen] = useState(false);

  const { data: invRes, isLoading } = useQuery({
    queryKey: ['inventory', page, debouncedSearch, stockStatus],
    queryFn: () =>
      inventoryService.list({
        page,
        limit: 15,
        search: debouncedSearch || undefined,
        stockStatus,
      }),
  });

  const { data: productOptionsRes } = useQuery({
    queryKey: ['products', 'for-adjustment'],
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

  const form = useForm<AdjustmentValues>({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: {
      productId: '',
      adjustmentType: 'addition',
      quantity: 1,
      unitId: 'base',
      locationFrom: '',
      locationTo: '',
      batchNumber: '',
      expirationDate: '',
      reason: '',
    },
  });

  const adjustType = form.watch('adjustmentType');
  const selectedProdId = form.watch('productId');
  const selectedProduct = (productOptionsRes?.data ?? []).find(
    (p) => String(p.id) === selectedProdId
  );
  const compatibleUnits = getCompatibleUnits(
    selectedProduct?.id,
    selectedProduct?.baseUnitId,
    units,
    conversions
  );

  const adjustMutation = useMutation({
    mutationFn: (values: AdjustmentValues) =>
      inventoryService.createAdjustment({
        productId: Number(values.productId),
        adjustmentType: values.adjustmentType,
        quantity: values.quantity,
        unitId: values.unitId && values.unitId !== 'base' ? Number(values.unitId) : undefined,
        locationFrom: values.locationFrom || null,
        locationTo: values.locationTo || null,
        batchNumber: values.batchNumber || null,
        expirationDate: values.expirationDate || null,
        reason: values.reason,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['stock-movements'] });
      queryClient.invalidateQueries({ queryKey: ['batches'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Stock adjustment recorded and movement logged');
      setAdjustOpen(false);
      form.reset();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Adjustment failed'),
  });

  const openAdjustForProduct = (row?: InventoryRow) => {
    form.reset({
      productId: row ? String(row.id) : '',
      adjustmentType: 'addition',
      quantity: 1,
      unitId: 'base',
      locationFrom: '',
      locationTo: '',
      batchNumber: '',
      expirationDate: '',
      reason: '',
    });
    setAdjustOpen(true);
  };

  const columns: ColumnDef<InventoryRow>[] = [
    {
      key: 'name',
      header: 'Product',
      render: (row) => (
        <div>
          <p className="font-medium">{row.name}</p>
          <p className="text-xs text-muted-foreground">
            {row.sku} · {row.categoryName}
          </p>
        </div>
      ),
    },
    {
      key: 'stock',
      header: 'On Hand',
      render: (row) => (
        <span className="tabular-nums font-semibold">
          {formatQuantity(row.currentStock)} {row.baseUnitAbbr}
        </span>
      ),
    },
    {
      key: 'min',
      header: 'Reorder Level',
      render: (row) => (
        <span className="tabular-nums text-muted-foreground">
          {formatQuantity(row.minStockLevel)} {row.baseUnitAbbr}
        </span>
      ),
    },
    {
      key: 'value',
      header: 'Inventory Value',
      render: (row) => (
        <span className="tabular-nums font-medium">{formatCurrency(row.stockValue)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => {
        const stock = Number(row.currentStock);
        const min = Number(row.minStockLevel);
        if (stock <= 0) return <Badge variant="destructive">Out of Stock</Badge>;
        if (stock <= min) return <Badge variant="warning">Low Stock</Badge>;
        return <Badge variant="success">Healthy</Badge>;
      },
    },
    {
      key: 'actions',
      header: 'Action',
      className: 'text-right',
      render: (row) =>
        canAdjust ? (
          <Button variant="outline" size="sm" onClick={() => openAdjustForProduct(row)}>
            Adjust
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Management"
        description="Monitor live stock levels, record additions, deductions, damaged or expired write-offs, and transfers."
        actions={
          canAdjust ? (
            <Button onClick={() => openAdjustForProduct()}>
              <SlidersHorizontal className="h-4 w-4" />
              Record Stock Adjustment
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search products..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>

        <Select
          value={stockStatus}
          onValueChange={(v) => {
            setStockStatus(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Stock Levels</SelectItem>
            <SelectItem value="in_stock">Healthy Stock</SelectItem>
            <SelectItem value="low_stock">Low Stock</SelectItem>
            <SelectItem value="out_of_stock">Out of Stock</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={invRes?.data ?? []}
        getRowKey={(r) => r.id}
        loading={isLoading}
        page={invRes?.meta?.page ?? 1}
        totalPages={invRes?.meta?.totalPages ?? 1}
        total={invRes?.meta?.total}
        onPageChange={setPage}
      />

      <Dialog open={adjustOpen} onOpenChange={setAdjustOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Record Stock Adjustment</DialogTitle>
            <DialogDescription>
              Every adjustment updates product stock atomically and writes an immutable stock movement record.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit((v) => adjustMutation.mutate(v))} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Product</Label>
              <Select
                value={selectedProdId}
                onValueChange={(v) => {
                  form.setValue('productId', v);
                  form.setValue('unitId', 'base');
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choose product..." />
                </SelectTrigger>
                <SelectContent>
                  {(productOptionsRes?.data ?? []).map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.name} ({formatQuantity(p.currentStock)} {p.baseUnitAbbr})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.formState.errors.productId ? (
                <p className="text-xs text-destructive">{form.formState.errors.productId.message}</p>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Adjustment Type</Label>
                <Select
                  value={adjustType}
                  onValueChange={(v) =>
                    form.setValue('adjustmentType', v as AdjustmentValues['adjustmentType'])
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="addition">Stock Addition</SelectItem>
                    <SelectItem value="deduction">Stock Deduction</SelectItem>
                    <SelectItem value="damaged">Damaged Goods</SelectItem>
                    <SelectItem value="expired">Expired Write-Off</SelectItem>
                    <SelectItem value="correction">Stock Count Correction</SelectItem>
                    <SelectItem value="transfer">Location Transfer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{adjustType === 'correction' ? 'New Stock Qty' : 'Quantity'}</Label>
                <Input type="number" step="0.001" {...form.register('quantity')} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Unit (compatible with product base unit)</Label>
              <Select
                value={form.watch('unitId') || 'base'}
                onValueChange={(v) => form.setValue('unitId', v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="base">
                    {selectedProduct
                      ? `${selectedProduct.baseUnitName} (${selectedProduct.baseUnitAbbr}) — Base`
                      : 'Product Base Unit'}
                  </SelectItem>
                  {compatibleUnits
                    .filter((opt) => opt.unit.id !== selectedProduct?.baseUnitId)
                    .map((opt) => (
                      <SelectItem key={opt.unit.id} value={String(opt.unit.id)}>
                        {opt.unit.name} ({opt.unit.abbreviation}) · ×{opt.multiplierToBase}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            {adjustType === 'transfer' ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>From Location</Label>
                  <Input placeholder="e.g., Main Warehouse" {...form.register('locationFrom')} />
                </div>
                <div className="space-y-1.5">
                  <Label>To Location</Label>
                  <Input placeholder="e.g., Shop Floor" {...form.register('locationTo')} />
                </div>
              </div>
            ) : null}

            {adjustType === 'addition' ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Batch # (optional)</Label>
                  <Input placeholder="Auto-generated" {...form.register('batchNumber')} />
                </div>
                <div className="space-y-1.5">
                  <Label>Expiration Date (optional)</Label>
                  <Input type="date" {...form.register('expirationDate')} />
                </div>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label>Reason / Audit Notes</Label>
              <Textarea
                rows={2}
                placeholder="Explain why this adjustment is being recorded..."
                {...form.register('reason')}
              />
              {form.formState.errors.reason ? (
                <p className="text-xs text-destructive">{form.formState.errors.reason.message}</p>
              ) : null}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAdjustOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={adjustMutation.isPending}>
                {adjustMutation.isPending ? 'Recording...' : 'Submit Adjustment'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
