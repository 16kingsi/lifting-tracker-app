// How often workouts happen: a rolling count of the last 7 days, a weekly average,
// and a calendar of recent weeks. Days are calendar days in the phone's time zone.
import { toDateInput } from './dateInput';

export function startOfDay(timestamp: number): number {
  return new Date(timestamp).setHours(0, 0, 0, 0);
}

// Moves by whole calendar days, so a daylight saving change doesn't shift the hour.
export function addDays(day: number, days: number): number {
  const d = new Date(day);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

function countByDay(dates: number[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const date of dates) counts.set(toDateInput(date), (counts.get(toDateInput(date)) ?? 0) + 1);
  return counts;
}

export interface DayCount {
  day: number; // start of the day
  count: number; // workouts in the 7 days up to and including this day
}

// One entry per day from `from` to `to`, inclusive.
export function rollingWeek(dates: number[], from: number, to: number): DayCount[] {
  const counts = countByDay(dates);
  const on = (day: number) => counts.get(toDateInput(day)) ?? 0;
  const result: DayCount[] = [];

  const first = startOfDay(from);
  let count = 0;
  for (let back = 6; back >= 0; back--) count += on(addDays(first, -back));

  for (let day = first; day <= to; day = addDays(day, 1)) {
    if (day !== first) count += on(day) - on(addDays(day, -7));
    result.push({ day, count });
  }
  return result;
}

// Workouts per week from `from` to `to`, counting at least one week so a single
// workout in the first few days isn't stretched into a big number.
export function weeklyAverage(dates: number[], from: number, to: number): number {
  const first = startOfDay(from);
  const inRange = dates.filter((d) => d >= first && d <= to).length;
  const days = Math.round((startOfDay(to) - first) / 86400000) + 1;
  return inRange / (Math.max(days, 7) / 7);
}

export interface CalendarDay {
  day: number;
  count: number;
  today: boolean;
  future: boolean;
}

// The last `weeks` weeks, Monday to Sunday, oldest first, ending with this week.
export function calendarWeeks(dates: number[], now: number, weeks = 12): CalendarDay[][] {
  const counts = countByDay(dates);
  const today = startOfDay(now);
  const mondayOffset = (new Date(today).getDay() + 6) % 7; // Monday is 0
  const firstMonday = addDays(today, -mondayOffset - 7 * (weeks - 1));

  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const day = addDays(firstMonday, w * 7 + d);
      return { day, count: counts.get(toDateInput(day)) ?? 0, today: day === today, future: day > today };
    }),
  );
}
