import { formatDate } from '@/lib/dates';
import { deletePayment } from '@/lib/db';
import { isIncome } from '@/lib/ledger';
import { rupees } from '@/lib/money';
import type { ExpenseCategory, Payment, PaymentType, PayMethod } from '@/lib/types';

import { confirm } from './confirm';
import type { Option } from './form';
import { useSave } from './form';
import { IconTile, Row, Txt, type IconName } from './kit';
import { useColors } from './theme';

export const PAYMENT: Record<PaymentType, { label: string; icon: IconName }> = {
  rent: { label: 'Rent', icon: 'home-variant-outline' },
  eb: { label: 'Electricity', icon: 'flash-outline' },
  advance: { label: 'Advance received', icon: 'safe' },
  refund: { label: 'Advance refunded', icon: 'cash-refund' },
  deduction: { label: 'Kept from advance', icon: 'content-cut' },
  other: { label: 'Other income', icon: 'cash-plus' },
};
export const METHODS: Option<PayMethod>[] = [
  { value: 'upi', label: 'UPI', icon: 'cellphone' },
  { value: 'cash', label: 'Cash', icon: 'cash' },
  { value: 'bank', label: 'Bank', icon: 'bank-outline' },
];
export const CATEGORIES: Option<ExpenseCategory>[] = [
  { value: 'electricity', label: 'EB bill', icon: 'flash-outline' },
  { value: 'water', label: 'Water', icon: 'water-outline' },
  { value: 'salary', label: 'Salary', icon: 'account-tie-outline' },
  { value: 'repairs', label: 'Repairs', icon: 'hammer-wrench' },
  { value: 'cleaning', label: 'Cleaning', icon: 'broom' },
  { value: 'internet', label: 'Internet', icon: 'wifi' },
  { value: 'tax', label: 'Tax', icon: 'file-percent-outline' },
  { value: 'other', label: 'Other', icon: 'dots-horizontal' },
];
export const methodLabel = (m: PayMethod) => METHODS.find((x) => x.value === m)?.label ?? m;

export function PaymentRow({ p, last, showName }: { p: Payment; last?: boolean; showName?: boolean }) {
  const c = useColors();
  const { run } = useSave();
  const meta = PAYMENT[p.type];
  const out = p.type === 'refund';
  const open = () => confirm({
    title: `${meta.label} · ${rupees(p.amount)}`,
    message: [`${p.tenantName}, room ${p.roomNumber}`, `${formatDate(p.date)} by ${methodLabel(p.method)}`, p.note, '', 'Deleting puts the amount back on their balance.'].filter((x, i) => x || i === 3).join('\n'),
    action: 'Delete', cancel: 'Close',
    onConfirm: () => run(() => deletePayment(p.id), 'Payment deleted'),
  });
  return (
    <Row last={last} onPress={open} left={<IconTile icon={meta.icon} />}
      title={showName ? p.tenantName : meta.label}
      sub={`${showName ? `${meta.label} · ` : ''}${formatDate(p.date)} · ${methodLabel(p.method)}`}
      right={<Txt v="strong" color={isIncome(p.type) ? c.good : c.ink}>{out ? '−' : isIncome(p.type) ? '+' : ''}{rupees(p.amount)}</Txt>} />
  );
}
