import { Alert, Platform } from 'react-native';

import { friendlyError } from '@/lib/errors';
import { rupees } from '@/lib/money';
import { exportPdf } from '@/lib/pdf';
import { receiptHtml, receiptNo } from '@/lib/receipt';
import type { Payment } from '@/lib/types';

type Toast = (text: string, tone?: 'good' | 'bad') => void;

export function openReceipt(property: string, list: Payment[], toast: Toast) {
  return exportPdf(receiptHtml(property, list), `Receipt ${receiptNo(list)} ${list[0].tenantName}`, 'A5')
    .catch((e) => toast(friendlyError(e), 'bad'));
}

/** Asked right after money is recorded, while the person is still standing there. */
export function offerReceipt(property: string, list: Payment[], toast: Toast) {
  if (!list.length) return;
  const text = `${rupees(list.reduce((n, p) => n + p.amount, 0))} received from ${list[0].tenantName}.`;
  if (Platform.OS === 'web') {
    if (window.confirm(`${text}\n\nMake a receipt?`)) openReceipt(property, list, toast);
    return;
  }
  Alert.alert('Payment recorded', text, [
    { text: 'Done', style: 'cancel' },
    { text: 'Make receipt', onPress: () => openReceipt(property, list, toast) },
  ]);
}
