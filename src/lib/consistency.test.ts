import { describe, expect, it } from 'vitest';
import { calendarWeeks, rollingWeek, weeklyAverage } from './consistency';

// Local times, so the tests pass in any time zone.
const on = (month: number, day: number, hour = 18) => new Date(2026, month - 1, day, hour).getTime();

describe('rollingWeek', () => {
  const workouts = [on(11, 2), on(11, 4), on(11, 4, 7), on(11, 9)];

  it('counts the workouts in the 7 days up to each day', () => {
    const series = rollingWeek(workouts, on(11, 1), on(11, 12));
    const byDate = Object.fromEntries(series.map((d) => [new Date(d.day).getDate(), d.count]));
    expect(series).toHaveLength(12);
    expect(byDate[1]).toBe(0);
    expect(byDate[2]).toBe(1);
    expect(byDate[4]).toBe(3); // two on the 4th
    expect(byDate[8]).toBe(3); // the 2nd is still within 7 days
    expect(byDate[9]).toBe(3); // the 2nd drops out, the 9th comes in
    expect(byDate[11]).toBe(1); // only the 9th
  });

  it('includes workouts from before the first day shown', () => {
    expect(rollingWeek(workouts, on(11, 5), on(11, 5))[0].count).toBe(3);
  });
});

describe('weeklyAverage', () => {
  it('divides by the number of weeks', () => {
    const dates = [on(11, 1), on(11, 3), on(11, 8), on(11, 10), on(11, 12), on(11, 14)];
    expect(weeklyAverage(dates, on(11, 1), on(11, 14))).toBe(3);
  });

  it('counts at least one week', () => {
    expect(weeklyAverage([on(11, 3)], on(11, 3), on(11, 4))).toBe(1);
  });
});

describe('calendarWeeks', () => {
  // Wednesday, November 25, 2026
  const weeks = calendarWeeks([on(11, 23), on(11, 25), on(11, 25, 7), on(11, 17)], on(11, 25, 12), 2);

  it('runs Monday to Sunday, ending with this week', () => {
    expect(weeks).toHaveLength(2);
    expect(new Date(weeks[0][0].day).getDate()).toBe(16);
    expect(new Date(weeks[0][0].day).getDay()).toBe(1);
    expect(new Date(weeks[1][6].day).getDate()).toBe(29);
  });

  it('marks workouts, today and the days still to come', () => {
    const thisWeek = weeks[1];
    expect(thisWeek[0].count).toBe(1); // Monday the 23rd
    expect(thisWeek[2]).toMatchObject({ count: 2, today: true, future: false });
    expect(thisWeek[3].future).toBe(true);
    expect(weeks[0][1].count).toBe(1); // Tuesday the 17th
  });
});
