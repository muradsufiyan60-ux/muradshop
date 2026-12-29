import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Archive, ArchiveRestore, FolderPlus, Pencil, Search, Trash2 } from 'lucide-react';
import { categoryService, type CategoryDTO } from '@/services/inventoryService';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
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
import { ApiError } from '@/lib/api';

const categoryFormSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  description: z.string().trim().max(500).optional(),
  icon: z.string().trim().max(64).optional(),
  parentId: z.string().optional(),
  sortOrder: z.coerce.number().int().min(0).default(0),
});

type CategoryFormValues = z.infer<typeof categoryFormSchema>;

export function CategoriesPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('categories:manage');
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);

  const [formOpen, setFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CategoryDTO | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState<string>('');

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ['categories', statusFilter, debouncedSearch],
    queryFn: () => categoryService.list({ status: statusFilter, search: debouncedSearch || undefined }),
  });

  const { data: allActiveCategories = [] } = useQuery({
    queryKey: ['categories', 'active', 'all-for-select'],
    queryFn: () => categoryService.list({ status: 'active' }),
  });

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { name: '', description: '', icon: 'Package', parentId: 'none', sortOrder: 0 },
  });

  const saveMutation = useMutation({
    mutationFn: async (values: CategoryFormValues) => {
      const payload = {
        name: values.name,
        description: values.description || null,
        icon: values.icon || null,
        parentId: values.parentId && values.parentId !== 'none' ? Number(values.parentId) : null,
        sortOrder: values.sortOrder,
      };
      if (editingCategory) {
        return categoryService.update(editingCategory.id, payload);
      }
      return categoryService.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      toast.success(editingCategory ? 'Category updated' : 'Category created');
      setFormOpen(false);
      setEditingCategory(null);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : 'Failed to save category');
    },
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'active' | 'archived' }) =>
      categoryService.update(id, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      toast.success('Category status updated');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Update failed'),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id, reassignTo }: { id: number; reassignTo?: number }) =>
      categoryService.remove(id, reassignTo),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['categories'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      toast.success('Category deleted');
      setDeleteTarget(null);
      setReassignTargetId('');
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        toast.error(err.message);
      } else {
        toast.error(err instanceof Error ? err.message : 'Failed to delete category');
      }
    },
  });

  const openCreate = () => {
    setEditingCategory(null);
    form.reset({ name: '', description: '', icon: 'Package', parentId: 'none', sortOrder: 0 });
    setFormOpen(true);
  };

  const openEdit = (cat: CategoryDTO) => {
    setEditingCategory(cat);
    form.reset({
      name: cat.name,
      description: cat.description ?? '',
      icon: cat.icon ?? 'Package',
      parentId: cat.parentId ? String(cat.parentId) : 'none',
      sortOrder: cat.sortOrder,
    });
    setFormOpen(true);
  };

  const columns: ColumnDef<CategoryDTO>[] = [
    {
      key: 'name',
      header: 'Category',
      render: (row) => (
        <div className={row.parentId ? 'pl-5' : 'font-semibold'}>
          <div className="flex items-center gap-2">
            {row.parentId ? <span className="text-muted-foreground">└</span> : null}
            <span>{row.name}</span>
          </div>
          {row.description ? (
            <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{row.description}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'parent',
      header: 'Parent Group',
      render: (row) =>
        row.parentName ? (
          <Badge variant="outline">{row.parentName}</Badge>
        ) : (
          <span className="text-xs text-muted-foreground">Top-level</span>
        ),
    },
    {
      key: 'productCount',
      header: 'Products',
      render: (row) => <span className="tabular-nums font-medium">{row.productCount}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge variant={row.status === 'active' ? 'success' : 'secondary'}>
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (row) =>
        canManage ? (
          <div className="flex justify-end gap-1">
            <Button variant="ghost" size="icon" onClick={() => openEdit(row)} title="Edit">
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() =>
                archiveMutation.mutate({
                  id: row.id,
                  status: row.status === 'active' ? 'archived' : 'active',
                })
              }
              title={row.status === 'active' ? 'Archive' : 'Restore'}
            >
              {row.status === 'active' ? (
                <Archive className="h-4 w-4" />
              ) : (
                <ArchiveRestore className="h-4 w-4" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="text-destructive hover:text-destructive"
              onClick={() => {
                setDeleteTarget(row);
                setReassignTargetId('');
              }}
              title="Delete"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ) : null,
    },
  ];

  const parentOptions = allActiveCategories.filter(
    (c) => !c.parentId && c.id !== editingCategory?.id
  );
  const reassignOptions = allActiveCategories.filter((c) => c.id !== deleteTarget?.id);
  const needsReassignment = Boolean(
    deleteTarget &&
      (deleteTarget.productCount > 0 ||
        (deleteTarget.childCount ?? 0) > 0 ||
        categories.some((c) => c.parentId === deleteTarget.id))
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Categories"
        description="Organize grocery products dynamically into parent groups and subcategories."
        actions={
          canManage ? (
            <Button onClick={openCreate}>
              <FolderPlus className="h-4 w-4" />
              New Category
            </Button>
          ) : null
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search categories..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <Select
          value={statusFilter}
          onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
        >
          <SelectTrigger className="w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
            <SelectItem value="all">All</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={categories}
        getRowKey={(row) => row.id}
        loading={isLoading}
        emptyTitle="No categories match your filters"
        emptyDescription="Create a new grocery category to start organizing products."
      />

      {/* Create / Edit Category Modal */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingCategory ? 'Edit Category' : 'Create Category'}</DialogTitle>
            <DialogDescription>
              Categories are stored in PostgreSQL and control catalog filtering and reporting.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit((v) => saveMutation.mutate(v))} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cat-name">Category Name</Label>
              <Input id="cat-name" placeholder="e.g., Dairy & Eggs" {...form.register('name')} />
              {form.formState.errors.name ? (
                <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label>Parent Category</Label>
              <Select
                value={form.watch('parentId') ?? 'none'}
                onValueChange={(v) => form.setValue('parentId', v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="None (Top-level group)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None (Top-level category)</SelectItem>
                  {parentOptions.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-desc">Description</Label>
              <Textarea
                id="cat-desc"
                placeholder="Brief category description..."
                {...form.register('description')}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="cat-icon">Icon Name (Lucide)</Label>
                <Input id="cat-icon" placeholder="Carrot, Wheat, CupSoda..." {...form.register('icon')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cat-sort">Sort Order</Label>
                <Input id="cat-sort" type="number" {...form.register('sortOrder')} />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? 'Saving...' : editingCategory ? 'Update' : 'Create'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Safe Delete + Reassign Modal */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Category</DialogTitle>
            <DialogDescription>
              {needsReassignment && deleteTarget
                ? `"${deleteTarget.name}" has ${deleteTarget.productCount} assigned product(s) or subcategories. Select another category to reassign them before deleting.`
                : `Are you sure you want to permanently delete "${deleteTarget?.name}"?`}
            </DialogDescription>
          </DialogHeader>

          {needsReassignment ? (
            <div className="space-y-2">
              <Label>Reassign Products &amp; Subcategories To</Label>
              <Select value={reassignTargetId} onValueChange={setReassignTargetId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose target category..." />
                </SelectTrigger>
                <SelectContent>
                  {reassignOptions.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.parentName ? `${c.parentName} › ${c.name}` : c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending || (needsReassignment && !reassignTargetId)}
              onClick={() =>
                deleteTarget &&
                deleteMutation.mutate({
                  id: deleteTarget.id,
                  reassignTo: reassignTargetId ? Number(reassignTargetId) : undefined,
                })
              }
            >
              {deleteMutation.isPending ? 'Deleting...' : 'Delete Category'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
