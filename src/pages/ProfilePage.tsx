import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, CheckCircle2, Download, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MarkdownRenderer } from '../components/common/MarkdownRenderer';
import { findTopicById } from '../data/curriculum';
import { db, type StudyMaterialRecord } from '../db/database';
import {
  calculateStreakFromDates,
  getLocalDateKey,
  resetAllLocalData,
} from '../db/helpers';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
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

  useEffect(() => {
    const unsub = pythonRuntime.subscribe(setRuntimeStatus);
    if (isOnline) {
      fetchAIHealth().then(setAiHealth);
    }
    return unsub;
  }, [isOnline]);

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
        <h1 className="font-serif text-[28px] font-medium leading-tight tracking-tight text-[#191918]">
          Profile &amp; Progress
        </h1>
        <p className="mt-1 text-xs text-[#68655E]">
          Stored locally on your device in IndexedDB.
        </p>
      </header>

      {/* 2x2 Editorial Stat Cards */}
      <section className="grid grid-cols-2 gap-3.5">
        <div className="nl-card p-4">
          <div className="text-xs font-medium text-[#68655E]">Streak</div>
          <div className="mt-2 font-serif text-[30px] font-normal leading-none text-[#191918]">
            {streak}d
          </div>
        </div>

        <div className="nl-card p-4">
          <div className="text-xs font-medium text-[#68655E]">Lessons Done</div>
          <div className="mt-2 font-serif text-[30px] font-normal leading-none text-[#191918]">
            {completedLessons.length}
          </div>
        </div>

        <div className="nl-card p-4">
          <div className="text-xs font-medium text-[#68655E]">Challenges Solved</div>
          <div className="mt-2 font-serif text-[30px] font-normal leading-none text-[#191918]">
            {solvedChallengeIds.size}
          </div>
        </div>

        <div className="nl-card p-4">
          <div className="text-xs font-medium text-[#68655E]">Saved Snippets</div>
          <div className="mt-2 font-serif text-[30px] font-normal leading-none text-[#191918]">
            {snippets.length}
          </div>
        </div>
      </section>

      {/* Learning Analytics */}
      <section className="nl-card p-5 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-lg font-medium text-[#191918]">
            Learning Analytics
          </h2>
          <div className="font-mono text-[11px] text-[#68655E]">
            {overallAccuracy !== null ? `${overallAccuracy}% accuracy` : 'No attempts yet'}
            {retentionRate !== null ? ` · ${retentionRate}% retention` : ''}
          </div>
        </div>

        {/* 7-Day Activity */}
        <div className="rounded-xl border border-[#EFECE6] bg-[#FAF8F4] p-3.5">
          <div className="mb-3 text-[11px] font-medium text-[#68655E]">
            Last 7 Days Activity
          </div>
          <div className="grid h-16 grid-cols-7 items-end gap-2.5">
            {last7Days.map((day) => (
              <div
                key={day.key}
                className="flex h-full flex-col items-center justify-end gap-1.5"
              >
                <div
                  className="w-full rounded-t bg-[#C86D51] transition-all"
                  style={{
                    height: `${day.count === 0 ? 8 : Math.max(20, (day.count / maxDayCount) * 100)}%`,
                    opacity: day.count === 0 ? 0.18 : 0.85,
                  }}
                />
                <span className="text-[10px] font-medium text-[#9C988E]">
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
                className="rounded-xl border border-[#EEDBB8] bg-[#FBF4E8] p-3.5 text-xs text-[#6B4212] space-y-1.5"
              >
                <p className="leading-relaxed">{ins.message}</p>
                <Link
                  to={ins.recommendedRoute}
                  className="inline-flex items-center gap-1 font-semibold text-[#9A5B13] hover:underline"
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
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9C988E]">
            Topic Mastery Map
          </div>
          <div className="space-y-2.5">
            {mastery.map((m) => (
              <div key={m.category} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#191918]">{m.category}</span>
                  <span
                    className={`font-mono text-[11px] ${
                      m.status === 'strong'
                        ? 'text-[#356343]'
                        : m.status === 'weak'
                        ? 'text-[#9E472A]'
                        : m.status === 'developing'
                        ? 'text-[#2B5973]'
                        : 'text-[#9C988E]'
                    }`}
                  >
                    {m.status === 'unassessed' ? 'Unassessed' : `${m.score}% (${m.status})`}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#EFECE6]">
                  <div
                    className={`h-full rounded-full transition-all ${
                      m.status === 'strong'
                        ? 'bg-[#4A7C59]'
                        : m.status === 'weak'
                        ? 'bg-[#C86D51]'
                        : 'bg-[#3B6E8C]'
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
          <h2 className="font-serif text-lg font-medium text-[#191918]">
            Offline &amp; Runtime Status
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#68655E]">
            <span
              className={`h-2 w-2 rounded-full ${
                isOnline ? 'bg-[#4A7C59]' : 'bg-[#D97706]'
              }`}
            />
            {isOnline ? 'Online' : 'Offline'}
          </span>
        </div>

        <div className="divide-y divide-[#EFECE6] text-xs">
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#191918]">Lessons, Challenges &amp; Progress</span>
            <span className="inline-flex items-center gap-1.5 text-[#68655E]">
              <span className="h-2 w-2 rounded-full bg-[#4A7C59]" />
              Always Offline
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#191918]">Python &amp; NumPy (Pyodide WASM)</span>
            <span className="inline-flex items-center gap-1.5 text-[#68655E]">
              <span
                className={`h-2 w-2 rounded-full ${
                  runtimeStatus === 'ready' ? 'bg-[#4A7C59]' : 'bg-[#D97706]'
                }`}
              />
              {runtimeStatus === 'ready' ? 'Ready & Cached' : 'Load Once Online'}
            </span>
          </div>
          <div className="flex items-center justify-between py-2.5">
            <span className="text-[#191918]">AI Tutor (Socratic &amp; Direct)</span>
            <span className="inline-flex items-center gap-1.5 text-[#68655E]">
              <span
                className={`h-2 w-2 rounded-full ${
                  !isOnline
                    ? 'bg-[#D97706]'
                    : aiHealth?.aiConfigured
                    ? 'bg-[#4A7C59]'
                    : 'bg-[#9C988E]'
                }`}
              />
              {!isOnline
                ? 'Requires Internet'
                : aiHealth?.aiConfigured
                ? `Connected (${aiHealth.provider})`
                : 'Key Not Configured'}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={!isOnline || cachingPython || runtimeStatus === 'ready'}
          onClick={handleWarmPythonCache}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#191918] px-5 text-xs font-medium text-white transition hover:bg-[#2F2F2D] disabled:opacity-45"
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
          <div className="border-b border-[#EFECE6] px-4 py-3.5">
            <h2 className="font-serif text-base font-medium text-[#191918]">
              Offline Study Materials ({studyMaterials.length})
            </h2>
          </div>
          <div className="divide-y divide-[#EFECE6]">
            {studyMaterials.slice(0, 5).map((mat) => (
              <details key={mat.id} className="px-4 py-3.5 text-xs">
                <summary className="cursor-pointer font-medium text-[#191918]">
                  {mat.title}{' '}
                  <span className="font-normal text-[#9C988E]">({mat.type})</span>
                </summary>
                <div className="mt-3 space-y-2">
                  {mat.content.flashcards?.map((fc, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-[#EFECE6] bg-[#FAF8F4] p-3"
                    >
                      <div className="font-medium text-[#191918]">Q: {fc.front}</div>
                      <div className="mt-1 text-[#68655E]">A: {fc.back}</div>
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
        <div className="border-b border-[#EFECE6] px-4 py-3.5">
          <h2 className="font-serif text-base font-medium text-[#191918]">
            Bookmarked Lessons ({bookmarkedLessons.length})
          </h2>
        </div>
        {bookmarkedLessons.length === 0 ? (
          <p className="px-4 py-4 text-xs text-[#68655E]">
            Bookmark any lesson while reading to keep it handy here.
          </p>
        ) : (
          <div className="divide-y divide-[#EFECE6]">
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
                    className="flex min-h-[48px] items-center justify-between px-4 py-3.5 text-xs transition hover:bg-[#FAF9F6]"
                  >
                    <span className="truncate font-medium text-[#191918]">
                      {dynLesson.title}
                    </span>
                    <span className="shrink-0 font-mono text-[#9C988E]">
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
                  className="flex min-h-[48px] items-center justify-between px-4 py-3.5 text-xs transition hover:bg-[#FAF9F6]"
                >
                  <span className="font-medium text-[#191918]">{topic.title}</span>
                  <span className="font-mono text-[#9C988E]">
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
        <div className="flex items-center justify-between border-b border-[#EFECE6] px-4 py-3.5">
          <h2 className="font-serif text-base font-medium text-[#191918]">
            Saved Code Snippets ({snippets.length})
          </h2>
          <Link
            to="/lab"
            className="text-xs font-medium text-[#9E472A] hover:underline"
          >
            Open Lab
          </Link>
        </div>
        <div className="divide-y divide-[#EFECE6]">
          {snippets.slice(0, 5).map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between px-4 py-3.5 text-xs hover:bg-[#FAF9F6]"
            >
              <span className="truncate font-medium text-[#191918]">{s.title}</span>
              <span className="shrink-0 font-mono text-[11px] text-[#9C988E]">
                {new Date(s.updatedAt).toLocaleDateString()}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* Learning History (Flat Hairline List) */}
      <section className="nl-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#EFECE6] px-4 py-3.5">
          <h2 className="font-serif text-base font-medium text-[#191918]">
            Learning History
          </h2>
          <span className="font-mono text-[11px] text-[#9C988E]">
            {totalSessions} recent events
          </span>
        </div>
        {history.length === 0 ? (
          <p className="px-4 py-4 text-xs text-[#68655E]">
            Your completed lessons, challenges, and Python runs appear here.
          </p>
        ) : (
          <div className="divide-y divide-[#EFECE6]">
            {history.slice(0, 8).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-3.5 text-xs hover:bg-[#FAF9F6]"
              >
                <span className="truncate text-[#191918]">{item.title}</span>
                <span className="shrink-0 font-mono text-[11px] text-[#9C988E]">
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
            className="flex min-h-[42px] w-full items-center justify-center rounded-full border border-[#EBCBC9] bg-[#FBEFEF] text-xs font-medium text-[#9F3630] transition hover:bg-[#F7E4E3]"
          >
            Reset Local Progress &amp; Snippets
          </button>
        ) : (
          <div className="nl-card p-4 space-y-3 text-center">
            <p className="text-xs text-[#68655E]">
              Clear all local progress, challenge history, and custom snippets?
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[40px] flex-1 rounded-full bg-[#9F3630] text-xs font-medium text-white"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] flex-1 rounded-full border border-[#DCD7CD] bg-white text-xs font-medium text-[#191918]"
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
