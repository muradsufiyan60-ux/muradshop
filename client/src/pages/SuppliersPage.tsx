import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Eye, Pencil, Plus, Search } from 'lucide-react';
import { supplierService, type SupplierDTO } from '@/services/operationsService';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useFormatters } from '@/hooks/useFormatters';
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

const supplierFormSchema = z.object({
  name: z.string().trim().min(2, 'Supplier name is required'),
  contactPerson: z.string().trim().optional(),
  phone: z.string().trim().min(5, 'Phone number is required'),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
  address: z.string().trim().optional(),
  businessDescription: z.string().trim().optional(),
  status: z.enum(['active', 'inactive']).default('active'),
});

type SupplierValues = z.infer<typeof supplierFormSchema>;

export function SuppliersPage() {
  const { hasPermission } = useAuth();
  const { formatCurrency, formatDateTime } = useFormatters();
  const canManage = hasPermission('suppliers:manage');
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [statusFilter, setStatusFilter] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierDTO | null>(null);
  const [profileId, setProfileId] = useState<number | null>(null);

  const { data: res, isLoading } = useQuery({
    queryKey: ['suppliers', page, debouncedSearch, statusFilter],
    queryFn: () =>
      supplierService.list({
        page,
        limit: 15,
        search: debouncedSearch || undefined,
        status: statusFilter,
      }),
  });

  const { data: profile } = useQuery({
    queryKey: ['supplier-profile', profileId],
    queryFn: () => supplierService.getById(profileId!),
    enabled: Boolean(profileId),
  });

  const form = useForm<SupplierValues>({
    resolver: zodResolver(supplierFormSchema),
    defaultValues: {
      name: '',
      contactPerson: '',
      phone: '',
      email: '',
      address: '',
      businessDescription: '',
      status: 'active',
    },
  });

  const saveMutation = useMutation({
    mutationFn: (values: SupplierValues) =>
      editing ? supplierService.update(editing.id, values) : supplierService.create(values),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['suppliers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(editing ? 'Supplier updated' : 'Supplier created');
      setFormOpen(false);
      setEditing(null);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed'),
  });

  const openCreate = () => {
    setEditing(null);
    form.reset({
      name: '',
      contactPerson: '',
      phone: '',
      email: '',
      address: '',
      businessDescription: '',
      status: 'active',
    });
    setFormOpen(true);
  };

  const openEdit = (s: SupplierDTO) => {
    setEditing(s);
    form.reset({
      name: s.name,
      contactPerson: s.contactPerson ?? '',
      phone: s.phone,
      email: s.email ?? '',
      address: s.address ?? '',
      businessDescription: s.businessDescription ?? '',
      status: s.status,
    });
    setFormOpen(true);
  };

  const columns: ColumnDef<SupplierDTO>[] = [
    {
      key: 'name',
      header: 'Supplier',
      render: (r) => (
        <div>
          <p className="font-medium">{r.name}</p>
          <p className="text-xs text-muted-foreground">{r.contactPerson || 'No contact person'}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Phone / Email',
      render: (r) => (
        <div className="text-xs">
          <p>{r.phone}</p>
          <p className="text-muted-foreground">{r.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'balance',
      header: 'Outstanding Payable',
      render: (r) => (
        <span
          className={`tabular-nums font-semibold ${
            Number(r.outstandingBalance) > 0 ? 'text-amber-600 dark:text-amber-400' : ''
          }`}
        >
          {formatCurrency(r.outstandingBalance)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge variant={r.status === 'active' ? 'success' : 'secondary'}>{r.status}</Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="icon" onClick={() => setProfileId(r.id)} title="Profile">
            <Eye className="h-4 w-4" />
          </Button>
          {canManage ? (
            <Button variant="ghost" size="icon" onClick={() => openEdit(r)} title="Edit">
              <Pencil className="h-4 w-4" />
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Suppliers"
        description="Manage wholesale grocery vendors, contact information, purchase history, and payables."
        actions={
          canManage ? (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Supplier
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search suppliers..."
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
          <SelectTrigger className="w-[140px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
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

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Supplier' : 'Add Supplier'}</DialogTitle>
            <DialogDescription>Record supplier contact and business details.</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Supplier Name</Label>
                <Input {...form.register('name')} />
                {form.formState.errors.name ? (
                  <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label>Contact Person</Label>
                <Input {...form.register('contactPerson')} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Phone Number</Label>
                <Input {...form.register('phone')} />
              </div>
              <div className="space-y-1.5">
                <Label>Email (optional)</Label>
                <Input type="email" {...form.register('email')} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Address</Label>
              <Input {...form.register('address')} />
            </div>
            <div className="space-y-1.5">
              <Label>Business Description</Label>
              <Textarea rows={2} {...form.register('businessDescription')} />
            </div>
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={form.watch('status')}
                onValueChange={(v) => form.setValue('status', v as 'active' | 'inactive')}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving...' : 'Save Supplier'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(profileId)} onOpenChange={(o) => !o && setProfileId(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{profile?.name ?? 'Supplier Profile'}</DialogTitle>
            <DialogDescription>
              {profile?.contactPerson ? `Contact: ${profile.contactPerson} · ` : ''}
              {profile?.phone} · Outstanding Payable:{' '}
              <strong>{formatCurrency(profile?.outstandingBalance)}</strong>
            </DialogDescription>
          </DialogHeader>
          {profile ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <h4 className="text-sm font-semibold">
                  Purchase History ({profile.purchases.length})
                </h4>
                {profile.purchases.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No purchase orders yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {profile.purchases.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-md border px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-medium">{p.purchaseNumber}</p>
                          <p className="text-muted-foreground">{formatDateTime(p.orderDate)}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold tabular-nums">{formatCurrency(p.totalCost)}</p>
                          <p className="text-muted-foreground">
                            Due: {formatCurrency(p.balanceDue)} · {p.status}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
