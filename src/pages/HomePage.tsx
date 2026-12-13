import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { CHALLENGES } from '../data/challenges';
import { ALL_TOPICS, findTopicById } from '../data/curriculum';
import { getAdaptiveDailyChallenge } from '../data/dailyScheduler';
import { ALL_LESSONS } from '../data/lessons';
import { db } from '../db/database';
import { calculateStreakFromDates, getLocalDateKey } from '../db/helpers';
import {
  buildRecommendations,
  computeTopicMastery,
  recommendTargetDifficulty,
} from '../services/adaptiveEngine';
import { getDueReviews } from '../services/spacedRepetition';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function HomePage() {
  const [availableMinutes, setAvailableMinutes] = useState<5 | 10 | 15>(10);
  const todayKey = getLocalDateKey();

  const lessonProgress = useLiveQuery(() => db.lessonProgress.toArray(), [], []);
  const attempts = useLiveQuery(() => db.challengeAttempts.toArray(), [], []);
  const reviewItems = useLiveQuery(() => db.reviewItems.toArray(), [], []);
  const activities = useLiveQuery(
    () => db.activityLog.orderBy('timestamp').reverse().limit(40).toArray(),
    [],
    []
  );

  const mastery = computeTopicMastery(lessonProgress, attempts, reviewItems);
  const targetDifficulty = recommendTargetDifficulty(attempts);
  const dailyChallenge = getAdaptiveDailyChallenge({
    challenges: CHALLENGES,
    mastery,
    dateKey: todayKey,
    targetDifficulty,
  });
  const dueReviews = getDueReviews(reviewItems);
  const recommendations = buildRecommendations({
    mastery,
    lessonProgress,
    attempts,
    reviewItems,
    availableMinutes,
  });

  const allDates = activities.map((a) => a.dateKey);
  const streak = calculateStreakFromDates(allDates);
  const todayActionsCount = activities.filter((a) => a.dateKey === todayKey).length;
  const dailyGoal = 3;
  const dailyPercent = Math.min(100, Math.round((todayActionsCount / dailyGoal) * 100));

  const dailySolved = attempts.some(
    (a) => a.challengeId === dailyChallenge.id && a.passed
  );

  const sortedProgress = [...lessonProgress].sort(
    (a, b) => b.lastOpenedAt - a.lastOpenedAt
  );
  const inProgressRecord =
    sortedProgress.find((p) => p.status === 'in_progress') ?? sortedProgress[0];
  const continueLesson =
    (inProgressRecord ? findTopicById(inProgressRecord.lessonId) : undefined) ??
    ALL_TOPICS.find((t) => t.id === ALL_LESSONS[0]?.id);

  const recentTopics = sortedProgress
    .slice(0, 3)
    .map((p) => ({
      progress: p,
      topic: findTopicById(p.lessonId),
    }))
    .filter((item) => Boolean(item.topic));

  const completedLessonIds = new Set(
    lessonProgress.filter((p) => p.status === 'completed').map((p) => p.lessonId)
  );
  const suggestedLesson =
    ALL_LESSONS.find((l) => !completedLessonIds.has(l.id)) ?? ALL_LESSONS[0];

  const solvedChallengeIds = new Set(
    attempts.filter((a) => a.passed).map((a) => a.challengeId)
  );
  const quickChallenge =
    CHALLENGES.find(
      (c) => c.id !== dailyChallenge.id && !solvedChallengeIds.has(c.id)
    ) ?? CHALLENGES[0];

  return (
    <div className="space-y-7">
      {/* Greeting & Streak */}
      <section className="flex items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Daily Companion
          </p>
          <h1 className="mt-1 font-serif text-[28px] font-semibold leading-[1.22] tracking-[-0.02em] text-[var(--text-primary)]">
            {getGreeting()}
          </h1>
        </div>

        <div className="nl-card px-3.5 py-2 text-right">
          <div className="font-mono tabular-nums text-xl font-semibold leading-none text-[var(--text-primary)]">
            {streak}d
          </div>
          <div className="mt-1 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Streak
          </div>
        </div>
      </section>

      {/* Primary Hero: Today's Daily Challenge */}
      <section className="nl-card p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="accent">Today&apos;s Daily Challenge</Badge>
            <Badge variant={dailySolved ? 'success' : 'default'}>
              {dailySolved ? 'Completed' : dailyChallenge.category}
            </Badge>
          </div>
          <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--text-muted)]">
            <Clock className="h-3.5 w-3.5" />
            {dailyChallenge.estimatedMinutes}m
          </span>
        </div>

        <h2 className="mt-3.5 font-sans text-[20px] font-semibold leading-snug tracking-tight text-[var(--text-primary)]">
          {dailyChallenge.title}
        </h2>
        <p className="mt-1.5 text-xs font-medium leading-relaxed text-[var(--text-secondary)]">
          Difficulty: {dailyChallenge.difficulty} · Offline ready ·{' '}
          {dailyChallenge.mode === 'python'
            ? 'Run & verify Python code locally'
            : 'Conceptual & technical check'}
        </p>

        <div className="mt-5">
          <Link
            to={`/practice/${dailyChallenge.id}`}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[var(--btn-primary-bg)] px-5 text-xs font-medium text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)] active:scale-[0.99]"
          >
            {dailySolved ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Review Solution
              </>
            ) : (
              <>
                Start Daily Challenge
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Link>
        </div>
      </section>

      {/* Daily Learning Progress */}
      <section className="nl-card p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[var(--text-primary)]">Daily Learning Progress</span>
          <span className="font-mono text-[var(--text-secondary)]">
            {Math.min(todayActionsCount, dailyGoal)}/{dailyGoal} sessions
          </span>
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
          <div
            className="h-full rounded-full bg-[var(--btn-primary-bg)] transition-all duration-300"
            style={{ width: `${dailyPercent}%` }}
          />
        </div>
        <p className="mt-2.5 text-[11px] text-[var(--text-secondary)]">
          {todayActionsCount >= dailyGoal
            ? 'Daily goal reached. Keep exploring or run an experiment in Python Lab.'
            : 'Complete 3 quick activities today—lessons, challenges, or Python runs.'}
        </p>
      </section>

      {/* Adaptive Recommendations & Time Budget */}
      <section className="nl-card p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-sans text-base font-semibold text-[var(--text-primary)]">
            Adaptive Next Steps
          </h2>
          <div className="flex gap-1">
            {([5, 10, 15] as const).map((mins) => (
              <button
                key={mins}
                type="button"
                onClick={() => setAvailableMinutes(mins)}
                className={`min-h-[28px] rounded-full border px-2.5 font-mono text-[11px] font-medium transition ${
                  availableMinutes === mins
                    ? 'border-[var(--text-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {mins}m
              </button>
            ))}
          </div>
        </div>

        {dueReviews.length > 0 && (
          <Link
            to="/practice?tab=reviews"
            className="flex min-h-[44px] items-center justify-between rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] px-3.5 py-2 text-xs font-medium text-[var(--accent-amber-ink)]"
          >
            <span>
              {dueReviews.length} spaced repetition review{dueReviews.length > 1 ? 's' : ''} due
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}

        <div className="divide-y divide-[var(--border-divider)] rounded-xl border border-[var(--border-divider)]">
          {recommendations.slice(0, 2).map((rec) => (
            <Link
              key={rec.id}
              to={rec.route}
              className="flex items-center justify-between gap-3 px-3.5 py-3 transition hover:bg-[var(--bg-subtle)]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Badge variant={rec.priority === 'high' ? 'warning' : 'accent'}>
                    {rec.category}
                  </Badge>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {rec.estimatedMinutes}m
                  </span>
                </div>
                <div className="mt-1.5 truncate text-xs font-semibold text-[var(--text-primary)]">
                  {rec.title}
                </div>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-secondary)]">
                  {rec.reason}
                </p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            </Link>
          ))}
        </div>
      </section>

      {/* Continue Learning + Quick Python Lab */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {continueLesson && (
          <Link
            to={`/learn/${continueLesson.id}`}
            className="nl-card group flex flex-col justify-between p-4 transition hover:border-[var(--border-strong)]"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
                  Continue Learning
                </span>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {continueLesson.estimatedMinutes}m
                </span>
              </div>
              <h3 className="mt-2 font-sans text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
                {continueLesson.title}
              </h3>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {continueLesson.shortDescription}
              </p>
            </div>
            <div className="mt-3.5 inline-flex items-center gap-1 text-xs font-medium text-[var(--text-primary)]">
              Open Lesson
              <ArrowRight className="h-3.5 w-3.5" />
            </div>
          </Link>
        )}

        <Link
          to="/lab"
          className="nl-card group flex flex-col justify-between p-4 transition hover:border-[var(--border-strong)]"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-sage-ink)]">
                Python Playground
              </span>
              <Badge variant="muted">Pyodide</Badge>
            </div>
            <h3 className="mt-2 font-sans text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
              Quick Python &amp; NumPy Lab
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Test tensor math, activations, and snippets locally in WebAssembly.
            </p>
          </div>
          <div className="mt-3.5 inline-flex items-center gap-1 text-xs font-medium text-[var(--text-primary)]">
            Open Playground
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </Link>
      </section>

      {/* Suggested Short Activity */}
      <section className="nl-card p-4 space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Suggested 5-Minute Activity
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {quickChallenge.title}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {quickChallenge.category} · {quickChallenge.difficulty} ·{' '}
              {quickChallenge.estimatedMinutes} min
            </p>
          </div>
          <Link
            to={`/practice/${quickChallenge.id}`}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            Practice
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {suggestedLesson && (
          <div className="border-t border-[var(--border-divider)] pt-3">
            <Link
              to={`/learn/${suggestedLesson.id}`}
              className="flex items-center justify-between text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <span className="truncate">
                Up next in curriculum:{' '}
                <strong className="font-medium text-[var(--text-primary)]">
                  {suggestedLesson.title}
                </strong>
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            </Link>
          </div>
        )}
      </section>

      {/* Recently Studied Topics */}
      {recentTopics.length > 0 && (
        <section className="nl-card overflow-hidden">
          <div className="border-b border-[var(--border-divider)] px-4 py-3">
            <h2 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
              Recently Studied
            </h2>
          </div>
          <div className="divide-y divide-[var(--border-divider)]">
            {recentTopics.map(({ progress, topic }) => {
              if (!topic) return null;
              return (
                <Link
                  key={topic.id}
                  to={`/learn/${topic.id}`}
                  className="flex min-h-[52px] items-center justify-between px-4 py-3 transition hover:bg-[var(--bg-subtle)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {topic.title}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {progress.status === 'completed' ? 'Completed' : 'In Progress'} ·{' '}
                      {topic.estimatedMinutes} min
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
