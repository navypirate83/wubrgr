/* =====================================================================
   WHAT MAY A CHAT ASSISTANT CHANGE?
   A hook for screens that show the chat editing switches or mark the decks
   a chat assistant may change. It asks the server each time the screen
   comes into view and draws again when the answer changes.
   ===================================================================== */

import { useCallback, useSyncExternalStore } from 'react';
import { useFocusEffect } from 'expo-router';
import { chatAccess, chatAccessVersion, onChatAccessChange, refreshChatAccess, type ChatAccess } from '@/lib/chatAccess';

export function useChatAccess(): ChatAccess | null {
  useSyncExternalStore(onChatAccessChange, chatAccessVersion, chatAccessVersion);
  useFocusEffect(useCallback(() => { void refreshChatAccess(); }, []));
  return chatAccess();
}
