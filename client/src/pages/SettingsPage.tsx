import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Save } from 'lucide-react';
import { adminService } from '@/services/adminService';
import { useAuth } from '@/hooks/useAuth';
import { PageHeader } from '@/components/common/PageHeader';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export function SettingsPage() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('settings:manage');
  const queryClient = useQueryClient();

  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: adminService.getSettings,
  });

  const [formState, setFormState] = useState({
    businessName: 'Murad Shop',
    businessLogoUrl: '',
    businessAddress: '',
    businessPhone: '',
    currency: 'ETB',
    dateFormat: 'YYYY-MM-DD',
    timezone: 'Africa/Addis_Ababa',
    taxEnabled: false,
    taxRate: '15.00',
    taxLabel: 'VAT',
    receiptHeader: '',
    receiptFooter: '',
    showTaxOnReceipt: true,
    defaultLowStockThreshold: 10,
    allowNegativeStock: false,
    paymentMethodsText: 'Cash, Bank Transfer, Mobile Money',
  });

  useEffect(() => {
    if (settings) {
      setFormState({
        businessName: settings.businessName,
        businessLogoUrl: settings.businessLogoUrl ?? '',
        businessAddress: settings.businessAddress ?? '',
        businessPhone: settings.businessPhone ?? '',
        currency: settings.currency,
        dateFormat: settings.dateFormat,
        timezone: settings.timezone,
        taxEnabled: settings.taxEnabled,
        taxRate: settings.taxRate,
        taxLabel: settings.taxLabel,
        receiptHeader: settings.receiptHeader ?? '',
        receiptFooter: settings.receiptFooter ?? '',
        showTaxOnReceipt: settings.showTaxOnReceipt,
        defaultLowStockThreshold: settings.defaultLowStockThreshold,
        allowNegativeStock: settings.allowNegativeStock,
        paymentMethodsText: settings.paymentMethods.join(', '),
      });
    }
  }, [settings]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const methods = formState.paymentMethodsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (methods.length === 0) {
        throw new Error('Provide at least one payment method.');
      }
      return adminService.updateSettings({
        businessName: formState.businessName,
        businessLogoUrl: formState.businessLogoUrl || null,
        businessAddress: formState.businessAddress || null,
        businessPhone: formState.businessPhone || null,
        currency: formState.currency,
        dateFormat: formState.dateFormat,
        timezone: formState.timezone,
        taxEnabled: formState.taxEnabled,
        taxRate: Number(formState.taxRate),
        taxLabel: formState.taxLabel,
        receiptHeader: formState.receiptHeader || null,
        receiptFooter: formState.receiptFooter || null,
        showTaxOnReceipt: formState.showTaxOnReceipt,
        defaultLowStockThreshold: Number(formState.defaultLowStockThreshold),
        allowNegativeStock: formState.allowNegativeStock,
        paymentMethods: methods,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      toast.success('Business settings updated');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed'),
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading business settings...</p>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Business Settings"
        description="Configure store profile, currency, timezone, tax rules, receipts, thresholds, and payment methods."
        actions={
          canManage ? (
            <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
              <Save className="h-4 w-4" />
              {saveMutation.isPending ? 'Saving...' : 'Save Settings'}
            </Button>
          ) : (
            <Badge variant="outline">View Only</Badge>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Business Identity &amp; Locale</CardTitle>
            <CardDescription>Displayed on invoices, receipts, and exported reports</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>Business Name</Label>
              <Input
                disabled={!canManage}
                value={formState.businessName}
                onChange={(e) => setFormState((s) => ({ ...s, businessName: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input
                  disabled={!canManage}
                  value={formState.businessPhone}
                  onChange={(e) => setFormState((s) => ({ ...s, businessPhone: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Logo URL</Label>
                <Input
                  disabled={!canManage}
                  placeholder="https://..."
                  value={formState.businessLogoUrl}
                  onChange={(e) => setFormState((s) => ({ ...s, businessLogoUrl: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Address</Label>
              <Input
                disabled={!canManage}
                value={formState.businessAddress}
                onChange={(e) => setFormState((s) => ({ ...s, businessAddress: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Currency</Label>
                <Input
                  disabled={!canManage}
                  value={formState.currency}
                  onChange={(e) => setFormState((s) => ({ ...s, currency: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Date Format</Label>
                <Select
                  disabled={!canManage}
                  value={formState.dateFormat}
                  onValueChange={(v) => setFormState((s) => ({ ...s, dateFormat: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="YYYY-MM-DD">YYYY-MM-DD</SelectItem>
                    <SelectItem value="DD/MM/YYYY">DD/MM/YYYY</SelectItem>
                    <SelectItem value="MM/DD/YYYY">MM/DD/YYYY</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Time Zone</Label>
                <Input
                  disabled={!canManage}
                  value={formState.timezone}
                  onChange={(e) => setFormState((s) => ({ ...s, timezone: e.target.value }))}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tax, Inventory &amp; Receipts</CardTitle>
            <CardDescription>POS behavior, stock safety rules, and payment methods</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border px-3 py-2">
              <div>
                <p className="text-sm font-medium">Enable Sales Tax</p>
                <p className="text-xs text-muted-foreground">
                  Apply tax percentage automatically at checkout
                </p>
              </div>
              <Switch
                disabled={!canManage}
                checked={formState.taxEnabled}
                onCheckedChange={(v) => setFormState((s) => ({ ...s, taxEnabled: v }))}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tax Label</Label>
                <Input
                  disabled={!canManage}
                  value={formState.taxLabel}
                  onChange={(e) => setFormState((s) => ({ ...s, taxLabel: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Tax Rate (%)</Label>
                <Input
                  disabled={!canManage}
                  type="number"
                  step="0.01"
                  value={formState.taxRate}
                  onChange={(e) => setFormState((s) => ({ ...s, taxRate: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Default Low-Stock Threshold</Label>
                <Input
                  disabled={!canManage}
                  type="number"
                  value={formState.defaultLowStockThreshold}
                  onChange={(e) =>
                    setFormState((s) => ({
                      ...s,
                      defaultLowStockThreshold: Number(e.target.value),
                    }))
                  }
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                <Label className="text-xs">Allow Negative Stock Override</Label>
                <Switch
                  disabled={!canManage}
                  checked={formState.allowNegativeStock}
                  onCheckedChange={(v) => setFormState((s) => ({ ...s, allowNegativeStock: v }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Payment Methods (comma-separated)</Label>
              <Input
                disabled={!canManage}
                value={formState.paymentMethodsText}
                onChange={(e) =>
                  setFormState((s) => ({ ...s, paymentMethodsText: e.target.value }))
                }
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border px-3 py-2">
              <div>
                <p className="text-sm font-medium">Show Tax on Customer Receipt</p>
                <p className="text-xs text-muted-foreground">
                  Print tax breakdown line on sales invoices
                </p>
              </div>
              <Switch
                disabled={!canManage}
                checked={formState.showTaxOnReceipt}
                onCheckedChange={(v) => setFormState((s) => ({ ...s, showTaxOnReceipt: v }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Receipt Header Message</Label>
              <Input
                disabled={!canManage}
                placeholder="e.g., Fresh Groceries Everyday"
                value={formState.receiptHeader}
                onChange={(e) => setFormState((s) => ({ ...s, receiptHeader: e.target.value }))}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Receipt Footer Message</Label>
              <Textarea
                disabled={!canManage}
                rows={2}
                value={formState.receiptFooter}
                onChange={(e) => setFormState((s) => ({ ...s, receiptFooter: e.target.value }))}
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
