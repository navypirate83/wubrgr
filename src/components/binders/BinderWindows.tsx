/* =====================================================================
   THE SHELF'S WINDOWS
   - Binder properties: rename a binder, and change its cover symbol and
     cover color. (There is no page count to set: the binder grows by itself
     as cards are added.)
   - Delete this binder?: asks first.
   (The New binder window is in NewBinderDialog.tsx, since the Card
   Finder uses it too.)
   ===================================================================== */

import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import SymbolText from '@/components/SymbolText';
import { nameLimitFor, cardCountText, cleanCover, minPagesFor, type Binder, type NameLayout } from '@/lib/binderStorage';
import { useColors } from '@/hooks/useTheme';
import PopupWindow from '@/components/PopupWindow';
import { CoverChoices, NameField, NameLayoutChoice, SymbolChoices } from './BinderChoices';

/* ---------------------------------------------------------------------
   BINDER PROPERTIES
   --------------------------------------------------------------------- */

// What "Save" hands back to the screen
export type BinderChanges = { name: string; color: string | null; cover: string; pages: number; nameLayout: NameLayout };

export function BinderPropertiesDialog({ binder, cardCount, onSave, onCancel }: {
  binder: Binder;
  cardCount: number;
  onSave: (changes: BinderChanges) => void;
  onCancel: () => void;
}) {
  // The window starts filled in with the binder's current details
  const [layout, setLayout] = useState<NameLayout>(binder.nameLayout === 'spine' ? 'spine' : 'front');
  const [name, setName] = useState(binder.name.slice(0, nameLimitFor(binder.nameLayout)));
  const [symbol, setSymbol] = useState(binder.color ?? '');
  const [cover, setCover] = useState(cleanCover(binder.cover));

  // Save waits until the name isn't blank
  const canSave = name.trim().length > 0;

  // "Save": hand the changes to the screen
  function save() {
    if (!canSave) return;
    onSave({ name: name.trim().slice(0, nameLimitFor(layout)), color: symbol || null, cover, pages: Math.max(minPagesFor(cardCount), binder.pages), nameLayout: layout });
  }

  return (
    <PopupWindow
      title="Binder properties"
      onClose={onCancel}
      buttons={[
        { label: 'Cancel', onPress: onCancel, kind: 'secondary' },
        { label: 'Save', onPress: save, disabled: !canSave },
      ]}
    >
      <NameField value={name} onChange={setName} onSubmit={save} layout={layout} />
      <NameLayoutChoice value={layout} onChange={(next) => { setLayout(next); setName((now) => now.slice(0, nameLimitFor(next))); }} />

      <SymbolChoices legend="Cover symbol" value={symbol} onChange={setSymbol} />
      <CoverChoices value={cover} onChange={setCover} />
    </PopupWindow>
  );
}

/* ---------------------------------------------------------------------
   DELETE THIS BINDER?
   --------------------------------------------------------------------- */

export function DeleteBinderDialog({ binder, cardCount, localMode, onDelete, onCancel }: {
  binder: Binder;
  cardCount: number;
  localMode: boolean;
  onDelete: () => void;
  onCancel: () => void;
}) {
  const colors = useColors();
  return (
    <PopupWindow
      title="Delete this binder?"
      onClose={onCancel}
      // "No" first (on the left), so the safe choice comes first
      buttons={[
        { label: 'No', onPress: onCancel, kind: 'secondary' },
        { label: 'Yes, delete', onPress: onDelete, kind: 'danger' },
      ]}
    >
      {/* Deleting a binder can't be undone */}
      <Text style={[styles.text, { color: colors.text }]}>
        "<SymbolText inline>{binder.name}</SymbolText>" and its {cardCountText(cardCount)} will be deleted.{' '}
        This can't be undone.
      </Text>
    </PopupWindow>
  );
}

// The windows' look
const styles = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 22 },
});
