/* =====================================================================
   A CLOSED SPIRAL NOTEBOOK (the picture of a list on the Lists page)
   The list's version of a closed binder (see binders/ClosedBinder.tsx):
   the same cover colors, the same name label and the same cover symbol in
   the lower right corner, but bound with a wire coil along the top, with
   the edges of the paper showing below and to the right. The name is
   written across the front, or up the left side on a darker strip.
   It is drawn with "SVG": shapes described by numbers on a 136 by 178
   grid, which stay sharp at any size. The name is ordinary text laid over
   the drawing, so a long name can wrap and mana symbols show.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import SymbolText from '@/components/SymbolText';
import { coverLook } from '@/lib/covers';
import { manaColor, setSymbolCode, type NameLayout } from '@/lib/binderStorage';
import { loadSetIcons } from '@/lib/scryfall';
import { useColors } from '@/hooks/useTheme';

// The grid the drawing is made on
const GRID_W = 136;
const GRID_H = 178;
// Where each turn of the wire goes through the cover, from left to right
const TURNS = Array.from({ length: 9 }, (_, i) => 15 + i * 12.6);
// One turn of wire: out of its hole, up over the top edge and round to the back
const turn = (x: number) => `M ${x} 20 C ${x - 6.5} 17, ${x - 5} 1.5, ${x + 1} 2.5 C ${x + 5.5} 3.5, ${x + 6} 8, ${x + 4} 11.5`;

type Props = {
  width: number;     // how wide the notebook is, in points (its height follows)
  name: string;
  cover?: string;    // the cover color ("gold", or "#3a7bd5"); black if left out
  colorCode?: string | null;   // the cover symbol's code ("U", or "set:mh3"), or null for none
  nameLayout?: NameLayout;     // where the name is written (across the front if left out)
};

export default function ClosedNotebook({ width, name, cover, colorCode, nameLayout }: Props) {
  const colors = useColors();
  const look = coverLook(cover);
  // Points for each step of the drawing's grid
  const unit = width / GRID_W;
  const height = GRID_H * unit;
  // A name of its own for this drawing's color blends, so notebooks don't borrow each other's
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');

  const onSide = nameLayout === 'spine';
  // The cover symbol: a mana symbol, or a set's symbol (whose picture's address comes from Scryfall's
  // list of sets, asked for only when a notebook has one)
  const symbol = manaColor(colorCode);
  const setCode = setSymbolCode(colorCode);
  const setIcons = useQuery({ queryKey: ['set-icons'], queryFn: loadSetIcons, enabled: !!setCode });
  const setIcon = setCode ? setIcons.data?.get(setCode) : undefined;
  const badge = 40 * unit;   // the symbol's size, and where it sits (lower right)
  const badgeAt = { position: 'absolute' as const, left: 78 * unit, top: 116 * unit, width: badge, height: badge };

  // Light text on dark covers; dark text on pale ones (as on a binder)
  const labelText = look.light ? '#24211c' : '#e9e5dc';
  const labelLine = look.light ? 'rgba(0, 0, 0, 0.28)' : 'rgba(255, 255, 255, 0.18)';
  const labelFill = look.light ? 'rgba(255, 255, 255, 0.35)' : 'rgba(255, 255, 255, 0.07)';

  return (
    <View style={{ width, height }}>
      {/* The shadow the notebook casts: an empty box behind the drawing, where its back cover is */}
      <View style={{ position: 'absolute', left: 6 * unit, top: 14 * unit, width: 128 * unit, height: 160 * unit, borderRadius: ROUND.medium * unit, boxShadow: colors.binderShadow }} />

      <Svg width={width} height={height} viewBox={`0 0 ${GRID_W} ${GRID_H}`}>
        <Defs>
          {/* The cover's color: lighter at the top left, darker at the bottom right */}
          <LinearGradient id={`cover${id}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={look.shades.light} />
            <Stop offset="0.55" stopColor={look.shades.base} />
            <Stop offset="1" stopColor={look.shades.dark} />
          </LinearGradient>
          {/* A soft gleam running across it */}
          <LinearGradient id={`shine${id}`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0.18" stopColor="#ffffff" stopOpacity="0" />
            <Stop offset="0.36" stopColor="#ffffff" stopOpacity="0.13" />
            <Stop offset="0.54" stopColor="#ffffff" stopOpacity="0" />
          </LinearGradient>
          {/* The metal of the wire, light on top and darker underneath */}
          <LinearGradient id={`wire${id}`} gradientUnits="userSpaceOnUse" x1="0" y1="2" x2="0" y2="20">
            <Stop offset="0" stopColor="#f4f6f9" />
            <Stop offset="0.45" stopColor="#b4b9c2" />
            <Stop offset="0.75" stopColor="#6d727c" />
            <Stop offset="1" stopColor="#c3c8d0" />
          </LinearGradient>
        </Defs>

        {/* The back cover */}
        <Rect x="6" y="14" width="128" height="160" rx="9" fill={look.shades.dark} />
        {/* The paper: its edges show to the right of and below the front cover */}
        <Rect x="5" y="13" width="127" height="158" rx="7" fill="#ece8dc" />
        <Path d="M10 166.5 H129 M10 168.7 H129 M129.5 22 V165 M131 24 V163" stroke="#b9b3a2" strokeWidth="0.6" fill="none" />
        {/* The front cover, the gleam on it and a fine light edge */}
        <Rect x="2" y="11" width="126" height="154" rx="9" fill={`url(#cover${id})`} stroke={look.shades.edge} strokeWidth="1" />
        <Rect x="2" y="11" width="126" height="154" rx="9" fill={`url(#shine${id})`} />
        <Rect x="3" y="12" width="124" height="152" rx="8" fill="none" stroke="#ffffff" strokeOpacity="0.09" strokeWidth="1" />
        {/* The crease just under the wire */}
        <Path d="M4 27 H126" stroke="#000000" strokeOpacity="0.28" strokeWidth="1.2" />
        <Path d="M4 28.4 H126" stroke="#ffffff" strokeOpacity="0.1" strokeWidth="0.8" />
        {/* With the name up the left side: a darker strip for it to be read against */}
        {onSide && <Path d="M2.5 28 H38 V164.5 H11 A8.5 8.5 0 0 1 2.5 156 Z" fill="#000000" fillOpacity="0.45" />}
        {onSide && <Path d="M38.5 28 V164.5" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="0.8" />}

        {/* The punched holes */}
        {TURNS.map((x) => <Rect key={`hole${x}`} x={x - 3.4} y="16.6" width="6.8" height="6.4" rx="2.4" fill="#050506" />)}
        {/* The wire: its shadow on the cover, the wire itself, then the glint on it */}
        {TURNS.map((x) => <Path key={`shade${x}`} d={turn(x)} transform="translate(2.2 2.6)" fill="none" stroke="#000000" strokeOpacity="0.38" strokeWidth="2.8" strokeLinecap="round" />)}
        {TURNS.map((x) => <Path key={`wire${x}`} d={turn(x)} fill="none" stroke={`url(#wire${id})`} strokeWidth="2.9" strokeLinecap="round" />)}
        {TURNS.map((x) => <Path key={`glint${x}`} d={turn(x)} fill="none" stroke="#ffffff" strokeOpacity="0.75" strokeWidth="0.7" strokeDasharray="9 40" strokeDashoffset="-9" strokeLinecap="round" />)}
      </Svg>

      {/* The name in its label window, near the top as on a binder: up to three lines, and the text
          shrinks a little to fit a long name */}
      {!onSide && (
        <View style={[styles.label, { top: 36 * unit, left: 17 * unit, width: 96 * unit, paddingVertical: width * 0.05, borderColor: labelLine, backgroundColor: labelFill }]}>
          <SymbolText
            style={[styles.labelText, { color: labelText, fontSize: Math.max(9, width * 0.1) }]}
            numberOfLines={3}
            adjustsFontSizeToFit
            minimumFontScale={0.55}
          >
            {name}
          </SymbolText>
        </View>
      )}

      {/* Or the name up the left side: a box as long as the strip, turned to read upwards, on up to two lines */}
      {onSide && (
        <View style={{ position: 'absolute', width: 128 * unit, height: 32 * unit, left: (20 - 64) * unit, top: (96 - 16) * unit, transform: [{ rotate: '-90deg' }], justifyContent: 'center' }}>
          <SymbolText
            style={[styles.labelText, { color: '#f4f0e6', fontSize: Math.max(8, width * 0.095) }]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.5}
          >
            {name}
          </SymbolText>
        </View>
      )}

      {/* The cover symbol: a mana symbol, or a set's black shape on a light round badge */}
      {symbol && <Image source={symbol.symbol} contentFit="contain" style={badgeAt} />}
      {setIcon && (
        <View style={[badgeAt, styles.setBadge, { borderRadius: badge / 2 }]}>
          <Image source={{ uri: setIcon }} contentFit="contain" style={{ width: badge * 0.66, height: badge * 0.66 }} />
        </View>
      )}
    </View>
  );
}

// The shapes that don't depend on the size
const styles = StyleSheet.create({
  label: { position: 'absolute', borderWidth: 1, borderRadius: ROUND.tiny, paddingHorizontal: 4, alignItems: 'center' },
  labelText: { fontWeight: '600', textAlign: 'center' },
  // The light round badge a set symbol sits on
  setBadge: { backgroundColor: '#f1ece0', alignItems: 'center', justifyContent: 'center' },
});
