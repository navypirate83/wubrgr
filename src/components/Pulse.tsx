/* =====================================================================
   THE SEARCH PULSE
   Whatever is put inside fades gently out and back in, over and over, so
   you can spot the thing you searched for. The screen takes it away again
   (usually at the first touch). Used by the card list and by PRISM's
   Decks tab.
   ===================================================================== */

import { useEffect, type ReactElement } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

export default function Pulse({ children }: { children: ReactElement }) {
  // How solid it is: from fully (1) down to faint (0.35) and back, forever
  const glow = useSharedValue(1);
  useEffect(() => { glow.value = withRepeat(withTiming(0.35, { duration: 700 }), -1, true); }, [glow]);
  const style = useAnimatedStyle(() => ({ opacity: glow.value }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
