/* =====================================================================
   THE "THIS IS SHARED" BADGE
   A small pale square with a QR symbol, laid over the lower left corner of
   a closed binder or notebook while it is shared, so you don't forget that
   other people can see it. (The lower right corner holds the cover symbol.)
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

export default function ShareBadge({ size }: { size: number }) {
  return (
    <View pointerEvents="none" accessible accessibilityLabel="Shared" style={[styles.badge, { width: size, height: size }]}>
      <Ionicons name="qr-code" size={Math.round(size * 0.72)} color="#14151a" />
    </View>
  );
}

// Where it sits: just in from the cover's lower left corner (past a binder's spine)
const styles = StyleSheet.create({
  badge: { position: 'absolute', left: '16%', bottom: '8%', backgroundColor: '#f1ece0', borderRadius: ROUND.tiny, alignItems: 'center', justifyContent: 'center' },
});
