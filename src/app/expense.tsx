import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { today } from '@/lib/dates';
import { deleteExpense, saveExpense } from '@/lib/db';
import { parseAmount, rupees } from '@/lib/money';
import { useStore } from '@/lib/store';
import type { ExpenseCategory } from '@/lib/types';
import { confirm } from '@/ui/confirm';
import { DateField } from '@/ui/date-field';
import { CATEGORIES } from '@/ui/entries';
import { Choice, Field, Label, useSave } from '@/ui/form';
import { Button, goBack, IconButton, Page } from '@/ui/kit';

export default function ExpenseForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const old = useStore().expenses.find((e) => e.id === id);
  const { busy, run } = useSave();
  const [category, setCategory] = useState<ExpenseCategory | null>(old?.category ?? null);
  const [text, setText] = useState(old ? String(old.amount) : '');
  const [date, setDate] = useState(old?.date ?? today());
  const [note, setNote] = useState(old?.note ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const amount = parseAmount(text);

  const save = async () => {
    const e: Record<string, string> = {};
    if (!amount) e.amount = 'Enter the amount spent.';
    if (!category) e.category = 'Choose what it was for.';
    setErrors(e);
    if (Object.keys(e).length) return;
    const ok = await run(() => saveExpense(id ?? null, { category: category!, amount: amount!, date, note: note.trim(), createdAt: old?.createdAt ?? Date.now() }), `${rupees(amount!)} expense saved`);
    if (ok) goBack();
  };

  return (
    <Page title={id ? 'Edit expense' : 'Add expense'} footer={<Button label={id ? 'Save changes' : 'Save expense'} busy={busy} onPress={save} />}
      right={id ? <IconButton icon="trash-can-outline" label="Delete expense" onPress={() => confirm({
        title: 'Delete this expense?', message: 'It is removed from your accounts.', action: 'Delete',
        onConfirm: async () => { if (await run(() => deleteExpense(id), 'Expense deleted')) goBack(); },
      })} /> : undefined}>
      <Field label="Amount" prefix="₹" value={text} onChangeText={(v) => { setText(v); setErrors({}); }} error={errors.amount} keyboardType="decimal-pad" placeholder="0" autoFocus={!id} />
      <Label label="Spent on" error={errors.category}><Choice options={CATEGORIES} value={category} onChange={(v) => { setCategory(v); setErrors({}); }} /></Label>
      <DateField label="Date" value={date} onChange={setDate} max={today()} />
      <Field label="Note" value={note} onChangeText={setNote} placeholder="Plumber for room 204" />
    </Page>
  );
}
