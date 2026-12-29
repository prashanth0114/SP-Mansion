import { formatDate } from '@/lib/dates';
import { deletePayment } from '@/lib/db';
import { isIncome } from '@/lib/ledger';
import { rupees } from '@/lib/money';
import { hasReceipt, receiptPayments } from '@/lib/receipt';
import { useStore } from '@/lib/store';
import type { ExpenseCategory, Payment, PaymentType, PayMethod } from '@/lib/types';

import { confirm } from './confirm';
import type { Option } from './form';
import { useSave } from './form';
import { IconButton, IconTile, Row, Txt, type IconName } from './kit';
import { openReceipt } from './receipt';
import { useColors } from './theme';
import { useToast } from './toast';

export const PAYMENT: Record<PaymentType, { label: string; icon: IconName }> = {
  rent: { label: 'Rent', icon: 'home-variant-outline' },
  eb: { label: 'Electricity', icon: 'flash-outline' },
  advance: { label: 'Advance received', icon: 'safe' },
  refund: { label: 'Advance refunded', icon: 'cash-refund' },
  deduction: { label: 'Kept from advance', icon: 'content-cut' },
  maintenance: { label: 'Maintenance', icon: 'wrench-outline' },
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

/** `among` is the list to look in for payments that belong on the same receipt. */
export function PaymentRow({ p, among, last, showName }: { p: Payment; among: Payment[]; last?: boolean; showName?: boolean }) {
  const c = useColors();
  const { run } = useSave();
  const toast = useToast();
  const { settings } = useStore();
  const receipt = () => openReceipt(settings.propertyName, receiptPayments(p, among), toast);
  const meta = PAYMENT[p.type];
  const out = p.type === 'refund';
  const open = () => confirm({
    title: `${meta.label} · ${rupees(p.amount)}`,
    message: [`${p.tenantName}, ${p.roomNumber}`, `${formatDate(p.date)} by ${methodLabel(p.method)}`, p.rentFor, p.note, '', 'Deleting puts the amount back on their balance.'].filter((x, i) => x || i === 4).join('\n'),
    action: 'Delete', cancel: 'Close',
    onConfirm: () => run(() => deletePayment(p.id), 'Payment deleted'),
  });
  return (
    <Row last={last} onPress={open} action={hasReceipt(p) ? <IconButton icon="receipt-text-outline" label={`Receipt for ${rupees(p.amount)} from ${p.tenantName}`} bg={c.sunk} onPress={receipt} /> : undefined} left={<IconTile icon={meta.icon} />}
      title={showName ? p.tenantName : meta.label}
      sub={`${showName ? `${meta.label} · ` : ''}${formatDate(p.date)} · ${methodLabel(p.method)}`}
      right={<Txt v="strong" color={isIncome(p.type) ? c.good : c.ink}>{out ? '−' : isIncome(p.type) ? '+' : ''}{rupees(p.amount)}</Txt>} />
  );
}
