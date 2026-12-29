export function formatCurrency(
  amount: string | number | null | undefined,
  currency = 'ETB'
): string {
  const numeric = typeof amount === 'number' ? amount : Number.parseFloat(String(amount ?? '0'));
  const safeValue = Number.isFinite(numeric) ? numeric : 0;

  return `${currency} ${safeValue.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCompactCurrency(
  amount: string | number | null | undefined,
  currency = 'ETB'
): string {
  const numeric = typeof amount === 'number' ? amount : Number.parseFloat(String(amount ?? '0'));
  const safeValue = Number.isFinite(numeric) ? numeric : 0;
  const abs = Math.abs(safeValue);
  const sign = safeValue < 0 ? '-' : '';

  if (abs >= 1_000_000) {
    return `${sign}${currency} ${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${currency} ${(abs / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  }
  return `${sign}${currency} ${abs.toFixed(0)}`;
}

export function formatCompactNumber(value: string | number | null | undefined): string {
  const numeric = typeof value === 'number' ? value : Number.parseFloat(String(value ?? '0'));
  const safeValue = Number.isFinite(numeric) ? numeric : 0;
  const abs = Math.abs(safeValue);
  const sign = safeValue < 0 ? '-' : '';

  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return `${sign}${abs.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

export function formatQuantity(qty: string | number | null | undefined): string {
  const numeric = typeof qty === 'number' ? qty : Number.parseFloat(String(qty ?? '0'));
  const safeValue = Number.isFinite(numeric) ? numeric : 0;
  return Number.isInteger(safeValue)
    ? safeValue.toLocaleString('en-US')
    : safeValue.toLocaleString('en-US', { maximumFractionDigits: 3 });
}

export function formatDate(
  value: string | Date | null | undefined,
  timezone = 'Africa/Addis_Ababa',
  dateFormat = 'YYYY-MM-DD'
): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  const iso = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);

  if (dateFormat === 'DD/MM/YYYY') {
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }
  if (dateFormat === 'MM/DD/YYYY') {
    const [y, m, d] = iso.split('-');
    return `${m}/${d}/${y}`;
  }
  return iso;
}

export function formatDateTime(
  value: string | Date | null | undefined,
  timezone = 'Africa/Addis_Ababa'
): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
