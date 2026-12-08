/* =====================================================================
   A QR CODE
   Turns some text (a web address) into the square pattern a phone camera
   reads. The "qrcode-generator" library works out which little squares are
   dark; they are drawn here as one shape, on white so any camera can read
   it, whatever the app's theme.
   ===================================================================== */

import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import qrcode from 'qrcode-generator';

export default function QrCode({ value, size = 190 }: { value: string; size?: number }) {
  // Work out the squares (only again when the text changes)
  const { cells, path } = useMemo(() => {
    // 0 = pick the smallest size that fits; "M" = still readable with about 15% of it smudged
    const code = qrcode(0, 'M');
    code.addData(value);
    code.make();
    const count = code.getModuleCount();
    let shape = '';
    for (let row = 0; row < count; row++) {
      for (let column = 0; column < count; column++) {
        // One square, one unit wide, at its place in the grid
        if (code.isDark(row, column)) shape += `M${column} ${row}h1v1h-1z`;
      }
    }
    return { cells: count, path: shape };
  }, [value]);

  return (
    <View style={styles.card} accessible accessibilityRole="image" accessibilityLabel="QR code for the share link">
      <Svg width={size} height={size} viewBox={`0 0 ${cells} ${cells}`}>
        <Path d={path} fill="#000000" />
      </Svg>
    </View>
  );
}

// The white card around it (a camera needs a clear border to find the code)
const styles = StyleSheet.create({
  card: { alignSelf: 'center', backgroundColor: '#ffffff', borderRadius: 10, padding: 18 },
});
