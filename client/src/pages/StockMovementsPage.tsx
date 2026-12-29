import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { inventoryService, type StockMovementDTO } from '@/services/inventoryService';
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

export function StockMovementsPage() {
  const { formatDateTime, formatQuantity } = useFormatters();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [movementType, setMovementType] = useState('all');

  const { data: res, isLoading } = useQuery({
    queryKey: ['stock-movements', page, debouncedSearch, movementType],
    queryFn: () =>
      inventoryService.listMovements({
        page,
        limit: 20,
        search: debouncedSearch || undefined,
        movementType,
      }),
  });

  const columns: ColumnDef<StockMovementDTO>[] = [
    {
      key: 'createdAt',
      header: 'Date & Time',
      render: (row) => (
        <span className="text-xs text-muted-foreground">{formatDateTime(row.createdAt)}</span>
      ),
    },
    {
      key: 'product',
      header: 'Product',
      render: (row) => (
        <div>
          <p className="font-medium">{row.productName}</p>
          <p className="text-xs text-muted-foreground">
            {row.productSku} {row.batchNumber ? `· Batch ${row.batchNumber}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Movement Type',
      render: (row) => (
        <Badge variant="outline" className="capitalize">
          {row.movementType.replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'qty',
      header: 'Qty',
      render: (row) => (
        <span className="tabular-nums font-semibold">
          {formatQuantity(row.quantity)} {row.unitAbbr}
        </span>
      ),
    },
    {
      key: 'transition',
      header: 'Stock Change',
      render: (row) => (
        <span className="tabular-nums text-xs text-muted-foreground">
          {formatQuantity(row.previousStock)} →{' '}
          <strong className="text-foreground">{formatQuantity(row.newStock)}</strong>{' '}
          {row.unitAbbr}
        </span>
      ),
    },
    {
      key: 'reference',
      header: 'Reference',
      render: (row) => (
        <div>
          <p className="font-mono text-xs">{row.referenceCode || '—'}</p>
          <p className="text-xs text-muted-foreground line-clamp-1">{row.reason || '—'}</p>
        </div>
      ),
    },
    {
      key: 'user',
      header: 'User',
      render: (row) => <span className="text-sm">{row.userName}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Movement Ledger"
        description="Complete audit history of every stock inflow, sale deduction, adjustment, return, and write-off."
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search product, SKU, reference, or notes..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9"
          />
        </div>

        <Select
          value={movementType}
          onValueChange={(v) => {
            setMovementType(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-[190px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Movement Types</SelectItem>
            <SelectItem value="initial_stock">Initial Stock</SelectItem>
            <SelectItem value="purchase_receipt">Purchase Receipt</SelectItem>
            <SelectItem value="purchase_return">Purchase Return</SelectItem>
            <SelectItem value="sale">Sale Deduction</SelectItem>
            <SelectItem value="sale_return">Sale Return</SelectItem>
            <SelectItem value="adjustment_in">Adjustment In</SelectItem>
            <SelectItem value="adjustment_out">Adjustment Out</SelectItem>
            <SelectItem value="damaged">Damaged</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="transfer_out">Transfer</SelectItem>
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
