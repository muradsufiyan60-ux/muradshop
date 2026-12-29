import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Eye, EyeOff, Pencil, Search, Shield, UserPlus } from 'lucide-react';
import { adminService, type UserDTO } from '@/services/adminService';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useFormatters } from '@/hooks/useFormatters';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, type ColumnDef } from '@/components/common/DataTable';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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

function formatRoleLabel(roleName: string): string {
  if (roleName === 'Cashier') return 'Cashier (Cash Collector)';
  return roleName;
}

const userFormSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters'),
  email: z.string().trim().email('Valid email is required'),
  phone: z.string().trim().optional(),
  password: z
    .string()
    .refine(
      (val) => val === '' || val.length >= 8,
      'Password must be at least 8 characters'
    ),
  roleId: z.string().min(1, 'Role is required'),
  isActive: z.boolean().default(true),
  canOverrideNegativeStock: z.boolean().default(false),
});

type UserFormValues = z.infer<typeof userFormSchema>;

export function UsersPage() {
  const { hasPermission } = useAuth();
  const { formatDateTime } = useFormatters();
  const canManageUsers = hasPermission('users:manage');
  const canManageRoles = hasPermission('roles:manage');
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [roleFilter, setRoleFilter] = useState('all');
  const [activeFilter, setActiveFilter] = useState('all');

  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserDTO | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [editedPermsByRole, setEditedPermsByRole] = useState<Record<number, number[]>>({});

  const { data: usersRes, isLoading } = useQuery({
    queryKey: ['users', page, debouncedSearch, roleFilter, activeFilter],
    queryFn: () =>
      adminService.listUsers({
        page,
        limit: 15,
        search: debouncedSearch || undefined,
        roleId: roleFilter !== 'all' ? roleFilter : undefined,
        isActive: activeFilter,
      }),
  });

  const { data: rolesData } = useQuery({
    queryKey: ['roles'],
    queryFn: adminService.listRoles,
  });

  const roles = rolesData?.roles ?? [];
  const permissions = rolesData?.permissions ?? [];

  const activeRoleId = selectedRoleId ?? roles[0]?.id ?? null;
  const activeRole = roles.find((r) => r.id === activeRoleId);
  const activePermIds =
    activeRoleId !== null
      ? (editedPermsByRole[activeRoleId] ?? activeRole?.permissionIds ?? [])
      : [];
  const hasUnsavedRoleChanges =
    activeRoleId !== null && editedPermsByRole[activeRoleId] !== undefined;

  const form = useForm<UserFormValues>({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      password: '',
      roleId: '',
      isActive: true,
      canOverrideNegativeStock: false,
    },
  });

  const selectedFormRoleId = Number(form.watch('roleId'));
  const selectedFormRole = roles.find((r) => r.id === selectedFormRoleId);

  const openCreateUserDialog = (preferredRoleName?: string) => {
    const preferredRole =
      (preferredRoleName ? roles.find((r) => r.name === preferredRoleName) : undefined) ??
      roles.find((r) => r.name === 'Manager') ??
      roles[0];

    setEditingUser(null);
    setShowPassword(false);
    form.reset({
      fullName: '',
      email: '',
      phone: '',
      password: '',
      roleId: preferredRole ? String(preferredRole.id) : '',
      isActive: true,
      canOverrideNegativeStock: false,
    });
    setUserDialogOpen(true);
  };

  const saveUserMutation = useMutation({
    mutationFn: (v: UserFormValues) => {
      if (!editingUser && !v.password) {
        throw new Error('Password is required when creating a user.');
      }
      if (editingUser) {
        return adminService.updateUser(editingUser.id, {
          fullName: v.fullName,
          email: v.email,
          phone: v.phone || null,
          roleId: Number(v.roleId),
          isActive: v.isActive,
          canOverrideNegativeStock: v.canOverrideNegativeStock,
          ...(v.password ? { password: v.password } : {}),
        });
      }
      return adminService.createUser({
        fullName: v.fullName,
        email: v.email,
        phone: v.phone || null,
        password: v.password,
        roleId: Number(v.roleId),
        isActive: v.isActive,
        canOverrideNegativeStock: v.canOverrideNegativeStock,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      toast.success(
        editingUser ? 'Staff account updated' : 'Staff account created — ready for sign in'
      );
      setUserDialogOpen(false);
      setEditingUser(null);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed'),
  });

  const saveRolePermsMutation = useMutation({
    mutationFn: () => adminService.updateRolePermissions(activeRoleId!, activePermIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['roles'] });
      if (activeRoleId !== null) {
        setEditedPermsByRole((prev) => {
          const next = { ...prev };
          delete next[activeRoleId];
          return next;
        });
      }
      toast.success('Role permissions updated');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Update failed'),
  });

  const currentPermSet = new Set(activePermIds);

  const togglePerm = (permId: number) => {
    if (activeRoleId === null) return;
    const base = editedPermsByRole[activeRoleId] ?? activeRole?.permissionIds ?? [];
    const next = base.includes(permId) ? base.filter((id) => id !== permId) : [...base, permId];
    setEditedPermsByRole((prev) => ({ ...prev, [activeRoleId]: next }));
  };

  const permsByModule = permissions.reduce<Record<string, typeof permissions>>((acc, p) => {
    acc[p.module] = acc[p.module] || [];
    acc[p.module].push(p);
    return acc;
  }, {});

  const columns: ColumnDef<UserDTO>[] = [
    {
      key: 'user',
      header: 'Staff Member',
      render: (r) => (
        <div>
          <p className="font-medium">{r.fullName}</p>
          <p className="text-xs text-muted-foreground">{r.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (r) => <Badge variant="outline">{formatRoleLabel(r.roleName)}</Badge>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge variant={r.isActive ? 'success' : 'destructive'}>
          {r.isActive ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    {
      key: 'lastLogin',
      header: 'Last Login',
      render: (r) => (
        <span className="text-xs text-muted-foreground">{formatDateTime(r.lastLoginAt)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (r) =>
        canManageUsers ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setEditingUser(r);
              setShowPassword(false);
              form.reset({
                fullName: r.fullName,
                email: r.email,
                phone: r.phone ?? '',
                password: '',
                roleId: String(r.roleId),
                isActive: r.isActive,
                canOverrideNegativeStock: r.canOverrideNegativeStock,
              });
              setUserDialogOpen(true);
            }}
          >
            <Pencil className="h-4 w-4" />
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users &amp; Role Permissions"
        description="Manage Administrator, Manager, and Cashier (Cash Collector) login emails, passwords, and permissions."
        actions={
          canManageUsers ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" onClick={() => openCreateUserDialog('Manager')}>
                <UserPlus className="h-4 w-4" />
                Add Manager
              </Button>
              <Button variant="outline" onClick={() => openCreateUserDialog('Cashier')}>
                <UserPlus className="h-4 w-4" />
                Add Cash Collector
              </Button>
              <Button onClick={() => openCreateUserDialog()}>
                <UserPlus className="h-4 w-4" />
                New User
              </Button>
            </div>
          ) : null
        }
      />

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">Staff Accounts</TabsTrigger>
          {canManageRoles ? <TabsTrigger value="roles">Role Permissions</TabsTrigger> : null}
        </TabsList>

        <TabsContent value="users" className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1 max-w-sm">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search users..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>

            <Select
              value={roleFilter}
              onValueChange={(v) => {
                setRoleFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[210px]">
                <SelectValue placeholder="All Roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                {roles.map((r) => (
                  <SelectItem key={r.id} value={String(r.id)}>
                    {formatRoleLabel(r.name)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={activeFilter}
              onValueChange={(v) => {
                setActiveFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger className="w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="true">Active</SelectItem>
                <SelectItem value="false">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <DataTable
            columns={columns}
            data={usersRes?.data ?? []}
            getRowKey={(r) => r.id}
            loading={isLoading}
            page={usersRes?.meta?.page ?? 1}
            totalPages={usersRes?.meta?.totalPages ?? 1}
            total={usersRes?.meta?.total}
            onPageChange={setPage}
          />
        </TabsContent>

        {canManageRoles ? (
          <TabsContent value="roles" className="space-y-4">
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Shield className="h-5 w-5 text-primary" />
                    Role Permission Matrix
                  </CardTitle>
                  <CardDescription>{activeRole?.description}</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Select
                    value={activeRoleId ? String(activeRoleId) : ''}
                    onValueChange={(v) => setSelectedRoleId(Number(v))}
                  >
                    <SelectTrigger className="w-[210px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {roles.map((r) => (
                        <SelectItem key={r.id} value={String(r.id)}>
                          {formatRoleLabel(r.name)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    disabled={
                      saveRolePermsMutation.isPending ||
                      !hasUnsavedRoleChanges ||
                      activePermIds.length === 0
                    }
                    onClick={() => saveRolePermsMutation.mutate()}
                  >
                    {saveRolePermsMutation.isPending ? 'Saving...' : 'Save Permissions'}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                {Object.entries(permsByModule).map(([moduleName, perms]) => (
                  <div key={moduleName} className="rounded-lg border p-3 space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {moduleName}
                    </p>
                    {perms.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-2 text-sm">
                        <div>
                          <p className="font-medium">{p.name}</p>
                          <p className="text-xs text-muted-foreground font-mono">{p.code}</p>
                        </div>
                        <Switch
                          checked={currentPermSet.has(p.id)}
                          onCheckedChange={() => togglePerm(p.id)}
                        />
                      </div>
                    ))}
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        ) : null}
      </Tabs>

      <Dialog open={userDialogOpen} onOpenChange={setUserDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingUser ? 'Edit Staff Account' : 'Create Staff Account'}</DialogTitle>
            <DialogDescription>
              Set the staff member&apos;s sign-in email, password, and role (Manager, Cash Collector, or Admin).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit((v) => saveUserMutation.mutate(v))} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Full Name</Label>
              <Input placeholder="e.g. Sara Collector" {...form.register('fullName')} />
              {form.formState.errors.fullName ? (
                <p className="text-xs text-destructive">{form.formState.errors.fullName.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label>Login Email</Label>
              <Input
                type="email"
                placeholder="staff@muradshop.com"
                {...form.register('email')}
              />
              {form.formState.errors.email ? (
                <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Role</Label>
                <Select
                  value={form.watch('roleId')}
                  onValueChange={(v) => form.setValue('roleId', v, { shouldValidate: true })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select role" />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((r) => (
                      <SelectItem key={r.id} value={String(r.id)}>
                        {formatRoleLabel(r.name)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {form.formState.errors.roleId ? (
                  <p className="text-xs text-destructive">{form.formState.errors.roleId.message}</p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input placeholder="+251..." {...form.register('phone')} />
              </div>
            </div>
            {selectedFormRole?.description ? (
              <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
                {selectedFormRole.description}
              </p>
            ) : null}
            <div className="space-y-1.5">
              <Label>{editingUser ? 'New Password (optional)' : 'Sign-In Password'}</Label>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder={editingUser ? 'Leave blank to keep existing' : 'Minimum 8 characters'}
                  className="pr-10"
                  {...form.register('password')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-2.5 text-muted-foreground hover:text-foreground"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {form.formState.errors.password ? (
                <p className="text-xs text-destructive">{form.formState.errors.password.message}</p>
              ) : null}
            </div>
            <div className="flex items-center justify-between rounded-lg border px-3 py-2">
              <Label>Account Active</Label>
              <Switch
                checked={form.watch('isActive')}
                onCheckedChange={(v) => form.setValue('isActive', v)}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border px-3 py-2">
              <Label>Allow Negative Stock Override</Label>
              <Switch
                checked={form.watch('canOverrideNegativeStock')}
                onCheckedChange={(v) => form.setValue('canOverrideNegativeStock', v)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setUserDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveUserMutation.isPending}>
                {saveUserMutation.isPending ? 'Saving...' : 'Save Staff Account'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
