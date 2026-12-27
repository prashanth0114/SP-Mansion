import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, StyleSheet } from 'react-native';

import { formatDate, toDate, toISO } from '@/lib/dates';
import type { ISODate } from '@/lib/types';

import { Label } from './form';
import { Icon, Press, Txt } from './kit';
import { useColors } from './theme';

export type DateFieldProps = { label: string; value: ISODate; onChange: (d: ISODate) => void; hint?: string; max?: ISODate };

export function DateField({ label, value, onChange, hint, max }: DateFieldProps) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <Label label={label} hint={hint}>
      <Press onPress={() => setOpen(!open)} accessibilityLabel={`${label}, ${formatDate(value)}`} style={[s.box, { backgroundColor: c.card, borderColor: c.line }]}>
        <Icon name="calendar-month-outline" size={20} color={c.sub} />
        <Txt v="strong">{formatDate(value)}</Txt>
      </Press>
      {open ? (
        <DateTimePicker value={toDate(value)} mode="date" display={Platform.OS === 'ios' ? 'inline' : 'default'} maximumDate={max ? toDate(max) : undefined}
          onChange={(event, picked) => {
            if (Platform.OS !== 'ios') setOpen(false);
            if (event.type === 'set' && picked) onChange(toISO(picked));
          }} />
      ) : null}
    </Label>
  );
}

const s = StyleSheet.create({
  box: { flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 53, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 15 },
});
