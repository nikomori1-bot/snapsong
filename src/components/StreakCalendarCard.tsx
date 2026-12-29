import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { israelDate, israelHourOn } from '../lib/israelTime';
import { useTheme } from '../lib/theme';
import { LivingFlame, type FlameState } from './LivingFlame';
import { radius, space } from '../theme';

type DayCell = {
  iso: string;
  dayNum: number;
  posted: boolean;
  frozen: boolean;
  isToday: boolean;
  isFuture: boolean;
};

function hoursLeftToday(): number {
  const nextMidnight = israelHourOn(1, 0);
  const diffMs = Math.max(0, nextMidnight.getTime() - Date.now());
  return Math.max(1, Math.ceil(diffMs / 3600000));
}

/** Splits 1..daysInMonth into balanced rows with no half-full trailing row. */
function splitIntoBalancedRows(days: DayCell[]): DayCell[][] {
  const n = days.length;
  // Choose row counts that pack evenly across 3 or 4 rows.
  let rowCounts: number[];
  if (n === 28) {
    rowCounts = [7, 7, 7, 7];
  } else if (n === 29) {
    rowCounts = [8, 7, 7, 7];
  } else if (n === 30) {
    rowCounts = [10, 10, 10];
  } else {
    // 31 days
    rowCounts = [8, 8, 8, 7];
  }

  const rows: DayCell[][] = [];
  let cursor = 0;
  for (const count of rowCounts) {
    rows.push(days.slice(cursor, cursor + count));
    cursor += count;
  }
  return rows;
}

function buildCurrentMonth(
  postedDates: Set<string>,
  freezeDates: Set<string>,
): {
  monthLabel: string;
  daysInMonth: number;
  postedToday: boolean;
  rows: DayCell[][];
} {
  const todayIso = israelDate();
  const [y, m] = todayIso.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const firstUtc = new Date(Date.UTC(y, m - 1, 1));
  const monthLabel = firstUtc.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const days: DayCell[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    days.push({
      iso,
      dayNum: d,
      posted: postedDates.has(iso),
      frozen: freezeDates.has(iso),
      isToday: iso === todayIso,
      isFuture: iso > todayIso,
    });
  }
  return {
    monthLabel,
    daysInMonth,
    postedToday: postedDates.has(todayIso),
    rows: splitIntoBalancedRows(days),
  };
}

export function StreakCalendarCard({
  postedDates,
  freezeDates,
  streak,
  daysInApp,
  totalPosts,
  onSelectDate,
}: {
  postedDates: Set<string>;
  freezeDates?: Set<string>;
  streak: number;
  daysInApp: number;
  totalPosts: number;
  onSelectDate?: (isoDate: string) => void;
}) {
  const { colors, isDark } = useTheme();
  const [gridWidth, setGridWidth] = useState(0);
  const { monthLabel, postedToday, rows } = buildCurrentMonth(postedDates, freezeDates ?? new Set());

  const flameState: FlameState = streak === 0 ? 'out' : postedToday ? 'lit' : 'dwindling';
  const hrsLeft = hoursLeftToday();

  const maxCols = Math.max(...rows.map((r) => r.length));
  const gap = 6;
  // Auto-size circles so the widest row fills the card edge-to-edge cleanly.
  const dotSize =
    gridWidth > 0 ? Math.max(24, Math.min(40, Math.floor((gridWidth - gap * (maxCols - 1)) / maxCols))) : 32;
  const fontSize = dotSize <= 28 ? 10 : 12;

  const emptyDotBg = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(15,15,16,0.07)';
  const emptyDotText = isDark ? 'rgba(255,255,255,0.45)' : 'rgba(15,15,16,0.45)';
  const futureDotBg = isDark ? 'rgba(255,255,255,0.05)' : 'rgba(15,15,16,0.035)';
  const futureDotText = isDark ? 'rgba(255,255,255,0.24)' : 'rgba(15,15,16,0.24)';
  const todayBg = isDark ? '#FFFFFF' : '#0F0F10';
  const todayText = isDark ? '#0F0F10' : '#FFFFFF';
  const dividerColor = isDark ? 'rgba(255,255,255,0.12)' : colors.border;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surfaceInk,
          borderColor:
            flameState === 'dwindling'
              ? 'rgba(201,109,75,0.45)'
              : flameState === 'lit'
                ? 'rgba(255,106,26,0.30)'
                : colors.border,
          borderWidth: flameState === 'out' ? (isDark ? 0 : StyleSheet.hairlineWidth) : 1,
        },
      ]}
    >
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
          <LivingFlame state={flameState} size={34} />
          <View>
            <Text style={[styles.title, { color: colors.surfaceInkText }]}>
              {streak > 0 ? `${streak}-day streak` : 'Daily streak'}
            </Text>
            <Text
              style={{
                fontSize: 12,
                fontWeight: '600',
                marginTop: 2,
                color:
                  flameState === 'lit'
                    ? '#FF9F43'
                    : flameState === 'dwindling'
                      ? '#E08A68'
                      : colors.surfaceInkDim,
              }}
            >
              {flameState === 'lit'
                ? 'On fire today'
                : flameState === 'dwindling'
                  ? `Fading · ${hrsLeft}h left to keep it`
                  : 'Post today to light the flame'}
            </Text>
          </View>
        </View>
        <View style={[styles.monthPill, { backgroundColor: isDark ? 'rgba(255,255,255,0.10)' : colors.surfaceHigh }]}>
          <Text style={[styles.monthText, { color: colors.surfaceInkText }]}>{monthLabel}</Text>
        </View>
      </View>

      <View
        style={styles.gridWrap}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0 && w !== gridWidth) setGridWidth(w);
        }}
      >
        {rows.map((row, rIdx) => (
          <View key={rIdx} style={[styles.row, { justifyContent: 'space-between' }]}>
            {row.map((cell) => {
              const isFilled = cell.posted || cell.frozen;
              const isTodayUnposted = cell.isToday && !isFilled;
              const bg = isFilled
                ? colors.accent
                : isTodayUnposted
                  ? todayBg
                  : cell.isFuture
                    ? futureDotBg
                    : emptyDotBg;
              const fg = isFilled
                ? colors.accentText
                : isTodayUnposted
                  ? todayText
                  : cell.isFuture
                    ? futureDotText
                    : emptyDotText;
              const dotView = (
                <View
                  style={[
                    styles.dot,
                    {
                      width: dotSize,
                      height: dotSize,
                      borderRadius: dotSize / 2,
                      backgroundColor: bg,
                    },
                  ]}
                >
                  <Text style={[styles.dayNum, { fontSize, color: fg }]}>{cell.dayNum}</Text>
                </View>
              );

              if (cell.posted && onSelectDate) {
                return (
                  <Pressable
                    key={cell.iso}
                    onPress={() => onSelectDate(cell.iso)}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={`Jump to ${cell.iso}`}
                    style={({ pressed }) => [pressed && { opacity: 0.72, transform: [{ scale: 0.92 }] }]}
                  >
                    {dotView}
                  </Pressable>
                );
              }
              return <View key={cell.iso}>{dotView}</View>;
            })}
          </View>
        ))}
      </View>

      <View style={[styles.statsRow, { borderTopColor: dividerColor }]}>
        <View style={styles.stat}>
          <Text style={[styles.statVal, { color: streak > 0 ? colors.accent : colors.surfaceInkText }]}>
            {streak}
          </Text>
          <Text style={[styles.statLbl, { color: colors.surfaceInkDim }]}>Streak</Text>
        </View>
        <View style={[styles.divider, { backgroundColor: dividerColor }]} />
        <View style={styles.stat}>
          <Text style={[styles.statVal, { color: colors.surfaceInkText }]}>{daysInApp}</Text>
          <Text style={[styles.statLbl, { color: colors.surfaceInkDim }]}>
            {daysInApp === 1 ? 'Day' : 'Days'}
          </Text>
        </View>
        <View style={[styles.divider, { backgroundColor: dividerColor }]} />
        <View style={styles.stat}>
          <Text style={[styles.statVal, { color: colors.surfaceInkText }]}>{totalPosts}</Text>
          <Text style={[styles.statLbl, { color: colors.surfaceInkDim }]}>
            {totalPosts === 1 ? 'Post' : 'Posts'}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 28,
    padding: space(5),
    gap: space(4),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space(3),
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.6,
    lineHeight: 25,
  },
  monthPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  monthText: {
    fontSize: 12,
    fontWeight: '600',
    opacity: 0.85,
  },
  gridWrap: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: {
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: space(3),
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statVal: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  statLbl: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    height: 24,
  },
});
