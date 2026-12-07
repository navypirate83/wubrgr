/* =====================================================================
   THE LIST PROPERTIES WINDOW ("Edit" on a picked list)
   Changes a list's name, where it is written, its cover symbol and its
   cover color: the same choices as a binder's properties.
   ===================================================================== */

import { useState } from 'react';
import PopupWindow from '@/components/PopupWindow';
import ListLookFields, { type ListForm } from './ListLookFields';
import { cleanCover, nameLimitFor } from '@/lib/binderStorage';
import type { ListLook } from '@/lib/listLook';
import type { CardList } from '@/lib/listStorage';

export default function ListPropertiesDialog({ list, onSave, onCancel }: {
  list: CardList;
  onSave: (changes: { name: string } & ListLook) => void;
  onCancel: () => void;
}) {
  // The window starts filled in with the list's current details
  const [form, setForm] = useState<ListForm>(() => ({
    name: list.name.slice(0, nameLimitFor(list.nameLayout)),
    symbol: list.color ?? '',
    cover: cleanCover(list.cover),
    layout: list.nameLayout === 'spine' ? 'spine' : 'front',
  }));

  // Save waits until the name isn't blank
  const canSave = form.name.trim().length > 0;

  // "Save": hand the changes to the screen
  function save() {
    if (!canSave) return;
    onSave({ name: form.name.trim().slice(0, nameLimitFor(form.layout)), color: form.symbol || null, cover: form.cover, nameLayout: form.layout });
  }

  return (
    <PopupWindow title="List properties" onClose={onCancel}
                 buttons={[
                   { label: 'Cancel', onPress: onCancel, kind: 'secondary' },
                   { label: 'Save', onPress: save, disabled: !canSave },
                 ]}>
      <ListLookFields form={form} onChange={setForm} onSubmit={save} />
    </PopupWindow>
  );
}
