import { StyleSheet, Text, View } from 'react-native';
import { israelDate } from '../lib/israelTime';
import { useTheme } from '../lib/theme';
import { radius, space } from '../theme';

type DayCell = {
  iso: string;
  dayNum: number;
  posted: boolean;
  isToday: boolean;
};

function buildLast21Days(postedDates: Set<string>): { monthLabel: string; days: DayCell[] } {
  const todayIso = israelDate();
  const [y, m, d] = todayIso.split('-').map(Number);
  const todayUtc = new Date(Date.UTC(y, m - 1, d));
  const monthLabel = todayUtc.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const days: DayCell[] = [];
  for (let i = 20; i >= 0; i--) {
    const dt = new Date(todayUtc);
    dt.setUTCDate(todayUtc.getUTCDate() - i);
    const iso = dt.toISOString().slice(0, 10);
    days.push({
      iso,
      dayNum: dt.getUTCDate(),
      posted: postedDates.has(iso),
      isToday: iso === todayIso,
    });
  }
  return { monthLabel, days };
}

export function StreakCalendarCard({
  postedDates,
  streak,
  daysInApp,
  totalPosts,
}: {
  postedDates: Set<string>;
  streak: number;
  daysInApp: number;
  totalPosts: number;
}) {
  const { colors } = useTheme();
  const { monthLabel, days } = buildLast21Days(postedDates);

  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceInk }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.surfaceInkText }]}>Daily{'\n'}streak</Text>
        <View style={styles.monthPill}>
          <Text style={[styles.monthText, { color: colors.surfaceInkText }]}>{monthLabel}</Text>
        </View>
      </View>

      <View style={styles.grid}>
        {days.map((cell) => {
          const isFilled = cell.posted;
          const isTodayUnposted = cell.isToday && !cell.posted;
          return (
            <View key={cell.iso} style={styles.cellWrap}>
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: isFilled
                      ? colors.accent
                      : isTodayUnposted
                        ? '#FFFFFF'
                        : 'rgba(255,255,255,0.10)',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dayNum,
                    {
                      color: isFilled
                        ? colors.accentText
                        : isTodayUnposted
                          ? '#0F0F10'
                          : 'rgba(255,255,255,0.42)',
                    },
                  ]}
                >
                  {cell.dayNum}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      <View style={styles.statsRow}>
        <View style={styles.stat}>
          <Text style={[styles.statVal, { color: streak > 0 ? colors.accent : colors.surfaceInkText }]}>
            {streak}
          </Text>
          <Text style={[styles.statLbl, { color: colors.surfaceInkDim }]}>Streak</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.stat}>
          <Text style={[styles.statVal, { color: colors.surfaceInkText }]}>{daysInApp}</Text>
          <Text style={[styles.statLbl, { color: colors.surfaceInkDim }]}>
            {daysInApp === 1 ? 'Day' : 'Days'}
          </Text>
        </View>
        <View style={styles.divider} />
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
    backgroundColor: 'rgba(255,255,255,0.10)',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  monthText: {
    fontSize: 12,
    fontWeight: '600',
    opacity: 0.85,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 10,
  },
  cellWrap: {
    width: `${100 / 7}%`,
    alignItems: 'center',
  },
  dot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: {
    fontSize: 12,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.12)',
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
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
});
