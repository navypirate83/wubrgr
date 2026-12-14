/* =====================================================================
   A CLOSED BINDER (the picture of one on the shelf)
   A cover a little taller than wide, with square corners on the spine
   side (left) and rounded corners on the opening side (right), like a
   real binder. A spine runs down the left side. The binder's name is
   written either ACROSS THE FRONT, in a label window near the top (up to 40
   characters, wrapping onto a few lines), or ALONG THE SPINE (up to 60, turned
   to read upwards, on two lines), as that binder chose. Its symbol (if it has
   one) sits in the lower right corner. A mana symbol is a colored circle already; a set symbol is
   a plain black shape, so it's drawn on a light round badge to show up on
   any cover color.
   Everything is measured from the cover's width, so the same picture
   works small (in a list row) or big (on a tablet).
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useQuery } from '@tanstack/react-query';
import { manaColor, setSymbolCode } from '@/lib/binderStorage';
import { loadSetIcons } from '@/lib/scryfall';
import { coverLook } from '@/lib/covers';
import { useColors } from '@/hooks/useTheme';
import SymbolText from '@/components/SymbolText';

type Props = {
  width: number;               // how wide the cover is, in points
  name?: string;
  colorCode?: string | null;   // the cover symbol's code ("U", or "set:mh3"), or null for none
  cover?: string;              // the cover color ("gold", or "#3a7bd5"); black if left out
  lifted?: boolean;            // drawn with a bigger shadow (while held)
  nameLayout?: 'front' | 'spine';   // where the name is written (across the front if left out)
};

export default function ClosedBinder({ width, name, colorCode, cover, lifted, nameLayout }: Props) {
  const colors = useColors();
  const look = coverLook(cover);
  const symbol = manaColor(colorCode);
  const height = width * 1.2;

  // A set symbol: its picture's address comes from Scryfall's list of sets
  // (downloaded once and shared with the Card Finder). Nothing is asked
  // for unless this binder has a set symbol. Until the address is known,
  // nothing is drawn (rather than an empty badge).
  const setCode = setSymbolCode(colorCode);
  const setIcons = useQuery({ queryKey: ['set-icons'], queryFn: loadSetIcons, enabled: !!setCode });
  const setIcon = setCode ? setIcons.data?.get(setCode) : undefined;
  const onSpine = nameLayout === 'spine';
  // The spine is a little wider when the name is written along it
  const spineW = width * (onSpine ? 0.3 : 0.15);
  const badge = width * 0.3;                                    // the symbol's size
  const symbolTop = height - badge - height * 0.07;             // in the lower right corner...
  const symbolLeft = width - badge - width * 0.08;              // ...clear of the spine

  // Light text on dark covers; dark text on pale ones
  const labelText = look.light ? '#24211c' : '#e9e5dc';
  const labelLine = look.light ? 'rgba(0, 0, 0, 0.28)' : 'rgba(255, 255, 255, 0.16)';
  const labelFill = look.light ? 'rgba(255, 255, 255, 0.35)' : 'rgba(255, 255, 255, 0.05)';

  return (
    // The cover itself: a sheen from the top-left (lighter) to the
    // bottom-right (darker), with the binder's shadow under it
    <LinearGradient
      colors={[look.shades.light, look.shades.base, look.shades.dark]}
      locations={[0, 0.55, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.cover,
        { width, height, borderColor: look.shades.edge, boxShadow: lifted ? colors.binderShadowLift : colors.binderShadow },
      ]}
    >
      {/* The spine along the left edge: see-through blacks laid over the
          cover, so it's a darker band of whatever color the cover is */}
      <LinearGradient
        colors={['rgba(0,0,0,0.75)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.55)', 'rgba(255,255,255,0.08)']}
        locations={[0, 0.45, 0.8, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={[styles.spine, { width: spineW }]}
      />

      {/* The name ALONG THE SPINE: turned to read upwards, on up to two lines, in a box laid along the spine */}
      {name && onSpine ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: spineW, height }}>
          <View style={{ position: 'absolute', width: height * 0.86, height: spineW * 0.86, left: (spineW - height * 0.86) / 2, top: (height - spineW * 0.86) / 2, transform: [{ rotate: '-90deg' }], justifyContent: 'center' }}>
            <SymbolText
              style={[styles.labelText, { color: '#f4f0e6', fontSize: Math.max(8, width * 0.095) }]}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
            >
              {name}
            </SymbolText>
          </View>
        </View>
      ) : null}

      {/* The label window near the top, with the name across the front: it wraps onto up to three lines, and
          the text shrinks a little to fit a long name */}
      {name && !onSpine ? (
        <View style={[styles.label, { top: height * 0.09, left: width * 0.22, right: width * 0.07,
                                       borderColor: labelLine, backgroundColor: labelFill, paddingVertical: width * 0.05 }]}>
          <SymbolText
            style={[styles.labelText, { color: labelText, fontSize: Math.max(9, width * 0.1) }]}
            numberOfLines={3}
            adjustsFontSizeToFit
            minimumFontScale={0.55}
          >
            {name}
          </SymbolText>
        </View>
      ) : null}

      {/* The cover symbol, in the lower right corner */}
      {symbol && (
        <Image
          source={symbol.symbol}
          contentFit="contain"
          style={{ position: 'absolute', width: badge, height: badge, top: symbolTop, left: symbolLeft }}
        />
      )}

      {/* A set symbol: the black shape on a light round badge */}
      {setIcon && (
        <View style={[styles.setBadge, { width: badge, height: badge, borderRadius: badge / 2, top: symbolTop, left: symbolLeft }]}>
          <Image source={{ uri: setIcon }} contentFit="contain" style={{ width: badge * 0.66, height: badge * 0.66 }} />
        </View>
      )}
    </LinearGradient>
  );
}

// The shapes that don't depend on the size
const styles = StyleSheet.create({
  cover: { borderWidth: 1, borderTopLeftRadius: ROUND.tiny, borderBottomLeftRadius: ROUND.tiny, borderTopRightRadius: ROUND.medium, borderBottomRightRadius: ROUND.medium, overflow: 'hidden' },
  spine: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  label: { position: 'absolute', borderWidth: 1, borderRadius: ROUND.tiny, paddingHorizontal: 4, alignItems: 'center' },
  labelText: { fontWeight: '600', textAlign: 'center' },
  // The light round badge a set symbol sits on
  setBadge: { position: 'absolute', backgroundColor: '#f1ece0', alignItems: 'center', justifyContent: 'center' },
});
