/* =====================================================================
   THE NEW LIST WINDOW
   Asks for a new list's name (a name like "List 2" is filled in), with an
   optional "Import cards" part to fill it from a pasted list, a link or a
   file (the same box the new binder and new deck windows use: see
   decks/ImportSource.tsx). Nothing is made until "Create list" is tapped.
   The Lists page does the making; the window waits for it to finish, since
   looking up imported cards takes a few seconds.
   ===================================================================== */

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import PopupWindow from '@/components/PopupWindow';
import TextField from '@/components/TextField';
import ImportSource from '@/components/decks/ImportSource';
import { useColors } from '@/hooks/useTheme';
import { nextListName } from '@/lib/listStorage';

type Props = {
  nameLimit: number;   // the longest a list's name can be
  // The name and (when importing) what was typed or pasted
  onCreate: (name: string, source?: string) => Promise<void>;
  onCancel: () => void;
};

export default function NewListDialog({ nameLimit, onCreate, onCancel }: Props) {
  const colors = useColors();
  // The name being typed, the cards to import (and whether their box is open),
  // and whether the list is being made right now
  const [name, setName] = useState(nextListName);
  const [source, setSource] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [working, setWorking] = useState(false);

  // "Create list" (or Return in the name box)
  async function create() {
    if (!name.trim() || working) return;
    setWorking(true);
    try {
      await onCreate(name.trim(), importOpen && source.trim() ? source : undefined);
    } finally {
      setWorking(false);
    }
  }

  return (
    <PopupWindow title="New list" onClose={onCancel}
                 buttons={[
                   { label: 'Cancel', onPress: onCancel, kind: 'secondary', disabled: working },
                   { label: working ? 'Working…' : 'Create list', onPress: create, disabled: !name.trim() || working },
                 ]}>
      <View style={styles.body}>
        <TextField
          label="Name"
          value={name}
          onChangeText={setName}
          onSubmitEditing={create}
          returnKeyType="done"
          selectTextOnFocus
          maxLength={nameLimit}
          autoCapitalize="words"
        />
        {/* Import cards (optional): opens a box for a list, a link or a file */}
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: importOpen }} onPress={() => setImportOpen(!importOpen)} style={styles.importToggle}>
          <Text style={[styles.importToggleText, { color: colors.accent }]}>{importOpen ? "− Don't import cards" : '+ Import cards (optional)'}</Text>
        </Pressable>
        {importOpen && <ImportSource value={source} onChange={setSource} disabled={working} />}
      </View>
    </PopupWindow>
  );
}

// The look: the name box, then the "Import cards" line (matching the new deck window)
const styles = StyleSheet.create({
  body: { gap: 8 },
  importToggle: { paddingVertical: 8 },
  importToggleText: { fontSize: 15, fontWeight: '600' },
});
