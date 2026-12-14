/* =====================================================================
   THE NEW LIST WINDOW
   Asks for a new list's name (a name like "List 2" is filled in), where
   the name is written, a cover symbol and a cover color, with an optional
   "Import cards" part to fill it from a pasted list, a link or a file (the
   same box the new binder and new deck windows use: see
   decks/ImportSource.tsx). Nothing is made until "Create list" is tapped.
   The Lists page does the making; the window waits for it to finish, since
   looking up imported cards takes a few seconds.
   ===================================================================== */

import { FONT } from '@/theme/fonts';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import PopupWindow from '@/components/PopupWindow';
import ImportSource from '@/components/decks/ImportSource';
import ListLookFields, { type ListForm } from './ListLookFields';
import { useColors } from '@/hooks/useTheme';
import { DEFAULT_COVER, nameLimitFor } from '@/lib/binderStorage';
import type { ListLook } from '@/lib/listLook';
import { nextListName } from '@/lib/listStorage';

type Props = {
  // The name, the look picked and (when importing) what was typed or pasted
  onCreate: (name: string, look: ListLook, source?: string) => Promise<void>;
  onCancel: () => void;
};

export default function NewListDialog({ onCreate, onCancel }: Props) {
  const colors = useColors();
  // What's typed and picked, the cards to import (and whether their box is open),
  // and whether the list is being made right now
  const [form, setForm] = useState<ListForm>(() => ({ name: nextListName(), symbol: '', cover: DEFAULT_COVER, layout: 'front' }));
  const [source, setSource] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [working, setWorking] = useState(false);

  // "Create list" (or Return in the name box)
  async function create() {
    const name = form.name.trim().slice(0, nameLimitFor(form.layout));
    if (!name || working) return;
    setWorking(true);
    try {
      await onCreate(name, { color: form.symbol || null, cover: form.cover, nameLayout: form.layout },
                     importOpen && source.trim() ? source : undefined);
    } finally {
      setWorking(false);
    }
  }

  return (
    <PopupWindow title="New list" onClose={onCancel}
                 buttons={[
                   { label: 'Cancel', onPress: onCancel, kind: 'secondary', disabled: working },
                   { label: working ? 'Working…' : 'Create list', onPress: create, disabled: !form.name.trim() || working },
                 ]}>
      <ListLookFields form={form} onChange={setForm} onSubmit={create} />
      {/* Import cards (optional): opens a box for a list, a link or a file */}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: importOpen }} onPress={() => setImportOpen(!importOpen)} style={styles.importToggle}>
        <Text style={[styles.importToggleText, { color: colors.accent }]}>{importOpen ? "− Don't import cards" : '+ Import cards (optional)'}</Text>
      </Pressable>
      {importOpen && <ImportSource value={source} onChange={setSource} disabled={working} />}
    </PopupWindow>
  );
}

// The look: the "Import cards" line (matching the new binder window)
const styles = StyleSheet.create({
  importToggle: { paddingVertical: 8 },
  importToggleText: { fontSize: FONT.body, fontWeight: '600' },
});
