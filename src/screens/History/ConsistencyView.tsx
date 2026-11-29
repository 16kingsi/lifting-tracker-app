import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Loading } from '../../components/Loading';
import { loadWorkoutDates } from '../../db/queries';
import { useData } from '../../db/useData';
import {
  addDays,
  calendarWeeks,
  rollingWeek,
  startOfDay,
  weeklyAverage,
  type DayCount,
} from '../../lib/consistency';
import { formatDate, formatShortDate, plural } from '../../lib/format';
import '../Progress/progress.css';

const RANGES = [
  { id: '3M', days: 91 },
  { id: '6M', days: 183 },
  { id: 'All', days: Infinity },
] as const;
type RangeId = (typeof RANGES)[number]['id'];

const CALENDAR_WEEKS = 12;
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// How often you train: workouts in the past 7 days, charted day by day, and a
// calendar of the last few weeks.
export function ConsistencyView() {
  const dates = useData(loadWorkoutDates);
  const [range, setRange] = useState<RangeId>('3M');
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  if (!dates) return <Loading />;
  if (dates.length === 0) {
    return (
      <div className="consistency">
        <p className="history__empty">How often you train shows here once you've finished a workout.</p>
      </div>
    );
  }

  const now = Date.now();
  const today = startOfDay(now);
  const days = RANGES.find((r) => r.id === range)!.days;
  const firstWorkout = startOfDay(Math.min(...dates));
  // The chart starts at the first workout, so it doesn't open with weeks of nothing.
  const from = days === Infinity ? firstWorkout : Math.max(firstWorkout, addDays(today, -(days - 1)));

  const series = rollingWeek(dates, from, now);
  const found = series.findIndex((d) => d.day === selectedDay);
  const selected = found >= 0 ? found : series.length - 1;
  const point = series[selected];
  const average = weeklyAverage(dates, from, now);

  return (
    <div className="consistency">
      <section className="progress__card" aria-label="Workouts per week">
        <div className="progress__hero">
          <div className="progress__hero-text">
            <span className="progress__hero-label">
              {point.day === today ? 'Last 7 days' : `7 days to ${formatShortDate(point.day)}`}
            </span>
            <span className="progress__hero-value mono">
              {point.count}
              <span className="progress__hero-unit"> {point.count === 1 ? 'workout' : 'workouts'}</span>
            </span>
          </div>
          <span className="progress__change">
            Average {Number(average.toFixed(1))} a week
            <br />
            since {formatShortDate(from)}
          </span>
        </div>

        <ConsistencyChart series={series} selected={selected} onSelect={(i) => setSelectedDay(series[i].day)} />

        <div className="progress__footer">
          <span className="progress__key">Each day counts its past 7 days.</span>
          <span role="group" aria-label="Time range" className="progress__ranges">
            {RANGES.map((r) => (
              <button
                key={r.id}
                aria-pressed={r.id === range}
                className="progress__range"
                onClick={() => setRange(r.id)}
              >
                {r.id}
              </button>
            ))}
          </span>
        </div>
      </section>

      <Calendar dates={dates} now={now} />
    </div>
  );
}

// The rolling count as a step line: it only changes from one day to the next.
const WIDTH = 330;
const HEIGHT = 186;
const PLOT_TOP = 10;
const PLOT_BOTTOM = 160;
const PLOT_RIGHT = 326;

interface ChartProps {
  series: DayCount[];
  selected: number;
  onSelect: (index: number) => void;
}

function ConsistencyChart({ series, selected, onSelect }: ChartProps) {
  const max = Math.max(...series.map((d) => d.count));
  const step = max <= 4 ? 1 : 2;
  const hi = Math.max(3, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: hi / step + 1 }, (_, i) => i * step);
  const plotLeft = String(hi).length * 7 + 8;

  const last = series.length - 1;
  const x = (i: number) => (last === 0 ? (plotLeft + PLOT_RIGHT) / 2 : plotLeft + (i / last) * (PLOT_RIGHT - plotLeft));
  const y = (count: number) => PLOT_BOTTOM - (count / hi) * (PLOT_BOTTOM - PLOT_TOP);

  const line =
    `M${x(0).toFixed(1)} ${y(series[0].count).toFixed(1)}` +
    series
      .slice(1)
      .map((d, i) => ` H${x(i + 1).toFixed(1)} V${y(d.count).toFixed(1)}`)
      .join('');
  const area = `${line} V${PLOT_BOTTOM} H${x(0).toFixed(1)} Z`;

  const labels =
    last === 0
      ? [{ i: 0, anchor: 'middle' as const }]
      : [
          { i: 0, anchor: 'start' as const },
          { i: Math.round(last / 2), anchor: 'middle' as const },
          { i: last, anchor: 'end' as const },
        ];

  function pick(event: PointerEvent<SVGSVGElement>) {
    event.preventDefault();
    const box = event.currentTarget.getBoundingClientRect();
    const tapX = ((event.clientX - box.left) / box.width) * WIDTH;
    const i = last === 0 ? 0 : Math.round(((tapX - plotLeft) / (PLOT_RIGHT - plotLeft)) * last);
    onSelect(Math.min(last, Math.max(0, i)));
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowLeft') onSelect(Math.max(0, selected - 1));
    else if (event.key === 'ArrowRight') onSelect(Math.min(last, selected + 1));
    else return;
    event.preventDefault();
  }

  const summary =
    `Workouts in the past 7 days, for each day from ${formatShortDate(series[0].day)} to ` +
    `${formatShortDate(series[last].day)}. Highest ${max}, now ${series[last].count}. ` +
    'Use the left and right arrow keys to read each day.';

  return (
    <svg
      className="chart"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={summary}
      tabIndex={0}
      onPointerDown={pick}
      onPointerMove={(event) => {
        if (event.buttons) pick(event);
      }}
      onKeyDown={onKeyDown}
    >
      <g className="chart__grid">
        {ticks.map((t) => (
          <path key={t} d={`M${plotLeft} ${y(t)}H${PLOT_RIGHT}`} />
        ))}
      </g>
      <g className="chart__labels">
        {ticks.map((t) => (
          <text key={t} x={0} y={y(t) + 4}>
            {t}
          </text>
        ))}
        {labels.map(({ i, anchor }) => (
          <text key={anchor} x={anchor === 'start' ? plotLeft : anchor === 'end' ? PLOT_RIGHT : x(i)} y={HEIGHT - 2} textAnchor={anchor}>
            {formatShortDate(series[i].day)}
          </text>
        ))}
      </g>
      <path className="chart__area" d={area} />
      <path className="chart__crosshair" d={`M${x(selected)} ${PLOT_TOP}V${PLOT_BOTTOM}`} />
      <path className="chart__line" d={line} />
      <circle className="chart__dot" cx={x(selected)} cy={y(series[selected].count)} r={6} />
    </svg>
  );
}

// The last few weeks, a row each, Monday to Sunday. Also serves as the chart's
// numbers in plain form.
function Calendar({ dates, now }: { dates: number[]; now: number }) {
  const weeks = calendarWeeks(dates, now, CALENDAR_WEEKS);

  return (
    <section className="calendar">
      <h2 className="progress__past-title">Last {CALENDAR_WEEKS} weeks</h2>
      <div className="calendar__card">
        <table className="calendar__table">
          <thead>
            <tr>
              <th scope="col" className="calendar__week">
                <span className="visually-hidden">Week of</span>
              </th>
              {DAY_NAMES.map((name, i) => (
                <th key={i} scope="col">
                  <abbr title={name}>{name[0]}</abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week[0].day}>
                <th scope="row" className="calendar__week">
                  {formatShortDate(week[0].day)}
                </th>
                {week.map((d) => (
                  <td key={d.day}>
                    <span
                      className={[
                        'calendar__day',
                        d.count > 0 && 'calendar__day--done',
                        d.today && 'calendar__day--today',
                        d.future && 'calendar__day--future',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      <span aria-hidden="true">{d.count > 1 ? d.count : ''}</span>
                      <span className="visually-hidden">
                        {formatDate(d.day)}: {d.future ? 'still to come' : plural(d.count, 'workout')}
                      </span>
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="calendar__key">
          <span className="calendar__swatch" aria-hidden="true" />
          <span>Workout · a number means more than one that day · outlined is today</span>
        </p>
      </div>
    </section>
  );
}
