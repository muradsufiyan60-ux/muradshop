import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import {
  Download,
  Eye,
  Package,
  PackagePlus,
  Pencil,
  Plus,
  Ruler,
  Scale,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  categoryService,
  productService,
  unitService,
  type ProductDTO,
} from '@/services/inventoryService';
import { supplierService } from '@/services/operationsService';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useSettings } from '@/hooks/useSettings';
import { useFormatters } from '@/hooks/useFormatters';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, type ColumnDef } from '@/components/common/DataTable';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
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

const productFormSchema = z.object({
  name: z.string().trim().min(2, 'Product name is required').max(180),
  sku: z.string().trim().min(2, 'SKU is required').max(80),
  barcode: z.string().trim().max(80).optional(),
  imageUrl: z.string().trim().max(1000).optional(),
  description: z.string().trim().max(1500).optional(),
  categoryId: z.string().min(1, 'Category is required'),
  supplierId: z.string().optional(),
  baseUnitId: z.string().min(1, 'Unit is required'),
  purchasePrice: z.coerce.number().min(0, 'Must be >= 0'),
  sellingPrice: z.coerce.number().min(0, 'Must be >= 0'),
  initialStock: z.coerce.number().min(0).default(0),
  minStockLevel: z.coerce.number().min(0).default(10),
  trackExpiration: z.boolean().default(true),
  status: z.enum(['active', 'inactive', 'archived']).default('active'),
  initialBatchNumber: z.string().trim().max(80).optional(),
  initialExpirationDate: z.string().trim().optional(),
});

type ProductFormValues = z.infer<typeof productFormSchema>;

function parseCsvRow(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

export function ProductsPage() {
  const { hasPermission } = useAuth();
  const { defaultLowStockThreshold } = useSettings();
  const { formatCurrency, formatDate, formatQuantity } = useFormatters();
  const canManage = hasPermission('products:manage');
  const canImportExport = hasPermission('products:import_export');
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockStatusFilter, setStockStatusFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('active');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductDTO | null>(null);
  const [detailProductId, setDetailProductId] = useState<number | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ProductDTO | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');

  // Units & global conversions dialog
  const [unitsOpen, setUnitsOpen] = useState(false);
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitAbbr, setNewUnitAbbr] = useState('');
  const [newUnitType, setNewUnitType] = useState<'weight' | 'volume' | 'count' | 'packaging'>(
    'packaging'
  );
  const [globalConvFrom, setGlobalConvFrom] = useState('');
  const [globalConvTo, setGlobalConvTo] = useState('');
  const [globalConvFactor, setGlobalConvFactor] = useState('');

  // Conversion sub-form inside detail dialog
  const [convFromUnitId, setConvFromUnitId] = useState('');
  const [convFactor, setConvFactor] = useState('');

  const { data: productsRes, isLoading } = useQuery({
    queryKey: [
      'products',
      page,
      debouncedSearch,
      categoryFilter,
      stockStatusFilter,
      statusFilter,
      sortBy,
      sortOrder,
    ],
    queryFn: () =>
      productService.list({
        page,
        limit: 15,
        search: debouncedSearch || undefined,
        categoryId: categoryFilter !== 'all' ? categoryFilter : undefined,
        stockStatus: stockStatusFilter,
        status: statusFilter,
        sortBy,
        sortOrder,
      }),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ['categories', 'active'],
    queryFn: () => categoryService.list({ status: 'active' }),
  });

  const { data: suppliersRes } = useQuery({
    queryKey: ['suppliers', 'select'],
    queryFn: () => supplierService.list({ limit: 100, status: 'active' }),
  });

  const { data: units = [] } = useQuery({
    queryKey: ['units'],
    queryFn: unitService.listUnits,
  });

  const { data: allConversions = [] } = useQuery({
    queryKey: ['unit-conversions', 'all'],
    queryFn: () => unitService.listConversions(),
    enabled: unitsOpen,
  });

  const { data: productDetail, isLoading: detailLoading } = useQuery({
    queryKey: ['product-detail', detailProductId],
    queryFn: () => productService.getById(detailProductId!),
    enabled: Boolean(detailProductId),
  });

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      name: '',
      sku: '',
      barcode: '',
      imageUrl: '',
      description: '',
      categoryId: '',
      supplierId: 'none',
      baseUnitId: '',
      purchasePrice: 0,
      sellingPrice: 0,
      initialStock: 0,
      minStockLevel: defaultLowStockThreshold,
      trackExpiration: true,
      status: 'active',
      initialBatchNumber: '',
      initialExpirationDate: '',
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (values: ProductFormValues) => {
      const basePayload = {
        name: values.name,
        sku: values.sku,
        barcode: values.barcode || null,
        imageUrl: values.imageUrl || null,
        description: values.description || null,
        categoryId: Number(values.categoryId),
        supplierId:
          values.supplierId && values.supplierId !== 'none' ? Number(values.supplierId) : null,
        baseUnitId: Number(values.baseUnitId),
        purchasePrice: values.purchasePrice,
        sellingPrice: values.sellingPrice,
        minStockLevel: values.minStockLevel,
        trackExpiration: values.trackExpiration,
        status: values.status,
      };
      if (editingProduct) {
        return productService.update(editingProduct.id, basePayload);
      }
      return productService.create({
        ...basePayload,
        initialStock: values.initialStock,
        initialBatchNumber: values.initialBatchNumber || null,
        initialExpirationDate: values.initialExpirationDate || null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(editingProduct ? 'Product updated' : 'Product created');
      setFormOpen(false);
      setEditingProduct(null);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed'),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: number) => productService.remove(id, false),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      toast.success('Product archived');
      setArchiveTarget(null);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Archive failed'),
  });

  const addConversionMutation = useMutation({
    mutationFn: async () => {
      if (!productDetail || !convFromUnitId || !convFactor) return;
      return unitService.createConversion({
        productId: productDetail.id,
        fromUnitId: Number(convFromUnitId),
        toUnitId: productDetail.baseUnitId,
        conversionFactor: Number(convFactor),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['product-detail', detailProductId] });
      queryClient.invalidateQueries({ queryKey: ['unit-conversions'] });
      setConvFromUnitId('');
      setConvFactor('');
      toast.success('Packaging unit conversion added');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to add conversion'),
  });

  const deleteConversionMutation = useMutation({
    mutationFn: (id: number) => unitService.deleteConversion(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['product-detail', detailProductId] });
      queryClient.invalidateQueries({ queryKey: ['unit-conversions'] });
      toast.success('Conversion removed');
    },
  });

  const createUnitMutation = useMutation({
    mutationFn: () =>
      unitService.createUnit({
        name: newUnitName.trim(),
        abbreviation: newUnitAbbr.trim(),
        unitType: newUnitType,
        isBaseUnit: newUnitType !== 'packaging',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['units'] });
      setNewUnitName('');
      setNewUnitAbbr('');
      toast.success('Unit created');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Unit creation failed'),
  });

  const createGlobalConvMutation = useMutation({
    mutationFn: () =>
      unitService.createConversion({
        productId: null,
        fromUnitId: Number(globalConvFrom),
        toUnitId: Number(globalConvTo),
        conversionFactor: Number(globalConvFactor),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['unit-conversions'] });
      setGlobalConvFrom('');
      setGlobalConvTo('');
      setGlobalConvFactor('');
      toast.success('Global conversion added');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to add conversion'),
  });

  const importMutation = useMutation({
    mutationFn: async () => {
      const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) throw new Error('Provide header row and at least one product row.');

      const catMap = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]));
      const unitMap = new Map(units.map((u) => [u.abbreviation.toLowerCase(), u.id]));
      const fallbackCatId = categories[0]?.id;
      const fallbackUnitId = units[0]?.id;
      if (!fallbackCatId || !fallbackUnitId) {
        throw new Error('Categories and units must exist before importing products.');
      }

      const items = lines.slice(1).map((line, index) => {
        const cols = parseCsvRow(line);
        const [name, sku, catName, unitAbbr, purchasePrice, sellingPrice, initialStock, minStock] =
          cols;
        if (!name || !sku) {
          throw new Error(`Row ${index + 2} is missing required product name or SKU.`);
        }
        return {
          name,
          sku,
          categoryId: catMap.get((catName || '').toLowerCase()) ?? fallbackCatId,
          baseUnitId: unitMap.get((unitAbbr || '').toLowerCase()) ?? fallbackUnitId,
          purchasePrice: Math.max(0, Number(purchasePrice || 0) || 0),
          sellingPrice: Math.max(0, Number(sellingPrice || 0) || 0),
          initialStock: Math.max(0, Number(initialStock || 0) || 0),
          minStockLevel: Math.max(0, Number(minStock || defaultLowStockThreshold) || 10),
          trackExpiration: true,
          status: 'active',
        };
      });

      return productService.importBulk(items);
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(`Imported ${res.importedCount} product(s)`);
      setImportOpen(false);
      setCsvText('');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Import failed'),
  });

  const handleExportCsv = async () => {
    try {
      const rows = await productService.exportAll();
      if (!rows.length) {
        toast.info('No products available to export.');
        return;
      }
      const headers = Object.keys(rows[0]);
      const csv = [
        headers.join(','),
        ...rows.map((r) =>
          headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')
        ),
      ].join('\n');

      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `murad-shop-products-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Products exported to CSV');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed');
    }
  };

  const handleDownloadTemplate = () => {
    const sample =
      'name,sku,category,unitAbbr,purchasePrice,sellingPrice,initialStock,minStockLevel\n' +
      'Red Onions 1kg,VEG-ONN-001,Onions,kg,45.00,65.00,50,10\n' +
      'Basmati Rice 5kg,GRN-RIC-001,Rice,bag,620.00,780.00,25,5';
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'murad-shop-products-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const openCreate = () => {
    setEditingProduct(null);
    form.reset({
      name: '',
      sku: '',
      barcode: '',
      imageUrl: '',
      description: '',
      categoryId: categories[0] ? String(categories[0].id) : '',
      supplierId: 'none',
      baseUnitId: units[0] ? String(units[0].id) : '',
      purchasePrice: 0,
      sellingPrice: 0,
      initialStock: 0,
      minStockLevel: defaultLowStockThreshold,
      trackExpiration: true,
      status: 'active',
      initialBatchNumber: '',
      initialExpirationDate: '',
    });
    setFormOpen(true);
  };

  const openEdit = (p: ProductDTO) => {
    setEditingProduct(p);
    form.reset({
      name: p.name,
      sku: p.sku,
      barcode: p.barcode ?? '',
      imageUrl: p.imageUrl ?? '',
      description: p.description ?? '',
      categoryId: String(p.categoryId),
      supplierId: p.supplierId ? String(p.supplierId) : 'none',
      baseUnitId: String(p.baseUnitId),
      purchasePrice: Number(p.purchasePrice),
      sellingPrice: Number(p.sellingPrice),
      initialStock: Number(p.currentStock),
      minStockLevel: Number(p.minStockLevel),
      trackExpiration: p.trackExpiration,
      status: p.status,
      initialBatchNumber: '',
      initialExpirationDate: '',
    });
    setFormOpen(true);
  };

  const unitMap = new Map(units.map((u) => [u.id, u]));
  const globalConversions = allConversions.filter((c) => c.productId === null);

  const columns: ColumnDef<ProductDTO>[] = [
    {
      key: 'name',
      header: 'Product',
      render: (row) => (
        <div className="flex items-center gap-3">
          {row.imageUrl ? (
            <img
              src={row.imageUrl}
              alt={row.name}
              className="h-9 w-9 shrink-0 rounded-md border object-cover"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-muted/50 text-muted-foreground">
              <Package className="h-4 w-4" />
            </div>
          )}
          <div>
            <p className="font-medium text-foreground">{row.name}</p>
            <p className="text-xs text-muted-foreground">
              SKU: {row.sku} {row.barcode ? `· ${row.barcode}` : ''}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => (
        <div>
          <Badge variant="outline">{row.categoryName}</Badge>
          {row.supplierName ? (
            <p className="mt-1 text-[11px] text-muted-foreground">{row.supplierName}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'prices',
      header: 'Cost / Selling',
      render: (row) => (
        <div className="tabular-nums text-xs">
          <p className="font-semibold text-sm text-foreground">
            {formatCurrency(row.sellingPrice)}
          </p>
          <p className="text-muted-foreground">Cost: {formatCurrency(row.purchasePrice)}</p>
        </div>
      ),
    },
    {
      key: 'stock',
      header: 'Current Stock',
      render: (row) => {
        const stock = Number(row.currentStock);
        const min = Number(row.minStockLevel);
        return (
          <div className="flex items-center gap-2">
            <span className="tabular-nums font-semibold">
              {formatQuantity(row.currentStock)} {row.baseUnitAbbr}
            </span>
            {row.status !== 'active' ? (
              <Badge variant="secondary">{row.status}</Badge>
            ) : stock <= 0 ? (
              <Badge variant="destructive">Out</Badge>
            ) : stock <= min ? (
              <Badge variant="warning">Low</Badge>
            ) : (
              <Badge variant="success">OK</Badge>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (row) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setDetailProductId(row.id)}
            title="Details & Units"
          >
            <Eye className="h-4 w-4" />
          </Button>
          {canManage ? (
            <>
              <Button variant="ghost" size="icon" onClick={() => openEdit(row)} title="Edit">
                <Pencil className="h-4 w-4" />
              </Button>
              {row.status !== 'archived' ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setArchiveTarget(row)}
                  title="Archive"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Catalog"
        description="Manage grocery items, pricing, units of measurement, packaging conversions, and stock thresholds."
        actions={
          <div className="flex flex-wrap gap-2">
            {canManage ? (
              <Button variant="outline" onClick={() => setUnitsOpen(true)}>
                <Ruler className="h-4 w-4" />
                Units &amp; Conversions
              </Button>
            ) : null}
            {canImportExport ? (
              <>
                <Button variant="outline" onClick={() => setImportOpen(true)}>
                  <Upload className="h-4 w-4" />
                  Import CSV
                </Button>
                <Button variant="outline" onClick={handleExportCsv}>
                  <Download className="h-4 w-4" />
                  Export CSV
                </Button>
              </>
            ) : null}
            {canManage ? (
              <Button onClick={openCreate}>
                <PackagePlus className="h-4 w-4" />
                Add Product
              </Button>
            ) : null}
          </div>
        }
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, SKU, or barcode..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>

        <Select
          value={categoryFilter}
          onValueChange={(v) => {
            setCategoryFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="All Categories" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={String(c.id)}>
                {c.parentName ? `${c.parentName} › ${c.name}` : c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={stockStatusFilter}
          onValueChange={(v) => {
            setStockStatusFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-[140px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Stock</SelectItem>
            <SelectItem value="in_stock">In Stock</SelectItem>
            <SelectItem value="low_stock">Low Stock</SelectItem>
            <SelectItem value="out_of_stock">Out of Stock</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-[130px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
            <SelectItem value="all">All Status</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={`${sortBy}:${sortOrder}`}
          onValueChange={(v) => {
            const [col, dir] = v.split(':');
            setSortBy(col);
            setSortOrder(dir as 'asc' | 'desc');
          }}
        >
          <SelectTrigger className="w-[165px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="createdAt:desc">Newest First</SelectItem>
            <SelectItem value="name:asc">Name (A-Z)</SelectItem>
            <SelectItem value="sellingPrice:desc">Price (High-Low)</SelectItem>
            <SelectItem value="currentStock:asc">Stock (Low-High)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={productsRes?.data ?? []}
        getRowKey={(r) => r.id}
        loading={isLoading}
        page={productsRes?.meta?.page ?? 1}
        totalPages={productsRes?.meta?.totalPages ?? 1}
        total={productsRes?.meta?.total}
        onPageChange={setPage}
        emptyTitle="No products found"
        emptyDescription="Add your first grocery product or adjust the active filters."
      />

      {/* Create / Edit Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingProduct ? 'Edit Product' : 'Add New Product'}</DialogTitle>
            <DialogDescription>
              Configure pricing, base unit of measurement, preferred supplier, and stock rules.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Product Name</Label>
                <Input placeholder="e.g., Basmati Rice 5kg" {...form.register('name')} />
                {form.formState.errors.name ? (
                  <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label>Unique SKU</Label>
                <Input placeholder="e.g., RICE-BAS-001" {...form.register('sku')} />
                {form.formState.errors.sku ? (
                  <p className="text-xs text-destructive">{form.formState.errors.sku.message}</p>
                ) : null}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={form.watch('categoryId')}
                  onValueChange={(v) => form.setValue('categoryId', v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.parentName ? `${c.parentName} › ${c.name}` : c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Base Unit</Label>
                <Select
                  value={form.watch('baseUnitId')}
                  onValueChange={(v) => form.setValue('baseUnitId', v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select base unit" />
                  </SelectTrigger>
                  <SelectContent>
                    {units.map((u) => (
                      <SelectItem key={u.id} value={String(u.id)}>
                        {u.name} ({u.abbreviation})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Preferred Supplier</Label>
                <Select
                  value={form.watch('supplierId') || 'none'}
                  onValueChange={(v) => form.setValue('supplierId', v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Optional" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {(suppliersRes?.data ?? []).map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Purchase Price</Label>
                <Input type="number" step="0.01" {...form.register('purchasePrice')} />
              </div>
              <div className="space-y-1.5">
                <Label>Selling Price</Label>
                <Input type="number" step="0.01" {...form.register('sellingPrice')} />
              </div>
              <div className="space-y-1.5">
                <Label>Min Stock Level</Label>
                <Input type="number" step="0.001" {...form.register('minStockLevel')} />
              </div>
            </div>

            {!editingProduct ? (
              <div className="grid gap-4 rounded-lg border bg-muted/30 p-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>Opening Stock</Label>
                  <Input type="number" step="0.001" {...form.register('initialStock')} />
                </div>
                <div className="space-y-1.5">
                  <Label>Opening Batch # (opt.)</Label>
                  <Input placeholder="Auto-generated" {...form.register('initialBatchNumber')} />
                </div>
                <div className="space-y-1.5">
                  <Label>Expiration Date (opt.)</Label>
                  <Input type="date" {...form.register('initialExpirationDate')} />
                </div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label>Catalog Status</Label>
                <Select
                  value={form.watch('status')}
                  onValueChange={(v) =>
                    form.setValue('status', v as 'active' | 'inactive' | 'archived')
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                    <SelectItem value="archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Barcode (optional)</Label>
                <Input placeholder="EAN / UPC barcode" {...form.register('barcode')} />
              </div>
              <div className="space-y-1.5">
                <Label>Image URL (optional)</Label>
                <Input placeholder="https://..." {...form.register('imageUrl')} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Description</Label>
              <Textarea rows={2} placeholder="Product notes..." {...form.register('description')} />
            </div>

            <div className="flex items-center justify-between rounded-lg border px-3 py-2">
              <div>
                <p className="text-sm font-medium">Expiration Tracking</p>
                <p className="text-xs text-muted-foreground">
                  Enable batch expiry alerts and FEFO allocation for perishable food items.
                </p>
              </div>
              <Switch
                checked={form.watch('trackExpiration')}
                onCheckedChange={(checked) => form.setValue('trackExpiration', checked)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving...' : editingProduct ? 'Save Changes' : 'Create Product'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Product Details + Packaging Unit Conversion Modal */}
      <Dialog open={Boolean(detailProductId)} onOpenChange={(o) => !o && setDetailProductId(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{productDetail?.name ?? 'Product Details'}</DialogTitle>
            <DialogDescription>
              SKU: {productDetail?.sku} · Base Unit: {productDetail?.baseUnitName} (
              {productDetail?.baseUnitAbbr})
              {productDetail?.supplierName ? ` · Supplier: ${productDetail.supplierName}` : ''}
            </DialogDescription>
          </DialogHeader>

          {detailLoading || !productDetail ? (
            <p className="text-sm text-muted-foreground">Loading details...</p>
          ) : (
            <div className="space-y-5">
              {productDetail.imageUrl ? (
                <img
                  src={productDetail.imageUrl}
                  alt={productDetail.name}
                  className="h-28 w-28 rounded-lg border object-cover"
                />
              ) : null}

              <div className="grid grid-cols-3 gap-3 text-sm">
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Current Stock</p>
                  <p className="mt-1 text-lg font-bold tabular-nums">
                    {formatQuantity(productDetail.currentStock)} {productDetail.baseUnitAbbr}
                  </p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Purchase Price</p>
                  <p className="mt-1 text-lg font-bold tabular-nums">
                    {formatCurrency(productDetail.purchasePrice)}
                  </p>
                </div>
                <div className="rounded-lg border p-3">
                  <p className="text-xs text-muted-foreground">Selling Price</p>
                  <p className="mt-1 text-lg font-bold tabular-nums">
                    {formatCurrency(productDetail.sellingPrice)}
                  </p>
                </div>
              </div>

              {/* Packaging Conversions */}
              <div className="space-y-2 rounded-lg border p-4">
                <div className="flex items-center gap-2">
                  <Scale className="h-4 w-4 text-primary" />
                  <h4 className="text-sm font-semibold">Packaging &amp; Unit Conversions</h4>
                </div>
                <p className="text-xs text-muted-foreground">
                  Define explicit conversions (e.g., 1 Carton = 24 {productDetail.baseUnitAbbr}) before using alternate units in purchases or sales.
                </p>

                {productDetail.conversions.length > 0 ? (
                  <div className="space-y-1.5 pt-1">
                    {productDetail.conversions.map((conv) => {
                      const from = unitMap.get(conv.fromUnitId);
                      const to = unitMap.get(conv.toUnitId);
                      return (
                        <div
                          key={conv.id}
                          className="flex items-center justify-between rounded-md bg-muted/40 px-3 py-1.5 text-sm"
                        >
                          <span>
                            1 <strong>{from?.name ?? conv.fromUnitId}</strong> ={' '}
                            <strong className="tabular-nums">{Number(conv.conversionFactor)}</strong>{' '}
                            {to?.abbreviation ?? conv.toUnitId}
                          </span>
                          {canManage ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => deleteConversionMutation.mutate(conv.id)}
                            >
                              Remove
                            </Button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground italic">
                    No product-specific conversions configured yet.
                  </p>
                )}

                {canManage ? (
                  <div className="flex flex-wrap items-end gap-2 pt-2">
                    <div className="min-w-[160px] flex-1">
                      <Label className="text-xs">Purchase/Sale Unit</Label>
                      <Select value={convFromUnitId} onValueChange={setConvFromUnitId}>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose unit..." />
                        </SelectTrigger>
                        <SelectContent>
                          {units
                            .filter((u) => u.id !== productDetail.baseUnitId)
                            .map((u) => (
                              <SelectItem key={u.id} value={String(u.id)}>
                                {u.name} ({u.abbreviation})
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="w-[140px]">
                      <Label className="text-xs">
                        Equals ({productDetail.baseUnitAbbr})
                      </Label>
                      <Input
                        type="number"
                        step="0.001"
                        placeholder="e.g., 24"
                        value={convFactor}
                        onChange={(e) => setConvFactor(e.target.value)}
                      />
                    </div>
                    <Button
                      size="sm"
                      disabled={!convFromUnitId || !convFactor || addConversionMutation.isPending}
                      onClick={() => addConversionMutation.mutate()}
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </Button>
                  </div>
                ) : null}
              </div>

              {/* Active Batches */}
              <div className="space-y-2">
                <h4 className="text-sm font-semibold">Batches ({productDetail.batches.length})</h4>
                {productDetail.batches.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No stock batches recorded.</p>
                ) : (
                  <div className="space-y-1.5">
                    {productDetail.batches.slice(0, 5).map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between rounded-md border px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-medium">{b.batchNumber}</span> · Exp:{' '}
                          {b.expirationDate ? formatDate(b.expirationDate) : 'No expiry'}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="tabular-nums font-medium">
                            {formatQuantity(b.quantityRemaining)} {productDetail.baseUnitAbbr}
                          </span>
                          <Badge variant={b.status === 'active' ? 'success' : 'secondary'}>
                            {b.status}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Units & Global Conversions Modal */}
      <Dialog open={unitsOpen} onOpenChange={setUnitsOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Product Units &amp; Global Conversions</DialogTitle>
            <DialogDescription>
              Create custom units of measurement and manage standard cross-unit conversions.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            <div className="space-y-2">
              <h4 className="text-sm font-semibold">Available Units ({units.length})</h4>
              <div className="flex flex-wrap gap-1.5">
                {units.map((u) => (
                  <Badge key={u.id} variant="outline" className="text-xs">
                    {u.name} ({u.abbreviation}) · {u.unitType}
                  </Badge>
                ))}
              </div>
              <div className="grid gap-2 pt-2 sm:grid-cols-4 items-end">
                <div>
                  <Label className="text-xs">Unit Name</Label>
                  <Input
                    placeholder="e.g., Sack 50kg"
                    value={newUnitName}
                    onChange={(e) => setNewUnitName(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">Abbreviation</Label>
                  <Input
                    placeholder="e.g., sack"
                    value={newUnitAbbr}
                    onChange={(e) => setNewUnitAbbr(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="text-xs">Type</Label>
                  <Select
                    value={newUnitType}
                    onValueChange={(v) => setNewUnitType(v as typeof newUnitType)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="weight">Weight</SelectItem>
                      <SelectItem value="volume">Volume</SelectItem>
                      <SelectItem value="count">Count</SelectItem>
                      <SelectItem value="packaging">Packaging</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  size="sm"
                  disabled={!newUnitName.trim() || !newUnitAbbr.trim() || createUnitMutation.isPending}
                  onClick={() => createUnitMutation.mutate()}
                >
                  <Plus className="h-4 w-4" />
                  Add Unit
                </Button>
              </div>
            </div>

            <div className="space-y-2 border-t pt-4">
              <h4 className="text-sm font-semibold">Global Unit Conversions</h4>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {globalConversions.map((conv) => (
                  <div
                    key={conv.id}
                    className="flex items-center justify-between rounded-md bg-muted/40 px-3 py-1.5 text-xs"
                  >
                    <span>
                      1 <strong>{conv.fromUnit?.name ?? conv.fromUnitId}</strong> ={' '}
                      <strong className="tabular-nums">{Number(conv.conversionFactor)}</strong>{' '}
                      {conv.toUnit?.abbreviation ?? conv.toUnitId}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteConversionMutation.mutate(conv.id)}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
              <div className="grid gap-2 pt-2 sm:grid-cols-4 items-end">
                <div>
                  <Label className="text-xs">From Unit</Label>
                  <Select value={globalConvFrom} onValueChange={setGlobalConvFrom}>
                    <SelectTrigger>
                      <SelectValue placeholder="From..." />
                    </SelectTrigger>
                    <SelectContent>
                      {units.map((u) => (
                        <SelectItem key={u.id} value={String(u.id)}>
                          {u.name} ({u.abbreviation})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">To Unit</Label>
                  <Select value={globalConvTo} onValueChange={setGlobalConvTo}>
                    <SelectTrigger>
                      <SelectValue placeholder="To..." />
                    </SelectTrigger>
                    <SelectContent>
                      {units.map((u) => (
                        <SelectItem key={u.id} value={String(u.id)}>
                          {u.name} ({u.abbreviation})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Factor</Label>
                  <Input
                    type="number"
                    step="0.001"
                    placeholder="e.g., 1000"
                    value={globalConvFactor}
                    onChange={(e) => setGlobalConvFactor(e.target.value)}
                  />
                </div>
                <Button
                  size="sm"
                  disabled={
                    !globalConvFrom ||
                    !globalConvTo ||
                    globalConvFrom === globalConvTo ||
                    !globalConvFactor ||
                    createGlobalConvMutation.isPending
                  }
                  onClick={() => createGlobalConvMutation.mutate()}
                >
                  <Plus className="h-4 w-4" />
                  Add Rule
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* CSV Import Modal */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Bulk Import Products (CSV)</DialogTitle>
            <DialogDescription>
              Upload a CSV file or paste CSV rows: name,sku,category,unitAbbr,purchasePrice,sellingPrice,initialStock,minStockLevel
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Input
              type="file"
              accept=".csv,text/csv"
              className="max-w-xs text-xs"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => setCsvText(String(reader.result ?? ''));
                reader.readAsText(file);
              }}
            />
            <Button type="button" variant="outline" size="sm" onClick={handleDownloadTemplate}>
              <Download className="h-3.5 w-3.5" />
              Download Template
            </Button>
          </div>
          <Textarea
            rows={8}
            placeholder={'name,sku,category,unitAbbr,purchasePrice,sellingPrice,initialStock,minStockLevel\nRed Onions 1kg,VEG-ONN-01,Onions,kg,45,65,50,10'}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="font-mono text-xs"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => importMutation.mutate()} disabled={importMutation.isPending}>
              {importMutation.isPending ? 'Importing...' : 'Run Import'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onOpenChange={(o) => !o && setArchiveTarget(null)}
        title="Archive Product"
        description={`Archive "${archiveTarget?.name}"? Its historical transactions and stock movements remain intact.`}
        confirmLabel="Archive"
        destructive
        loading={archiveMutation.isPending}
        onConfirm={() => archiveTarget && archiveMutation.mutate(archiveTarget.id)}
      />
    </div>
  );
}
