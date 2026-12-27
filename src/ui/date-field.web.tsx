import type { DateFieldProps } from './date-field';
import { Label } from './form';
import { font, useColors } from './theme';

export function DateField({ label, value, onChange, hint, max }: DateFieldProps) {
  const c = useColors();
  return (
    <Label label={label} hint={hint}>
      <input type="date" aria-label={label} value={value} max={max} onChange={(e) => e.target.value && onChange(e.target.value)}
        style={{ height: 53, boxSizing: 'border-box', borderRadius: 16, border: `1.5px solid ${c.line}`, background: c.card, color: c.ink, colorScheme: c.dark ? 'dark' : 'light', padding: '0 15px', fontFamily: font.medium, fontSize: 16 }} />
    </Label>
  );
}
