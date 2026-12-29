import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bell, CheckCheck } from 'lucide-react';
import { adminService } from '@/services/adminService';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState } from '@/components/common/EmptyState';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useFormatters } from '@/hooks/useFormatters';

export function NotificationsPage() {
  const { formatDateTime } = useFormatters();
  const queryClient = useQueryClient();
  const [typeFilter, setTypeFilter] = useState('all');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', typeFilter, unreadOnly],
    queryFn: () => adminService.listNotifications({ type: typeFilter, unreadOnly }),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: number) => adminService.markNotificationRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => adminService.markAllNotificationsRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      toast.success('All notifications marked as read');
    },
  });

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications &amp; Alert Center"
        description="Real-time alerts for low stock, out of stock, expired/expiring batches, unpaid purchases, and customer balances."
        actions={
          <Button
            variant="outline"
            disabled={!data?.unreadCount || markAllMutation.isPending}
            onClick={() => markAllMutation.mutate()}
          >
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-[210px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Alert Types</SelectItem>
            <SelectItem value="low_stock">Low Stock</SelectItem>
            <SelectItem value="out_of_stock">Out of Stock</SelectItem>
            <SelectItem value="expiring_soon">Expiring Soon</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="unpaid_purchase">Unpaid Purchases</SelectItem>
            <SelectItem value="customer_balance">Customer Balances</SelectItem>
          </SelectContent>
        </Select>

        <Button
          variant={unreadOnly ? 'default' : 'outline'}
          size="sm"
          onClick={() => setUnreadOnly((u) => !u)}
        >
          {unreadOnly ? 'Showing Unread Only' : 'Show Unread Only'}
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Scanning inventory and financial alerts...</p>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No alerts right now"
          description="You are all caught up. Alerts appear automatically when stock runs low, batches approach expiration, or balances remain open."
        />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <Card key={n.id} className={n.isRead ? 'opacity-75' : 'border-primary/40'}>
              <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        n.severity === 'critical'
                          ? 'destructive'
                          : n.severity === 'warning'
                            ? 'warning'
                            : 'default'
                      }
                    >
                      {n.severity}
                    </Badge>
                    <p className="font-semibold text-sm">{n.title}</p>
                    {!n.isRead ? <Badge variant="success">New</Badge> : null}
                  </div>
                  <p className="text-sm text-muted-foreground">{n.message}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
                </div>
                {!n.isRead ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => markReadMutation.mutate(n.id)}
                  >
                    Mark Read
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
