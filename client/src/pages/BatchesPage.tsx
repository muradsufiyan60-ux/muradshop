import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertCircle, CalendarClock, CheckCircle2, Search, ShieldAlert } from 'lucide-react';
import { batchService, type StockBatchDTO } from '@/services/inventoryService';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { PageHeader } from '@/components/common/PageHeader';
import { StatCard } from '@/components/common/StatCard';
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
import { useFormatters } from '@/hooks/useFormatters';

function getDaysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(`${dateStr}T00:00:00`);
  return Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function BatchesPage() {
  const { hasPermission } = useAuth();
  const { formatDate, formatQuantity } = useFormatters();
  const canManage = hasPermission('batches:manage');
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [expiryWindow, setExpiryWindow] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [actionBatch, setActionBatch] = useState<StockBatchDTO | null>(null);
  const [targetStatus, setTargetStatus] = useState<'expired' | 'quarantined'>('expired');
  const [reason, setReason] = useState('');

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['batches', 'summary'],
    queryFn: batchService.getSummary,
  });

  const { data: batchesRes, isLoading } = useQuery({
    queryKey: ['batches', page, debouncedSearch, expiryWindow, statusFilter],
    queryFn: () =>
      batchService.list({
        page,
        limit: 15,
        search: debouncedSearch || undefined,
        expiryWindow,
        status: statusFilter,
      }),
  });

  const statusMutation = useMutation({
    mutationFn: () =>
      batchService.updateStatus(actionBatch!.id, {
        status: targetStatus,
        reason,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['batches'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Batch status updated and inventory reconciled');
      setActionBatch(null);
      setReason('');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Update failed'),
  });

  const columns: ColumnDef<StockBatchDTO>[] = [
    {
      key: 'batchNumber',
      header: 'Batch #',
      render: (row) => (
        <div>
          <p className="font-medium font-mono text-xs">{row.batchNumber}</p>
          <p className="text-xs text-muted-foreground">{row.supplierName || 'Internal / Opening'}</p>
        </div>
      ),
    },
    {
      key: 'product',
      header: 'Product',
      render: (row) => (
        <div>
          <p className="font-medium">{row.productName}</p>
          <p className="text-xs text-muted-foreground">{row.productSku}</p>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Remaining / Received',
      render: (row) => (
        <span className="tabular-nums text-sm">
          <strong>{formatQuantity(row.quantityRemaining)}</strong> /{' '}
          {formatQuantity(row.quantityReceived)} {row.unitAbbr}
        </span>
      ),
    },
    {
      key: 'expiration',
      header: 'Expiration Date',
      render: (row) => {
        if (!row.expirationDate) {
          return <span className="text-xs text-muted-foreground">No expiration</span>;
        }
        const days = getDaysUntil(row.expirationDate);
        return (
          <div className="flex items-center gap-2">
            <span className="tabular-nums text-sm">{formatDate(row.expirationDate)}</span>
            {days !== null && days < 0 ? (
              <Badge variant="destructive">Expired</Badge>
            ) : days !== null && days <= 7 ? (
              <Badge variant="destructive">{days}d left</Badge>
            ) : days !== null && days <= 30 ? (
              <Badge variant="warning">{days}d left</Badge>
            ) : days !== null && days <= 60 ? (
              <Badge variant="secondary">{days}d left</Badge>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge
          variant={
            row.status === 'active'
              ? 'success'
              : row.status === 'expired'
                ? 'destructive'
                : 'secondary'
          }
        >
          {row.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      className: 'text-right',
      render: (row) =>
        canManage && row.status === 'active' && Number(row.quantityRemaining) > 0 ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setActionBatch(row);
              setTargetStatus('expired');
              setReason('');
            }}
          >
            Write Off / Quarantine
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Batches &amp; Expiration (FEFO)"
        description="Track batch receipt dates, monitor 7/30/60-day expiry windows, and enforce First-Expired-First-Out stock rotation."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Expired Batches"
          value={summary?.expiredCount ?? 0}
          icon={AlertCircle}
          tone={summary?.expiredCount ? 'danger' : 'default'}
          loading={summaryLoading}
          onClick={() => {
            setExpiryWindow('expired');
            setPage(1);
          }}
        />
        <StatCard
          title="Expiring <= 7 Days"
          value={summary?.expiring7Count ?? 0}
          icon={ShieldAlert}
          tone={summary?.expiring7Count ? 'warning' : 'default'}
          loading={summaryLoading}
          onClick={() => {
            setExpiryWindow('expiring_7');
            setPage(1);
          }}
        />
        <StatCard
          title="Expiring <= 30 Days"
          value={summary?.expiring30Count ?? 0}
          icon={CalendarClock}
          tone={summary?.expiring30Count ? 'warning' : 'default'}
          loading={summaryLoading}
          onClick={() => {
            setExpiryWindow('expiring_30');
            setPage(1);
          }}
        />
        <StatCard
          title="Expiring <= 60 Days"
          value={summary?.expiring60Count ?? 0}
          icon={CheckCircle2}
          tone="default"
          loading={summaryLoading}
          onClick={() => {
            setExpiryWindow('expiring_60');
            setPage(1);
          }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search batch # or product..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>

        <Select
          value={expiryWindow}
          onValueChange={(v) => {
            setExpiryWindow(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-[190px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Expiry Windows</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="expiring_7">Expiring in 7 Days</SelectItem>
            <SelectItem value="expiring_30">Expiring in 30 Days</SelectItem>
            <SelectItem value="expiring_60">Expiring in 60 Days</SelectItem>
            <SelectItem value="no_expiry">No Expiration Date</SelectItem>
          </SelectContent>
        </Select>

        <Select
          value={statusFilter}
          onValueChange={(v) => {
            setStatusFilter(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="depleted">Depleted</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="quarantined">Quarantined</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={batchesRes?.data ?? []}
        getRowKey={(r) => r.id}
        loading={isLoading}
        page={batchesRes?.meta?.page ?? 1}
        totalPages={batchesRes?.meta?.totalPages ?? 1}
        total={batchesRes?.meta?.total}
        onPageChange={setPage}
      />

      <Dialog open={Boolean(actionBatch)} onOpenChange={(o) => !o && setActionBatch(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Write Off / Quarantine Batch</DialogTitle>
            <DialogDescription>
              Batch {actionBatch?.batchNumber} ({actionBatch?.productName}) has{' '}
              {formatQuantity(actionBatch?.quantityRemaining)} {actionBatch?.unitAbbr} remaining.
              This will deduct it from sellable stock and log a movement.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Action</Label>
              <Select
                value={targetStatus}
                onValueChange={(v) => setTargetStatus(v as 'expired' | 'quarantined')}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="expired">Mark as Expired</SelectItem>
                  <SelectItem value="quarantined">Quarantine Batch</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Reason</Label>
              <Textarea
                rows={3}
                placeholder="Reason for write-off or quarantine..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setActionBatch(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={reason.trim().length < 3 || statusMutation.isPending}
              onClick={() => statusMutation.mutate()}
            >
              {statusMutation.isPending ? 'Saving...' : 'Confirm Write-Off'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
