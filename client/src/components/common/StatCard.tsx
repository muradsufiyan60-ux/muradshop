import { ArrowDownRight, ArrowUpRight, type LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  tone?: 'default' | 'success' | 'warning' | 'danger';
  trend?: {
    value: number;
    label?: string;
  };
  loading?: boolean;
  onClick?: () => void;
  className?: string;
}

const toneStyles: Record<NonNullable<StatCardProps['tone']>, string> = {
  default: 'bg-primary/10 text-primary ring-1 ring-primary/15',
  success: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/20',
  warning: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/20',
  danger: 'bg-red-500/15 text-red-700 dark:text-red-300 ring-1 ring-red-500/20',
};

const cardBorderAccent: Record<NonNullable<StatCardProps['tone']>, string> = {
  default: 'border-border/80',
  success: 'border-emerald-500/25',
  warning: 'border-amber-500/30',
  danger: 'border-red-500/30',
};

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = 'default',
  trend,
  loading = false,
  onClick,
  className,
}: StatCardProps) {
  if (loading) {
    return (
      <Card className={className}>
        <CardContent className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 flex-1">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-7 w-28" />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton className="h-10 w-10 rounded-xl" />
          </div>
        </CardContent>
      </Card>
    );
  }

  const isPositiveTrend = trend && trend.value >= 0;

  return (
    <Card
      onClick={onClick}
      className={cn(
        'relative overflow-hidden transition-all duration-200 hover:shadow-md',
        cardBorderAccent[tone],
        onClick && 'cursor-pointer hover:-translate-y-0.5 hover:border-primary/50',
        className
      )}
    >
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {title}
            </p>
            <p
              title={String(value)}
              className="mt-2 truncate text-xl sm:text-2xl font-bold tracking-tight tabular-nums text-foreground"
            >
              {value}
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {trend && Number.isFinite(trend.value) ? (
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                    isPositiveTrend
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-red-500/15 text-red-700 dark:text-red-300'
                  )}
                >
                  {isPositiveTrend ? (
                    <ArrowUpRight className="h-3 w-3" />
                  ) : (
                    <ArrowDownRight className="h-3 w-3" />
                  )}
                  {isPositiveTrend ? '+' : ''}
                  {trend.value.toFixed(1)}%
                </span>
              ) : null}
              {subtitle ? (
                <p title={subtitle} className="truncate text-xs text-muted-foreground">
                  {subtitle}
                </p>
              ) : trend?.label ? (
                <p className="truncate text-xs text-muted-foreground">{trend.label}</p>
              ) : null}
            </div>
          </div>
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
              toneStyles[tone]
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
