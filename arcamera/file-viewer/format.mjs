// Locale-independent English formatting for dimensions, counts and file sizes.
// Always uses en-US so a phone set to French or German never formats 77.43 mm as 77,427 mm.

const INT_FMT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const FMT_1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const FMT_2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const FMT_3 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 });
const FMT_4 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });

export function formatDimension(value) {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs < 1e-9) return '0';
  if (abs >= 1000) return FMT_1.format(value);
  if (abs >= 1) return FMT_2.format(value);
  if (abs >= 0.01) return FMT_3.format(value);
  const rounded = FMT_4.format(value);
  return rounded === '0' ? '< 0.0001' : rounded;
}

export function formatMeasure(value, unit = 'mm') {
  return formatDimension(value) + ' ' + unit;
}

export function formatCount(value) {
  if (!Number.isFinite(value)) return '—';
  return INT_FMT.format(Math.round(value));
}

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes >= 1_000_000) return formatDimension(bytes / 1_000_000) + ' MB';
  if (bytes >= 1_000) return formatDimension(bytes / 1_000) + ' KB';
  return INT_FMT.format(Math.round(bytes)) + ' B';
}
