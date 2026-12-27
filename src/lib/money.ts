/** Indian grouping: 1,25,000. Written by hand because Hermes builds differ in Intl support. */
export function rupees(amount: number): string {
  const n = Math.round(amount);
  const digits = String(Math.abs(n));
  const head = digits.slice(0, -3);
  const grouped = head ? `${head.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${digits.slice(-3)}` : digits;
  return `${n < 0 ? '−' : ''}₹${grouped}`;
}

export function shortRupees(amount: number): string {
  const a = Math.abs(amount);
  const sign = amount < 0 ? '−' : '';
  const trim = (n: number) => String(Number(n.toFixed(1)));
  if (a >= 1e7) return `${sign}₹${trim(a / 1e7)}Cr`;
  if (a >= 1e5) return `${sign}₹${trim(a / 1e5)}L`;
  if (a >= 1e3) return `${sign}₹${trim(a / 1e3)}k`;
  return `${sign}₹${Math.round(a)}`;
}

/** Parses a typed amount. Returns null when it is not a non-negative number. */
export function parseAmount(text: string): number | null {
  const t = text.replace(/[,\s₹]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  return Number(t);
}
