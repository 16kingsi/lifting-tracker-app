import { Fragment, useEffect, useState } from 'react';
import { Loading } from '../../components/Loading';
import { loadHistory } from '../../db/queries';
import { useData } from '../../db/useData';
import { formatMonth } from '../../lib/format';
import { replaceScreen } from '../../router';
import { ConsistencyView } from './ConsistencyView';
import { ExerciseList } from './ExerciseList';
import { forgetRememberedCard, takeRememberedCard } from './openCard';
import { SessionCard } from './SessionCard';
import './history.css';

// History has three pages: workouts, newest first (/history, or /history/<id> to show
// that workout open), exercises (/history/exercises) and how often you train
// (/history/consistency).
const VIEWS = [
  { detail: null, path: '/history', label: 'Workouts' },
  { detail: 'exercises', path: '/history/exercises', label: 'Exercises' },
  { detail: 'consistency', path: '/history/consistency', label: 'Consistency' },
];

export function HistoryScreen({ detail }: { detail: string | null }) {
  const view = VIEWS.find((v) => v.detail === detail) ?? VIEWS[0];

  return (
    <>
      <header className="page-header">
        <h1 className="page-header__title">History</h1>
        <div role="tablist" aria-label="History by" className="page-tabs">
          {VIEWS.map((v) => (
            <button
              key={v.label}
              role="tab"
              aria-selected={v === view}
              className="page-tabs__tab"
              onClick={() => v !== view && replaceScreen(v.path)}
            >
              {v.label}
            </button>
          ))}
        </div>
      </header>
      {view.detail === 'exercises' ? (
        <ExerciseList />
      ) : view.detail === 'consistency' ? (
        <ConsistencyView />
      ) : (
        <WorkoutList openId={detail} />
      )}
    </>
  );
}


// `openId` is the workout to show open first, such as the one just finished.
function WorkoutList({ openId }: { openId: string | null }) {
  const history = useData(loadHistory);
  const [openCard, setOpenCard] = useState(() => takeRememberedCard() ?? openId);
  useEffect(forgetRememberedCard, []);

  if (!history) return <Loading />;

  const { workouts, exercisesById, hasActiveWorkout, settings } = history;
  const monthOf = (index: number) => formatMonth(workouts[index].session.finishedAt ?? 0);

  return (
    <>
      <div className="history">
        {workouts.length === 0 && (
          <p className="history__empty">Finished workouts will appear here.</p>
        )}
        {workouts.map((workout, index) => {
          const { id } = workout.session;
          return (
            <Fragment key={id}>
              {(index === 0 || monthOf(index) !== monthOf(index - 1)) && (
                <h2 className="history__month">{monthOf(index)}</h2>
              )}
              <SessionCard
                workout={workout}
                exercisesById={exercisesById}
                defaultUnit={settings.defaultUnit}
                canReopen={!hasActiveWorkout}
                open={openCard === id}
                onToggle={() => setOpenCard(openCard === id ? null : id)}
              />
            </Fragment>
          );
        })}
      </div>
    </>
  );
}
