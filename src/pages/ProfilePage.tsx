import { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, CheckCircle2, Download, Loader2, Sun, Trees } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { AIConfigPanel } from '../components/ai/AIConfigPanel';
import { MarkdownRenderer } from '../components/common/MarkdownRenderer';
import { findTopicById } from '../data/curriculum';
import { db, type StudyMaterialRecord } from '../db/database';
import {
  calculateStreakFromDates,
  getLocalDateKey,
  resetAllLocalData,
} from '../db/helpers';
import { useAIConfig } from '../hooks/useAIConfig';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useTheme } from '../hooks/useTheme';
import {
  computeTopicMastery,
  detectRepeatedMistakes,
} from '../services/adaptiveEngine';
import { fetchAIHealth } from '../services/aiClient';
import { pythonRuntime } from '../services/python/pyodideRuntime';
import { calculateRetentionRate } from '../services/spacedRepetition';
import type { AIHealthStatus } from '../types/ai';
import type { RuntimeStatus } from '../types/python';

export function ProfilePage() {
  const isOnline = useOnlineStatus();
  const location = useLocation();
  const { config: userAIConfig } = useAIConfig();
  const { theme, setTheme } = useTheme();
  const [aiHealth, setAiHealth] = useState<AIHealthStatus | null>(null);
  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus>(
    pythonRuntime.getStatus()
  );
  const [cachingPython, setCachingPython] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const lessonProgress = useLiveQuery(() => db.lessonProgress.toArray(), [], []);
  const attempts = useLiveQuery(() => db.challengeAttempts.toArray(), [], []);
  const reviewItems = useLiveQuery(() => db.reviewItems.toArray(), [], []);
  const studyMaterials = useLiveQuery(
    () => db.studyMaterials.orderBy('createdAt').reverse().toArray(),
    [],
    [] as StudyMaterialRecord[]
  );
  const dynamicModules = useLiveQuery(() => db.dynamicModules.toArray(), [], []);
  const snippets = useLiveQuery(
    () => db.snippets.orderBy('updatedAt').reverse().toArray(),
    [],
    []
  );
  const history = useLiveQuery(
    () => db.activityLog.orderBy('timestamp').reverse().limit(60).toArray(),
    [],
    []
  );

  const refreshHealth = useCallback(() => {
    if (isOnline) {
      fetchAIHealth().then(setAiHealth);
    }
  }, [isOnline]);

  useEffect(() => {
    const unsub = pythonRuntime.subscribe(setRuntimeStatus);
    refreshHealth();
    return unsub;
  }, [refreshHealth]);

  useEffect(() => {
    if (location.hash === '#ai-configuration') {
      const el = document.getElementById('ai-configuration');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash]);

  const completedLessons = lessonProgress.filter((p) => p.status === 'completed');
  const bookmarkedLessons = lessonProgress.filter((p) => p.bookmarked);
  const solvedChallengeIds = new Set(
    attempts.filter((a) => a.passed).map((a) => a.challengeId)
  );
  const streak = calculateStreakFromDates(history.map((h) => h.dateKey));
  const totalSessions = history.length;
  const mastery = computeTopicMastery(lessonProgress, attempts, reviewItems);
  const mistakeInsights = detectRepeatedMistakes(attempts);
  const retentionRate = calculateRetentionRate(reviewItems);
  const overallAccuracy =
    attempts.length > 0
      ? Math.round((attempts.filter((a) => a.passed).length / attempts.length) * 100)
      : null;

  const last7Days = Array.from({ length: 7 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - idx));
    const key = getLocalDateKey(d);
    const count = history.filter((h) => h.dateKey === key).length;
    return {
      key,
      label: d.toLocaleDateString(undefined, { weekday: 'narrow' }),
      count,
    };
  });
  const maxDayCount = Math.max(1, ...last7Days.map((d) => d.count));

  const handleWarmPythonCache = async () => {
    setCachingPython(true);
    try {
      await pythonRuntime.init();
    } catch {
      // Handled via runtimeStatus
    } finally {
      setCachingPython(false);
    }
  };

  const handleReset = async () => {
    await resetAllLocalData();
    setConfirmReset(false);
  };

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-serif text-[28px] font-semibold leading-[1.22] tracking-[-0.02em] text-[var(--text-primary)]">
          Profile &amp; Progress
        </h1>
        <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
          Stored locally on your device in IndexedDB.
        </p>
      </header>

      {/* 2x2 Editorial Stat Cards */}
      <section className="grid grid-cols-2 gap-3.5">
        <div className="nl-card p-4">
          <div className="text-xs font-medium text-[var(--text-secondary)]">Streak</div>
          <div className="mt-2 font-mono tabular-nums text-[28px] font-semibold leading-none text-[var(--text-primary)]">
            {streak}d
          </div>
        </div>

        <div className="nl-card p-4">
          <div className="text-xs font-medium text-[var(--text-secondary)]">Lessons Done</div>
          <div className="mt-2 font-mono tabular-nums text-[28px] font-semibold leading-none text-[var(--text-primary)]">
            {completedLessons.length}
          </div>
        </div>

        <div className="nl-card p-4">
          <div className="text-xs font-medium text-[var(--text-secondary)]">Challenges Solved</div>
          <div className="mt-2 font-mono tabular-nums text-[28px] font-semibold leading-none text-[var(--text-primary)]">
            {solvedChallengeIds.size}
          </div>
        </div>

        <div className="nl-card p-4">
          <div className="text-xs font-medium text-[var(--text-secondary)]">Saved Snippets</div>
          <div className="mt-2 font-mono tabular-nums text-[28px] font-semibold leading-none text-[var(--text-primary)]">
            {snippets.length}
          </div>
        </div>
      </section>

      {/* Appearance / Theme Preset */}
      <section className="nl-card p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-sans text-base font-semibold text-[var(--text-primary)]">
              Appearance &amp; Theme
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Choose an editorial palette tailored for daytime or late-night study.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTheme('cream')}
            aria-pressed={theme === 'cream'}
            className={`flex flex-col gap-2 rounded-2xl border p-3.5 text-left transition ${
              theme === 'cream'
                ? 'border-[var(--text-primary)] bg-[var(--bg-subtle)] ring-1 ring-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Sun className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Warm Cream
              </span>
              <span className="flex items-center gap-1">
                <span className="h-3 w-3 rounded-full border border-[#DCD7CD] bg-[#F6F4EF]" />
                <span className="h-3 w-3 rounded-full bg-[#C86D51]" />
                <span className="h-3 w-3 rounded-full bg-[#4A7C59]" />
              </span>
            </div>
            <span className="text-[11px] text-[var(--text-secondary)]">
              Warm ivory paper &amp; ink
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTheme('forest')}
            aria-pressed={theme === 'forest'}
            className={`flex flex-col gap-2 rounded-2xl border p-3.5 text-left transition ${
              theme === 'forest'
                ? 'border-[var(--text-primary)] bg-[var(--bg-subtle)] ring-1 ring-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-strong)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Trees className="h-3.5 w-3.5 text-[var(--accent-sage)]" />
                Warm Forest
              </span>
              <span className="flex items-center gap-1">
                <span className="h-3 w-3 rounded-full border border-[#2C3B32] bg-[#121915]" />
                <span className="h-3 w-3 rounded-full bg-[#7CA386]" />
                <span className="h-3 w-3 rounded-full bg-[#C87D55]" />
              </span>
            </div>
            <span className="text-[11px] text-[var(--text-secondary)]">
              Pine charcoal &amp; parchment
            </span>
          </button>
        </div>
      </section>

      {/* AI Configuration (BYOK) */}
      <section id="ai-configuration">
        <AIConfigPanel
          variant="card"
          serverHealth={aiHealth}
          onSaved={refreshHealth}
          onCleared={refreshHealth}
        />
      </section>

      {/* Learning Analytics */}
      <section className="nl-card p-5 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-sans text-base font-semibold text-[var(--text-primary)]">
            Learning Analytics
          </h2>
          <div className="font-mono text-[11px] text-[var(--text-secondary)]">
            {overallAccuracy !== null ? `${overallAccuracy}% accuracy` : 'No attempts yet'}
            {retentionRate !== null ? ` · ${retentionRate}% retention` : ''}
          </div>
        </div>

        {/* 7-Day Activity */}
        <div className="rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] p-3.5">
          <div className="mb-3 text-[11px] font-medium text-[var(--text-secondary)]">
            Last 7 Days Activity
          </div>
          <div className="grid h-16 grid-cols-7 items-end gap-2.5">
            {last7Days.map((day) => (
              <div
                key={day.key}
                className="flex h-full flex-col items-center justify-end gap-1.5"
              >
                <div
                  className="w-full rounded-t bg-[var(--accent-primary)] transition-all"
                  style={{
                    height: `${day.count === 0 ? 8 : Math.max(20, (day.count / maxDayCount) * 100)}%`,
                    opacity: day.count === 0 ? 0.18 : 0.85,
                  }}
                />
                <span className="text-[10px] font-medium text-[var(--text-muted)]">
                  {day.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Repeated Mistake Insights */}
        {mistakeInsights.length > 0 && (
          <div className="space-y-2.5">
            {mistakeInsights.map((ins) => (
              <div
                key={ins.tag}
                className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-3.5 text-xs text-[var(--accent-amber-ink)] space-y-1.5"
              >
                <p className="leading-relaxed">{ins.message}</p>
                <Link
                  to={ins.recommendedRoute}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--accent-amber-ink)] hover:underline"
                >
                  {ins.recommendedLabel}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        )}

        {/* Topic Mastery Map */}
        <div className="space-y-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Topic Mastery Map
          </div>
          <div className="space-y-2.5">
            {mastery.map((m) => (
              <div key={m.category} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">{m.category}</span>
                  <span
                    className={`font-mono text-[11px] ${
                      m.status === 'strong'
                        ? 'text-[var(--accent-sage-ink)]'
                        : m.status === 'weak'
                        ? 'text-[var(--accent-primary-ink)]'
                        : m.status === 'developing'
                        ? 'text-[var(--accent-secondary-ink)]'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {m.status === 'unassessed' ? 'Unassessed' : `${m.score}% (${m.status})`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                  <div
                    className={`h-full rounded-full transition-all ${
                      m.status === 'strong'
                        ? 'bg-[var(--accent-sage)]'
                        : m.status === 'weak'
                        ? 'bg-[var(--accent-primary)]'
                        : 'bg-[var(--accent-secondary)]'
                    }`}
                    style={{
                      width: `${m.status === 'unassessed' ? 0 : Math.max(6, m.score)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Offline & Runtime Status */}
      <section className="nl-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-sans text-base font-semibold text-[var(--text-primary)]">
            Offline &amp; Runtime Status
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <span
              className={`h-2 w-2 rounded-full ${
                isOnline ? 'bg-[var(--accent-sage)]' : 'bg-[var(--accent-amber)]'
              }`}
            />
            {isOnline ? 'Online' : 'Offline'}
          </span>
        </div>

        <div className="divide-y divide-[var(--border-divider)] text-xs">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[var(--text-primary)]">Lessons, Challenges &amp; Progress</span>
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="h-2 w-2 rounded-full bg-[var(--accent-sage)]" />
              Always Offline
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[var(--text-primary)]">Python &amp; NumPy (Pyodide WASM)</span>
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span
                className={`h-2 w-2 rounded-full ${
                  runtimeStatus === 'ready' ? 'bg-[var(--accent-sage)]' : 'bg-[var(--accent-amber)]'
                }`}
              />
              {runtimeStatus === 'ready' ? 'Ready & Cached' : 'Load Once Online'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[var(--text-primary)]">AI Tutor (Socratic &amp; Direct)</span>
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span
                className={`h-2 w-2 rounded-full ${
                  !isOnline
                    ? 'bg-[var(--accent-amber)]'
                    : userAIConfig?.status === 'invalid'
                    ? 'bg-[var(--accent-danger)]'
                    : userAIConfig?.apiKey || aiHealth?.aiConfigured
                    ? 'bg-[var(--accent-sage)]'
                    : 'bg-[var(--text-muted)]'
                }`}
              />
              {!isOnline
                ? 'Requires Internet'
                : userAIConfig?.status === 'invalid'
                ? 'Invalid Key'
                : userAIConfig?.apiKey
                ? `Connected (${userAIConfig.provider})`
                : aiHealth?.aiConfigured
                ? `Connected (${aiHealth.provider} .env)`
                : 'Not Configured'}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={!isOnline || cachingPython || runtimeStatus === 'ready'}
          onClick={handleWarmPythonCache}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[var(--btn-primary-bg)] px-5 text-xs font-medium text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)] disabled:opacity-45"
        >
          {cachingPython ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Caching Python &amp; NumPy Runtime...
            </>
          ) : runtimeStatus === 'ready' ? (
            <>
              <CheckCircle2 className="h-4 w-4" />
              Python Runtime Cached for Offline Use
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              Pre-cache Python Runtime for Offline
            </>
          )}
        </button>
      </section>

      {/* Cached Offline Study Materials */}
      {studyMaterials.length > 0 && (
        <section className="nl-card overflow-hidden">
          <div className="border-b border-[var(--border-divider)] px-4 py-3.5">
            <h2 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
              Offline Study Materials ({studyMaterials.length})
            </h2>
          </div>
          <div className="divide-y divide-[var(--border-divider)]">
            {studyMaterials.slice(0, 5).map((mat) => (
              <details key={mat.id} className="px-4 py-3.5 text-xs">
                <summary className="cursor-pointer font-medium text-[var(--text-primary)]">
                  {mat.title}{' '}
                  <span className="font-normal text-[var(--text-muted)]">({mat.type})</span>
                </summary>
                <div className="mt-3 space-y-2">
                  {mat.content.flashcards?.map((fc, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] p-3"
                    >
                      <div className="font-medium text-[var(--text-primary)]">Q: {fc.front}</div>
                      <div className="mt-1 text-[var(--text-secondary)]">A: {fc.back}</div>
                    </div>
                  ))}
                  {mat.content.markdownSummary && (
                    <MarkdownRenderer content={mat.content.markdownSummary} />
                  )}
                </div>
              </details>
            ))}
          </div>
        </section>
      )}

      {/* Bookmarked Lessons (Flat Hairline List) */}
      <section className="nl-card overflow-hidden">
        <div className="border-b border-[var(--border-divider)] px-4 py-3.5">
          <h2 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
            Bookmarked Lessons ({bookmarkedLessons.length})
          </h2>
        </div>
        {bookmarkedLessons.length === 0 ? (
          <p className="px-4 py-4 text-xs text-[var(--text-secondary)]">
            Bookmark any lesson while reading to keep it handy here.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-divider)]">
            {bookmarkedLessons.map((rec) => {
              if (rec.lessonId.startsWith('dyn:')) {
                const [, modId, dynLessonId] = rec.lessonId.split(':');
                const mod = dynamicModules.find((m) => m.id === modId);
                const dynLesson = mod?.lessons.find((l) => l.id === dynLessonId);
                if (!mod || !dynLesson) return null;
                return (
                  <Link
                    key={rec.lessonId}
                    to={`/learn/module/${mod.id}/lesson/${dynLesson.id}`}
                    className="flex min-h-[48px] items-center justify-between px-4 py-3.5 text-xs transition hover:bg-[var(--bg-subtle)]"
                  >
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {dynLesson.title}
                    </span>
                    <span className="shrink-0 font-mono text-[var(--text-muted)]">
                      {dynLesson.estimatedMinutes}m
                    </span>
                  </Link>
                );
              }
              const topic = findTopicById(rec.lessonId);
              if (!topic) return null;
              return (
                <Link
                  key={rec.lessonId}
                  to={`/learn/${rec.lessonId}`}
                  className="flex min-h-[48px] items-center justify-between px-4 py-3.5 text-xs transition hover:bg-[var(--bg-subtle)]"
                >
                  <span className="font-medium text-[var(--text-primary)]">{topic.title}</span>
                  <span className="font-mono text-[var(--text-muted)]">
                    {topic.estimatedMinutes}m
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* Saved Snippets (Flat Hairline List) */}
      <section className="nl-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border-divider)] px-4 py-3.5">
          <h2 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
            Saved Code Snippets ({snippets.length})
          </h2>
          <Link
            to="/lab"
            className="text-xs font-medium text-[var(--accent-primary-ink)] hover:underline"
          >
            Open Lab
          </Link>
        </div>
        <div className="divide-y divide-[var(--border-divider)]">
          {snippets.slice(0, 5).map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between px-4 py-3.5 text-xs hover:bg-[var(--bg-subtle)]"
            >
              <span className="truncate font-medium text-[var(--text-primary)]">{s.title}</span>
              <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
                {new Date(s.updatedAt).toLocaleDateString()}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Learning History (Flat Hairline List) */}
      <section className="nl-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border-divider)] px-4 py-3.5">
          <h2 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
            Learning History
          </h2>
          <span className="font-mono text-[11px] text-[var(--text-muted)]">
            {totalSessions} recent events
          </span>
        </div>
        {history.length === 0 ? (
          <p className="px-4 py-4 text-xs text-[var(--text-secondary)]">
            Your completed lessons, challenges, and Python runs appear here.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-divider)]">
            {history.slice(0, 8).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-3.5 text-xs hover:bg-[var(--bg-subtle)]"
              >
                <span className="truncate text-[var(--text-primary)]">{item.title}</span>
                <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
                  {item.dateKey}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Reset Local Data */}
      <section className="pt-1">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="flex min-h-[42px] w-full items-center justify-center rounded-full border border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] text-xs font-medium text-[var(--accent-danger)] transition hover:bg-[var(--accent-danger-soft)]"
          >
            Reset Local Progress &amp; Snippets
          </button>
        ) : (
          <div className="nl-card p-4 space-y-3 text-center">
            <p className="text-xs text-[var(--text-secondary)]">
              Clear all local progress, challenge history, and custom snippets?
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[40px] flex-1 rounded-full bg-[var(--accent-danger)] text-xs font-medium text-white"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] flex-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] text-xs font-medium text-[var(--text-primary)]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
