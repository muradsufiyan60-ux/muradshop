import { useFormatters } from '@/hooks/useFormatters';

interface PayloadEntry {
  name?: string;
  dataKey?: string | number;
  value?: number | string;
  color?: string;
  payload?: Record<string, unknown>;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: PayloadEntry[];
  label?: string | number;
  valueType?: 'currency' | 'quantity' | 'auto';
  quantitySuffix?: string;
  labelFormatter?: (label: string | number) => string;
  extraRow?: (firstPayload: Record<string, unknown>) => { label: string; value: string } | null;
}

export function ChartTooltip({
  active,
  payload,
  label,
  valueType = 'currency',
  quantitySuffix = '',
  labelFormatter,
  extraRow,
}: ChartTooltipProps) {
  const { formatCurrency, formatQuantity } = useFormatters();

  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const formattedLabel = labelFormatter && label !== undefined ? labelFormatter(label) : label;
  const firstRaw = payload[0]?.payload;
  const extra = extraRow && firstRaw ? extraRow(firstRaw) : null;

  return (
    <div className="min-w-[170px] rounded-xl border border-border/80 bg-popover/95 px-3.5 py-2.5 text-xs text-popover-foreground shadow-lg backdrop-blur-md">
      {formattedLabel !== undefined && formattedLabel !== '' ? (
        <p className="mb-1.5 border-b border-border/60 pb-1 font-semibold text-foreground">
          {String(formattedLabel)}
        </p>
      ) : null}
      <div className="space-y-1">
        {payload.map((entry, idx) => {
          const key = String(entry.dataKey ?? idx);
          const isQty =
            valueType === 'quantity' ||
            (valueType === 'auto' &&
              (key.toLowerCase().includes('qty') ||
                key.toLowerCase().includes('quantity') ||
                key.toLowerCase().includes('count')));

          const formattedVal = isQty
            ? `${formatQuantity(entry.value)}${quantitySuffix ? ` ${quantitySuffix}` : ''}`
            : formatCurrency(entry.value);

          return (
            <div key={`${key}-${idx}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: entry.color || '#047857' }}
                />
                <span>{entry.name ?? key}</span>
              </span>
              <span className="font-semibold tabular-nums text-foreground">{formattedVal}</span>
            </div>
          );
        })}
        {extra ? (
          <div className="mt-1.5 flex items-center justify-between gap-4 border-t border-border/60 pt-1 text-[11px]">
            <span className="text-muted-foreground">{extra.label}</span>
            <span className="font-semibold tabular-nums text-primary">{extra.value}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
