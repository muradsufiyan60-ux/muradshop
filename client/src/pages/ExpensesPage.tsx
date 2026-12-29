import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ExternalLink, FolderPlus, Pencil, Plus, Receipt, Search, Trash2 } from 'lucide-react';
import { expenseService, type ExpenseDTO } from '@/services/financeService';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useSettings } from '@/hooks/useSettings';
import { useFormatters } from '@/hooks/useFormatters';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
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

const expenseSchema = z.object({
  expenseCategoryId: z.string().min(1, 'Category is required'),
  description: z.string().trim().min(2, 'Description is required'),
  amount: z.coerce.number().positive('Amount must be > 0'),
  paymentMethod: z.string().min(1),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date required'),
  notes: z.string().optional(),
  attachmentUrl: z.string().optional(),
  attachmentName: z.string().optional(),
});

type ExpenseFormValues = z.infer<typeof expenseSchema>;

export function ExpensesPage() {
  const { hasPermission } = useAuth();
  const { paymentMethods } = useSettings();
  const { formatCurrency, formatDate } = useFormatters();
  const canManage = hasPermission('expenses:manage');
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExpenseDTO | null>(null);

  const [catOpen, setCatOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  const { data: categories = [] } = useQuery({
    queryKey: ['expense-categories'],
    queryFn: expenseService.listCategories,
  });

  const { data: res, isLoading } = useQuery({
    queryKey: ['expenses', page, debouncedSearch, categoryFilter, startDate, endDate],
    queryFn: () =>
      expenseService.list({
        page,
        limit: 15,
        search: debouncedSearch || undefined,
        expenseCategoryId: categoryFilter !== 'all' ? categoryFilter : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      }),
  });

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      expenseCategoryId: '',
      description: '',
      amount: 0,
      paymentMethod: paymentMethods[0] ?? 'Cash',
      expenseDate: new Date().toISOString().slice(0, 10),
      notes: '',
      attachmentUrl: '',
      attachmentName: '',
    },
  });

  const saveMutation = useMutation({
    mutationFn: (v: ExpenseFormValues) => {
      const payload = {
        expenseCategoryId: Number(v.expenseCategoryId),
        description: v.description,
        amount: v.amount,
        paymentMethod: v.paymentMethod,
        expenseDate: v.expenseDate,
        notes: v.notes || null,
        attachmentUrl: v.attachmentUrl || null,
        attachmentName: v.attachmentName || null,
      };
      return editing
        ? expenseService.update(editing.id, payload)
        : expenseService.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['reports'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      toast.success(editing ? 'Expense updated' : 'Expense recorded');
      setFormOpen(false);
      setEditing(null);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => expenseService.remove(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['reports'] });
      toast.success('Expense deleted');
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Delete failed'),
  });

  const createCategoryMutation = useMutation({
    mutationFn: () =>
      expenseService.createCategory({
        name: catName.trim(),
        description: catDesc.trim() || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expense-categories'] });
      toast.success('Expense category created');
      setCatOpen(false);
      setCatName('');
      setCatDesc('');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Failed to create category'),
  });

  const columns: ColumnDef<ExpenseDTO>[] = [
    {
      key: 'date',
      header: 'Date',
      render: (r) => <span className="tabular-nums text-xs">{formatDate(r.expenseDate)}</span>,
    },
    {
      key: 'category',
      header: 'Category',
      render: (r) => <Badge variant="outline">{r.categoryName}</Badge>,
    },
    {
      key: 'description',
      header: 'Description',
      render: (r) => (
        <div>
          <p className="font-medium">{r.description}</p>
          {r.notes ? <p className="text-xs text-muted-foreground line-clamp-1">{r.notes}</p> : null}
          {r.attachmentUrl ? (
            <a
              href={r.attachmentUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
            >
              <ExternalLink className="h-3 w-3" />
              {r.attachmentName || 'Receipt attachment'}
            </a>
          ) : null}
        </div>
      ),
    },
    {
      key: 'method',
      header: 'Payment',
      render: (r) => <span className="text-xs">{r.paymentMethod}</span>,
    },
    {
      key: 'amount',
      header: 'Amount',
      render: (r) => (
        <span className="tabular-nums font-semibold">{formatCurrency(r.amount)}</span>
      ),
    },
    {
      key: 'recordedBy',
      header: 'Recorded By',
      render: (r) => <span className="text-xs text-muted-foreground">{r.recordedByName}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) =>
        canManage ? (
          <div className="flex justify-end gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => {
                setEditing(r);
                form.reset({
                  expenseCategoryId: String(r.expenseCategoryId),
                  description: r.description,
                  amount: Number(r.amount),
                  paymentMethod: r.paymentMethod,
                  expenseDate: r.expenseDate,
                  notes: r.notes ?? '',
                  attachmentUrl: r.attachmentUrl ?? '',
                  attachmentName: r.attachmentName ?? '',
                });
                setFormOpen(true);
              }}
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleteTarget(r)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expense Management"
        description="Track rent, utilities, transport, salaries, and maintenance costs for accurate net profit calculation."
        actions={
          canManage ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setCatOpen(true)}>
                <FolderPlus className="h-4 w-4" />
                Add Category
              </Button>
              <Button
                onClick={() => {
                  setEditing(null);
                  form.reset({
                    expenseCategoryId: categories[0] ? String(categories[0].id) : '',
                    description: '',
                    amount: 0,
                    paymentMethod: paymentMethods[0] ?? 'Cash',
                    expenseDate: new Date().toISOString().slice(0, 10),
                    notes: '',
                    attachmentUrl: '',
                    attachmentName: '',
                  });
                  setFormOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Record Expense
              </Button>
            </div>
          ) : null
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title="Filtered Expense Total"
          value={formatCurrency(res?.data?.totalAmount ?? '0')}
          subtitle={`${res?.meta?.total ?? 0} expense entries`}
          icon={Receipt}
          tone="warning"
          loading={isLoading}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[200px] flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search description or notes..."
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
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Input
          type="date"
          value={startDate}
          onChange={(e) => {
            setStartDate(e.target.value);
            setPage(1);
          }}
          className="w-[150px]"
        />
        <Input
          type="date"
          value={endDate}
          onChange={(e) => {
            setEndDate(e.target.value);
            setPage(1);
          }}
          className="w-[150px]"
        />
        {(search || categoryFilter !== 'all' || startDate || endDate) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch('');
              setCategoryFilter('all');
              setStartDate('');
              setEndDate('');
              setPage(1);
            }}
          >
            Reset
          </Button>
        )}
      </div>

      <DataTable
        columns={columns}
        data={res?.data?.items ?? []}
        getRowKey={(r) => r.id}
        loading={isLoading}
        page={res?.meta?.page ?? 1}
        totalPages={res?.meta?.totalPages ?? 1}
        total={res?.meta?.total}
        onPageChange={setPage}
      />

      {/* Expense Form */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Expense' : 'Record Business Expense'}</DialogTitle>
            <DialogDescription>
              Expenses are deducted from gross profit to calculate net operating profit.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={form.watch('expenseCategoryId')}
                  onValueChange={(v) => form.setValue('expenseCategoryId', v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Expense Date</Label>
                <Input type="date" {...form.register('expenseDate')} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Description</Label>
              <Input placeholder="e.g., Monthly shop rent" {...form.register('description')} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Amount</Label>
                <Input type="number" step="0.01" {...form.register('amount')} />
              </div>
              <div className="space-y-1.5">
                <Label>Payment Method</Label>
                <Select
                  value={form.watch('paymentMethod')}
                  onValueChange={(v) => form.setValue('paymentMethod', v)}
                >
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

            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea rows={2} {...form.register('notes')} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Attachment Label (opt.)</Label>
                <Input placeholder="e.g., Electric Bill May" {...form.register('attachmentName')} />
              </div>
              <div className="space-y-1.5">
                <Label>Receipt URL (opt.)</Label>
                <Input placeholder="https://..." {...form.register('attachmentUrl')} />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving...' : 'Save Expense'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Expense Category */}
      <Dialog open={catOpen} onOpenChange={setCatOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>New Expense Category</DialogTitle>
            <DialogDescription>Add a custom operating cost category.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Category Name</Label>
              <Input
                placeholder="e.g., Packaging & Bags"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description (optional)</Label>
              <Textarea
                rows={2}
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCatOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={catName.trim().length < 2 || createCategoryMutation.isPending}
              onClick={() => createCategoryMutation.mutate()}
            >
              {createCategoryMutation.isPending ? 'Creating...' : 'Create Category'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete Expense"
        description={`Delete expense "${deleteTarget?.description}"?`}
        confirmLabel="Delete"
        destructive
        loading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}
