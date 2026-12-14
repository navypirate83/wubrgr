/* =====================================================================
   THE PEOPLE | HEALTH SWITCH (top of both Admin pages)
   Two buttons side by side as one rounded bar, the page you are on
   filled in orange. Tapping the other one swaps to that page without
   going back through Settings. It REPLACES the page instead of piling
   a new one on top, so the Back arrow still goes to Settings, the way
   it did before.
   ===================================================================== */

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useColors } from '@/hooks/useTheme';
import { FONT } from '@/theme/fonts';
import { ROUND } from '@/theme/radius';
import { RADIUS } from '@/theme/colors';

// The two pages: where each lives, its name and its icon
const PAGES = [
  { id: 'people', name: 'People', href: '/admin', icon: 'people-outline' },
  { id: 'health', name: 'Health', href: '/health', icon: 'pulse-outline' },
] as const;

export default function AdminSwitch({ page }: { page: 'people' | 'health' }) {
  const colors = useColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Admin page" style={[styles.bar, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      {PAGES.map((p) => {
        const picked = p.id === page;
        const color = picked ? colors.accentText : colors.text;
        return (
          // One page: filled orange when it is the one you are on
          <Pressable
            key={p.id}
            accessibilityRole="radio"
            accessibilityLabel={p.name}
            accessibilityState={{ checked: picked }}
            onPress={() => { if (!picked) router.replace(p.href as never); }}
            style={({ pressed }) => [styles.segment, picked && { backgroundColor: colors.accent }, pressed && !picked && { backgroundColor: colors.surfaceHover }]}
          >
            <Ionicons name={p.icon} size={18} color={color} />
            <Text style={[styles.label, { color }]}>{p.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// A rounded outline split into two equal parts, each 44 points tall (a comfortable finger size)
const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderWidth: 1, borderRadius: RADIUS, padding: 3, gap: 3, alignSelf: 'stretch' },
  segment: { flex: 1, minHeight: 44, borderRadius: ROUND.small, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  label: { fontSize: FONT.body, fontWeight: '600' },
});
