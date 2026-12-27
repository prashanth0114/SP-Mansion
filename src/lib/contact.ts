import { Linking } from 'react-native';

import { formatDate } from './dates';
import { rupees } from './money';
import type { Tenant } from './types';

export const digits = (phone: string) => phone.replace(/\D/g, '');
export const call = (phone: string) => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`);

/** Opens WhatsApp with the message typed in. The person still presses send. */
export function whatsApp(phone: string, text = '') {
  const d = digits(phone).replace(/^0+/, '');
  return Linking.openURL(`https://wa.me/${d.length === 10 ? `91${d}` : d}${text ? `?text=${encodeURIComponent(text)}` : ''}`);
}

export const rentMessage = (t: Tenant, amount: number, property: string) =>
  `Hi ${t.name}, a reminder that your rent of ${rupees(amount)} for ${property} is due on ${formatDate(t.nextDue)}. Thank you.`;
