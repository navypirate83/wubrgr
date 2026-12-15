/* =====================================================================
   THE DECK STATS PANELS
   The numbers part of the Deck stats screen (the tokens are in
   DeckTokensPanel.tsx). Each is a white box with a heading:
     - the four big numbers (average mana value, lands, price, priciest card)
     - "What stands out": a few plain sentences, each a sum of the deck
     - the mana curve: a column for each mana value, taller = more cards
     - card types: a bar for each type
     - colors: how many cards are each color, and how many colored mana
       symbols the costs ask for (useful for choosing how many lands of each color)
     - rarity: one bar split by rarity
   All of it is worked out in lib/deckStats.ts; this file only draws it.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useTheme';
import SymbolText from '@/components/SymbolText';
import { formatPrice } from '@/lib/prices';
import { COLOR_NAMES, CURVE_COLUMNS, STAT_COLORS, standsOut, type DeckStats, type StatColor } from '@/lib/deckStats';

// How tall the tallest column of the curve is (points)
const CURVE_HEIGHT = 110;

// A white box with a heading (and a quieter line under it, if given)
export function Panel({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const colors = useColors();
  return (
    <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.heading, { color: colors.text }]} accessibilityRole="header">{title}</Text>
      {hint ? <Text style={[styles.hint, { color: colors.muted }]}>{hint}</Text> : null}
      {children}
    </View>
  );
}

// One of the four big numbers
function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  const colors = useColors();
  return (
    <View style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.tileLabel, { color: colors.muted }]}>{label}</Text>
      <Text style={[styles.tileValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.tileNote, { color: colors.muted }]} numberOfLines={1}>{note}</Text>
    </View>
  );
}

// A bar that is "count" out of "most" long (at least a sliver when there is any)
function Bar({ count, most, color }: { count: number; most: number; color: string }) {
  const colors = useColors();
  return (
    <View style={[styles.track, { backgroundColor: colors.switchTrack }]}>
      <View style={{ height: 14, borderRadius: ROUND.small, backgroundColor: color, width: `${most > 0 ? Math.max(count > 0 ? 3 : 0, (count / most) * 100) : 0}%` }} />
    </View>
  );
}

// comboCount: how many two-card combos the deck has (adds a counted sentence to "What stands out" when above 0).
// afterStands: a box to draw right after "What stands out" (the Combos panel, on a phone).
export default function DeckStatsPanels({ stats, total, currency, comboCount = 0, afterStands }: { stats: DeckStats; total: number | null; currency: 'USD' | 'EUR'; comboCount?: number; afterStands?: ReactNode }) {
  const colors = useColors();
  // The color each Magic color's bar is drawn in (white is a pale gold so it shows on a white box)
  const barColor: Record<StatColor | 'C', string> = { W: '#d9c97a', U: colors.manaU, B: colors.manaB, R: colors.manaR, G: colors.manaG, C: colors.muted };
  const sentences = standsOut(stats);
  // Combos found by the combo check (a count, like the other sentences)
  if (comboCount > 0) sentences.push(`${comboCount} two-card combo${comboCount === 1 ? '' : 's'} found, so Bracket 4 or higher.`);
  const mostCurve = Math.max(1, ...stats.curve);
  const mostType = Math.max(1, ...stats.types.map((t) => t.count));
  const mostColor = Math.max(1, stats.colorless, ...STAT_COLORS.map((c) => stats.colorCards[c]));
  const symbolColors = STAT_COLORS.filter((c) => stats.symbols[c] > 0);
  const rarities = [
    { name: 'Mythic', count: stats.rarity.mythic, color: colors.accent },
    { name: 'Rare', count: stats.rarity.rare, color: colors.gameChanger },
    { name: 'Uncommon', count: stats.rarity.uncommon, color: colors.muted },
    { name: 'Common', count: stats.rarity.common, color: colors.border },
    { name: 'Other', count: stats.rarity.other, color: colors.surfaceHover },
  ].filter((r) => r.count > 0);

  return (
    <View style={styles.stack}>
      {/* The four big numbers */}
      <View style={styles.tiles}>
        <Tile label="Average mana value" value={stats.averageValue === null ? '—' : stats.averageValue.toFixed(1)} note="lands not counted" />
        <Tile label="Lands" value={String(stats.lands)} note={`${stats.spells} other cards`} />
        <Tile label="Deck price" value={total === null ? '—' : formatPrice(total, currency)} note="at your price store" />
        <Tile label="Most expensive card" value={stats.priciest ? formatPrice(stats.priciest.price, currency) : '—'} note={stats.priciest?.name ?? 'no prices yet'} />
      </View>

      {/* Plain sentences, each a sum of this deck */}
      {sentences.length > 0 && (
        <Panel title="What stands out">
          <View style={styles.sentences}>
            {sentences.map((line) => <Text key={line} style={[styles.sentence, { color: colors.text }]}>{line}</Text>)}
          </View>
        </Panel>
      )}

      {/* The Combos panel when the screen puts it here (a phone) */}
      {afterStands}

      {/* The mana curve: a column for each mana value, the count above it */}
      <Panel title="Mana curve" hint="How many cards cost each amount to cast. Lands are left out.">
        <View style={[styles.curve, { borderBottomColor: colors.border }]}>
          {stats.curve.map((count, index) => (
            <View key={index} style={styles.column} accessible accessibilityLabel={`Mana value ${index === CURVE_COLUMNS - 1 ? '7 or more' : index}: ${count} cards`}>
              <Text style={[styles.columnCount, { color: colors.text }]}>{count}</Text>
              <View style={{ width: '100%', height: Math.round((count / mostCurve) * CURVE_HEIGHT), backgroundColor: colors.accent, borderTopLeftRadius: ROUND.tiny, borderTopRightRadius: ROUND.tiny }} />
            </View>
          ))}
        </View>
        <View style={styles.curveLabels}>
          {stats.curve.map((_, index) => (
            <Text key={index} style={[styles.curveLabel, { color: colors.muted }]}>{index === CURVE_COLUMNS - 1 ? '7+' : index}</Text>
          ))}
        </View>
      </Panel>

      {/* Card types: a bar for each */}
      <Panel title="Card types" hint="Each card counts once, under its main type (the same rule the Type sort uses).">
        <View style={styles.rows}>
          {stats.types.map((type) => (
            <View key={type.name} style={styles.row}>
              <Text style={[styles.rowName, { color: colors.text }]}>{type.name}</Text>
              <Bar count={type.count} most={mostType} color={colors.accent} />
              <Text style={[styles.rowCount, { color: colors.text }]}>{type.count}</Text>
            </View>
          ))}
        </View>
      </Panel>

      {/* Colors: cards of each color, then the colored symbols the costs ask for */}
      <Panel title="Colors" hint="Cards that are two colors count in both. Lands are left out.">
        <View style={styles.rows}>
          {STAT_COLORS.filter((c) => stats.colorCards[c] > 0).map((c) => (
            <View key={c} style={styles.row}>
              <View style={styles.symbol}><SymbolText>{`{${c}}`}</SymbolText></View>
              <Text style={[styles.rowName, styles.colorName, { color: colors.text }]}>{COLOR_NAMES[c][0].toUpperCase() + COLOR_NAMES[c].slice(1)}</Text>
              <Bar count={stats.colorCards[c]} most={mostColor} color={barColor[c]} />
              <Text style={[styles.rowCount, { color: colors.text }]}>{stats.colorCards[c]}</Text>
            </View>
          ))}
          {stats.colorless > 0 && (
            <View style={styles.row}>
              <View style={styles.symbol}><SymbolText>{'{C}'}</SymbolText></View>
              <Text style={[styles.rowName, styles.colorName, { color: colors.text }]}>Colorless</Text>
              <Bar count={stats.colorless} most={mostColor} color={barColor.C} />
              <Text style={[styles.rowCount, { color: colors.text }]}>{stats.colorless}</Text>
            </View>
          )}
        </View>
        {symbolColors.length > 0 && (
          <View style={[styles.symbolsBlock, { borderTopColor: colors.border }]}>
            <Text style={[styles.subheading, { color: colors.text }]}>Colored mana the costs ask for</Text>
            <Text style={[styles.hint, { color: colors.muted }]}>Every colored symbol in every cost, added up. Handy for choosing how many lands of each color.</Text>
            <View style={styles.stacked}>
              {symbolColors.map((c) => (
                <View key={c} style={{ flex: stats.symbols[c], backgroundColor: barColor[c], justifyContent: 'center', paddingHorizontal: 8 }}>
                  <Text style={{ color: c === 'W' ? '#1e1c19' : '#ffffff', fontSize: FONT.caption, fontWeight: '700' }} numberOfLines={1}>{stats.symbols[c]} {COLOR_NAMES[c]}</Text>
                </View>
              ))}
            </View>
          </View>
        )}
      </Panel>

      {/* Rarity: one bar split into parts, with the numbers under it */}
      {rarities.length > 0 && (
        <Panel title="Rarity">
          <View style={styles.stacked}>
            {rarities.map((r) => <View key={r.name} style={{ flex: r.count, backgroundColor: r.color }} />)}
          </View>
          <View style={styles.legend}>
            {rarities.map((r) => (
              <Text key={r.name} style={{ color: colors.text, fontSize: FONT.small }}>{r.name} <Text style={{ fontWeight: '700' }}>{r.count}</Text></Text>
            ))}
          </View>
        </Panel>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  panel: { borderWidth: 1, borderRadius: ROUND.medium, padding: 14, gap: 4 },
  heading: { fontSize: FONT.body, fontWeight: '700' },
  hint: { fontSize: FONT.caption, marginBottom: 8 },
  subheading: { fontSize: FONT.small, fontWeight: '600' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: '45%', borderWidth: 1, borderRadius: ROUND.medium, paddingVertical: 12, paddingHorizontal: 14 },
  tileLabel: { fontSize: FONT.caption },
  tileValue: { fontSize: FONT.title, fontWeight: '700' },
  tileNote: { fontSize: FONT.caption },
  sentences: { gap: 10, marginTop: 6 },
  sentence: { fontSize: FONT.small, lineHeight: 19 },
  curve: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: CURVE_HEIGHT + 22, borderBottomWidth: 1 },
  column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 3 },
  columnCount: { fontSize: FONT.caption, fontWeight: '600' },
  curveLabels: { flexDirection: 'row', gap: 6, marginTop: 5 },
  curveLabel: { flex: 1, textAlign: 'center', fontSize: FONT.caption },
  rows: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowName: { width: 96, fontSize: FONT.small },
  colorName: { width: 74 },
  rowCount: { width: 28, textAlign: 'right', fontSize: FONT.small, fontWeight: '600' },
  symbol: { width: 22, alignItems: 'center' },
  track: { flex: 1, height: 14, borderRadius: ROUND.small },
  symbolsBlock: { borderTopWidth: 1, marginTop: 12, paddingTop: 12, gap: 4 },
  stacked: { flexDirection: 'row', height: 22, borderRadius: ROUND.medium, overflow: 'hidden' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4, marginTop: 8 },
});
