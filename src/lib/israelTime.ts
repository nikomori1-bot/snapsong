// Israel time without relying on the phone's time zone or Intl time-zone support.
// Israel: UTC+2, or UTC+3 from the Friday before the last Sunday of March (02:00)
// until the last Sunday of October (02:00). The server stays the source of truth for
// which day a post belongs to; this is only used for display and reminder scheduling.

function lastSundayUTC(year: number, monthIndex: number): number {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0));
  return lastDay.getUTCDate() - lastDay.getUTCDay();
}

export function israelOffsetHours(at: Date): 2 | 3 {
  const year = at.getUTCFullYear();
  // DST starts 02:00 local (00:00 UTC) on the Friday before the last Sunday of March.
  const start = Date.UTC(year, 2, lastSundayUTC(year, 2) - 2, 0);
  // DST ends 02:00 local DST time (23:00 UTC the previous day) on the last Sunday of October.
  const end = Date.UTC(year, 9, lastSundayUTC(year, 9), 0) - 60 * 60 * 1000;
  const t = at.getTime();
  return t >= start && t < end ? 3 : 2;
}

/** YYYY-MM-DD of the given moment in Israel. */
export function israelDate(at: Date = new Date()): string {
  const shifted = new Date(at.getTime() + israelOffsetHours(at) * 3600 * 1000);
  return shifted.toISOString().slice(0, 10);
}

/** The UTC moment of hour:00 Israel time on the Israeli calendar day `daysAhead` from today. */
export function israelHourOn(daysAhead: number, hour: number, now: Date = new Date()): Date {
  const [y, m, d] = israelDate(now).split('-').map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d + daysAhead, hour));
  return new Date(guess.getTime() - israelOffsetHours(guess) * 3600 * 1000);
}

export function formatDay(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d} ${months[m - 1]} ${y}`;
}

/** Sunday start (YYYY-MM-DD) of the Israel week containing the given date. */
export function israelWeekStart(isoDate: string = israelDate()): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - dt.getUTCDay());
  return dt.toISOString().slice(0, 10);
}
