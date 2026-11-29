// The numbers behind the progress chart. Weights are compared in pounds (see units.ts).
import type { ExerciseType, LoggedSet, Session } from '../types';
import { formatDuration } from './format';
import { formatLb, toLb } from './units';

// What a chart can show for each workout:
//   top: the heaviest set. e1rm: the best estimated one-rep max.
//   volume: reps × weight, added up over every set, so more reps at the same weight
//   counts as progress too.
//   reps / totalReps: most reps in a set, or reps added up, for exercises done
//   without added weight.
//   hold / totalTime: the longest hold, or holds added up, for timed exercises.
export type Metric = 'top' | 'e1rm' | 'volume' | 'reps' | 'totalReps' | 'hold' | 'totalTime';

export const METRIC_NAMES: Record<Metric, { button: string; label: string }> = {
  top: { button: 'Top set', label: 'Top set' },
  e1rm: { button: 'Est. 1RM', label: 'Estimated 1RM' },
  volume: { button: 'Volume', label: 'Volume' },
  reps: { button: 'Most reps', label: 'Most reps' },
  totalReps: { button: 'Total reps', label: 'Total reps' },
  hold: { button: 'Longest hold', label: 'Longest hold' },
  totalTime: { button: 'Total time', label: 'Total hold time' },
};

// Metrics that add up every set, rather than taking the best one.
const SUMS: Metric[] = ['volume', 'totalReps', 'totalTime'];

export const isPounds = (metric: Metric) => metric === 'top' || metric === 'e1rm' || metric === 'volume';
export const isTime = (metric: Metric) => metric === 'hold' || metric === 'totalTime';

export function metricsFor(type: ExerciseType, sets: LoggedSet[]): Metric[] {
  if (type === 'timed') return ['hold', 'totalTime'];
  const weighted = sets.filter((s) => s.kind === 'weight');
  const anyWeight = weighted.length === 0 || weighted.some((s) => s.weightValue > 0);
  return anyWeight ? ['top', 'e1rm', 'volume'] : ['reps', 'totalReps'];
}

// The Epley formula. A single rep is its own one-rep max.
export function estimateOneRepMax(lb: number, reps: number): number {
  return reps <= 1 ? lb : lb * (1 + reps / 30);
}

// One set's value for a metric, or null if the set doesn't count towards it.
function setValue(set: LoggedSet, metric: Metric): number | null {
  if (isTime(metric)) return set.kind === 'timed' ? set.durationSec : null;
  if (set.kind !== 'weight') return null;
  if (metric === 'reps' || metric === 'totalReps') return set.reps;
  const lb = toLb(set.weightValue, set.weightUnit);
  if (metric === 'top') return lb;
  if (metric === 'e1rm') return estimateOneRepMax(lb, set.reps);
  return lb * set.reps; // volume
}

export interface ProgressPoint {
  sessionId: string;
  date: number;
  value: number;
  loggedInKg: boolean; // the set behind this point was entered in kg
}

// One point per finished workout, oldest first: the best set that day, or for the
// adding-up metrics, the total over the day's sets.
export function progressPoints(sessions: Session[], sets: LoggedSet[], metric: Metric): ProgressPoint[] {
  const points: ProgressPoint[] = [];
  const inKg = (set: LoggedSet) => set.kind === 'weight' && set.weightUnit === 'kg';

  for (const session of sessions) {
    if (session.finishedAt === null) continue;
    const counted = sets
      .filter((set) => set.sessionId === session.id)
      .map((set) => ({ set, value: setValue(set, metric) }))
      .filter((c): c is { set: LoggedSet; value: number } => c.value !== null);
    if (counted.length === 0) continue;

    if (SUMS.includes(metric)) {
      points.push({
        sessionId: session.id,
        date: session.finishedAt,
        value: counted.reduce((sum, c) => sum + c.value, 0),
        loggedInKg: counted.some((c) => inKg(c.set)),
      });
    } else {
      const best = counted.reduce((a, b) => (b.value > a.value ? b : a));
      points.push({ sessionId: session.id, date: session.finishedAt, value: best.value, loggedInKg: inKg(best.set) });
    }
  }
  return points.sort((a, b) => a.date - b.date);
}

export type Range = '1M' | '3M' | 'All';
const RANGE_DAYS: Record<Range, number> = { '1M': 31, '3M': 92, All: Infinity };

export function pointsInRange(points: ProgressPoint[], range: Range, now: number): ProgressPoint[] {
  const cutoff = now - RANGE_DAYS[range] * 86400000;
  return points.filter((p) => p.date >= cutoff);
}

// A value as a number and its unit: "137.5" "lb", "12" "reps", "1:05" "".
export function formatValue(metric: Metric, value: number): { number: string; unit: string } {
  if (isTime(metric)) return { number: formatDuration(value), unit: '' };
  if (metric === 'reps' || metric === 'totalReps') return { number: String(value), unit: value === 1 ? 'rep' : 'reps' };
  if (metric === 'e1rm') return { number: String(Math.round(value)), unit: 'lb' };
  if (metric === 'volume') return { number: Math.round(value).toLocaleString('en-US'), unit: 'lb' };
  return { number: formatLb(value), unit: 'lb' };
}

// "+30 lb", "−5 lb", "+0:15", or null when nothing changed.
export function formatChange(metric: Metric, from: number, to: number): string | null {
  const whole = metric === 'e1rm' || metric === 'volume'; // shown as whole pounds
  const diff = whole ? Math.round(to) - Math.round(from) : to - from;
  if (Math.abs(diff) < 0.05) return null;
  const sign = diff > 0 ? '+' : '−';
  const { number, unit } = formatValue(metric, Math.abs(diff));
  return `${sign}${number}${unit ? ` ${unit}` : ''}`;
}
