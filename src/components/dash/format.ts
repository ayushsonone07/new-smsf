const nf = new Intl.NumberFormat('en-IN')

/** 12,34,567 style number; rounds to a whole number. */
export function fmt(value: number | null | undefined): string {
  return nf.format(Math.round(value ?? 0))
}

/** Whole-number percent of part in total; 0 when total is 0. */
export function pct(part: number, total: number): number {
  if (!total || total <= 0) return 0
  return Math.round((part / total) * 100)
}
