import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { adminService, type ActivityLogDTO } from '@/services/adminService';
import { useDebounce } from '@/hooks/useDebounce';
import { PageHeader } from '@/components/common/PageHeader';
import { DataTable, type ColumnDef } from '@/components/common/DataTable';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useFormatters } from '@/hooks/useFormatters';

export function ActivityLogsPage() {
  const { formatDateTime } = useFormatters();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [moduleFilter, setModuleFilter] = useState('all');

  const { data: res, isLoading } = useQuery({
    queryKey: ['activity-logs', page, debouncedSearch, moduleFilter],
    queryFn: () =>
      adminService.listActivityLogs({
        page,
        limit: 20,
        search: debouncedSearch || undefined,
        module: moduleFilter,
      }),
  });

  const columns: ColumnDef<ActivityLogDTO>[] = [
    {
      key: 'createdAt',
      header: 'Timestamp',
      render: (r) => (
        <span className="text-xs text-muted-foreground">{formatDateTime(r.createdAt)}</span>
      ),
    },
    {
      key: 'user',
      header: 'User',
      render: (r) => (
        <div>
          <p className="font-medium text-sm">{r.userName || 'System'}</p>
          <p className="text-xs text-muted-foreground">{r.userEmail || '—'}</p>
        </div>
      ),
    },
    {
      key: 'module',
      header: 'Module',
      render: (r) => <Badge variant="outline">{r.module}</Badge>,
    },
    {
      key: 'action',
      header: 'Action',
      render: (r) => <span className="font-mono text-xs font-medium">{r.action}</span>,
    },
    {
      key: 'entity',
      header: 'Affected Record',
      render: (r) => (
        <span className="text-sm">{r.entityLabel || `${r.entityType || ''} #${r.entityId || ''}`}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity &amp; Audit Logs"
        description="Chronological audit trail of logins, catalog edits, sales, purchases, stock adjustments, expenses, and permission changes."
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search action, record, or user..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>
        <Select
          value={moduleFilter}
          onValueChange={(v) => {
            setModuleFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Modules</SelectItem>
            <SelectItem value="auth">Authentication</SelectItem>
            <SelectItem value="products">Products</SelectItem>
            <SelectItem value="categories">Categories</SelectItem>
            <SelectItem value="inventory">Inventory</SelectItem>
            <SelectItem value="batches">Batches</SelectItem>
            <SelectItem value="sales">Sales</SelectItem>
            <SelectItem value="purchases">Purchases</SelectItem>
            <SelectItem value="suppliers">Suppliers</SelectItem>
            <SelectItem value="customers">Customers</SelectItem>
            <SelectItem value="expenses">Expenses</SelectItem>
            <SelectItem value="users">Users &amp; Roles</SelectItem>
            <SelectItem value="settings">Settings</SelectItem>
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
    </div>
  );
}
