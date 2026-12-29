import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Banknote, Eye, Pencil, Plus, Search } from 'lucide-react';
import { customerService, type CustomerDTO } from '@/services/operationsService';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useSettings } from '@/hooks/useSettings';
import { useFormatters } from '@/hooks/useFormatters';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, type ColumnDef } from '@/components/common/DataTable';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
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

const customerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required'),
  phone: z.string().trim().optional(),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
  address: z.string().trim().optional(),
  customerType: z.enum(['regular', 'walk_in']).default('regular'),
});

type CustomerValues = z.infer<typeof customerSchema>;

export function CustomersPage() {
  const { hasPermission } = useAuth();
  const { paymentMethods } = useSettings();
  const { formatCurrency, formatDateTime } = useFormatters();
  const canManage = hasPermission('customers:manage');
  const canCollect = hasPermission('customers:payments');
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [typeFilter, setTypeFilter] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerDTO | null>(null);
  const [profileId, setProfileId] = useState<number | null>(null);
  const [payCustomer, setPayCustomer] = useState<CustomerDTO | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Cash');
  const [payRef, setPayRef] = useState('');

  const { data: res, isLoading } = useQuery({
    queryKey: ['customers', page, debouncedSearch, typeFilter],
    queryFn: () =>
      customerService.list({
        page,
        limit: 15,
        search: debouncedSearch || undefined,
        customerType: typeFilter,
      }),
  });

  const { data: profile } = useQuery({
    queryKey: ['customer-profile', profileId],
    queryFn: () => customerService.getById(profileId!),
    enabled: Boolean(profileId),
  });

  const form = useForm<CustomerValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: { fullName: '', phone: '', email: '', address: '', customerType: 'regular' },
  });

  const saveMutation = useMutation({
    mutationFn: (v: CustomerValues) =>
      editing ? customerService.update(editing.id, v) : customerService.create(v),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(editing ? 'Customer updated' : 'Customer created');
      setFormOpen(false);
      setEditing(null);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed'),
  });

  const paymentMutation = useMutation({
    mutationFn: () =>
      customerService.recordPayment(payCustomer!.id, {
        amount: Number(payAmount),
        paymentMethod: payMethod,
        reference: payRef || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['sales'] });
      queryClient.invalidateQueries({ queryKey: ['customer-profile'] });
      toast.success('Customer balance payment recorded');
      setPayCustomer(null);
      setPayAmount('');
      setPayRef('');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Payment failed'),
  });

  const columns: ColumnDef<CustomerDTO>[] = [
    {
      key: 'name',
      header: 'Customer',
      render: (r) => (
        <div>
          <p className="font-medium">{r.fullName}</p>
          <p className="text-xs text-muted-foreground">{r.address || 'No address'}</p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (r) => (
        <Badge variant={r.customerType === 'regular' ? 'default' : 'secondary'}>
          {r.customerType === 'regular' ? 'Regular' : 'Walk-in'}
        </Badge>
      ),
    },
    {
      key: 'contact',
      header: 'Phone / Email',
      render: (r) => (
        <div className="text-xs">
          <p>{r.phone || '—'}</p>
          <p className="text-muted-foreground">{r.email || '—'}</p>
        </div>
      ),
    },
    {
      key: 'balance',
      header: 'Outstanding Balance',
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
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          {canCollect && Number(r.outstandingBalance) > 0 ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPayCustomer(r);
                setPayAmount(r.outstandingBalance);
              }}
            >
              <Banknote className="h-3.5 w-3.5" />
              Collect
            </Button>
          ) : null}
          <Button variant="ghost" size="icon" onClick={() => setProfileId(r.id)} title="History">
            <Eye className="h-4 w-4" />
          </Button>
          {canManage ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                setEditing(r);
                form.reset({
                  fullName: r.fullName,
                  phone: r.phone ?? '',
                  email: r.email ?? '',
                  address: r.address ?? '',
                  customerType: r.customerType,
                });
                setFormOpen(true);
              }}
            >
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
        title="Customers"
        description="Manage regular and walk-in customers, credit balances, payment collections, and purchase history."
        actions={
          canManage ? (
            <Button
              onClick={() => {
                setEditing(null);
                form.reset({
                  fullName: '',
                  phone: '',
                  email: '',
                  address: '',
                  customerType: 'regular',
                });
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Customer
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search customers..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <Select
          value={typeFilter}
          onValueChange={(v) => {
            setTypeFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Customers</SelectItem>
            <SelectItem value="regular">Regular</SelectItem>
            <SelectItem value="walk_in">Walk-in</SelectItem>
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

      {/* Add/Edit Customer Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Customer' : 'Add Customer'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Full Name</Label>
              <Input {...form.register('fullName')} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input {...form.register('phone')} />
              </div>
              <div className="space-y-1.5">
                <Label>Type</Label>
                <Select
                  value={form.watch('customerType')}
                  onValueChange={(v) => form.setValue('customerType', v as 'regular' | 'walk_in')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="regular">Regular</SelectItem>
                    <SelectItem value="walk_in">Walk-in</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Email (optional)</Label>
              <Input type="email" {...form.register('email')} />
            </div>
            <div className="space-y-1.5">
              <Label>Address</Label>
              <Input {...form.register('address')} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving...' : 'Save'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Collect Balance Modal */}
      <Dialog open={Boolean(payCustomer)} onOpenChange={(o) => !o && setPayCustomer(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Collect Customer Payment</DialogTitle>
            <DialogDescription>
              {payCustomer?.fullName} · Outstanding Balance:{' '}
              <strong>{formatCurrency(payCustomer?.outstandingBalance)}</strong>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Amount</Label>
              <Input
                type="number"
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Payment Method</Label>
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
            <div className="space-y-1.5">
              <Label>Reference (optional)</Label>
              <Input value={payRef} onChange={(e) => setPayRef(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayCustomer(null)}>
              Cancel
            </Button>
            <Button
              disabled={Number(payAmount) <= 0 || paymentMutation.isPending}
              onClick={() => paymentMutation.mutate()}
            >
              {paymentMutation.isPending ? 'Recording...' : 'Record Payment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Customer Profile Dialog */}
      <Dialog open={Boolean(profileId)} onOpenChange={(o) => !o && setProfileId(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{profile?.fullName ?? 'Customer History'}</DialogTitle>
            <DialogDescription>
              Outstanding Balance: <strong>{formatCurrency(profile?.outstandingBalance)}</strong>
            </DialogDescription>
          </DialogHeader>
          {profile ? (
            <div className="space-y-3 max-h-80 overflow-y-auto">
              {profile.sales.length === 0 ? (
                <p className="text-xs text-muted-foreground">No sales recorded for this customer.</p>
              ) : (
                profile.sales.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-md border px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium">{s.invoiceNumber}</p>
                      <p className="text-muted-foreground">{formatDateTime(s.saleDate)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold tabular-nums">{formatCurrency(s.totalAmount)}</p>
                      <p className="text-muted-foreground">
                        Due: {formatCurrency(s.balanceDue)} · {s.status}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
