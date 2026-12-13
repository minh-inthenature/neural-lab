import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  Loader2,
  RotateCcw,
  Target,
  Wand2,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { MarkdownRenderer } from '../components/common/MarkdownRenderer';
import { CHALLENGES } from '../data/challenges';
import { CHALLENGE_COLLECTIONS } from '../data/collections';
import { getAdaptiveDailyChallenge } from '../data/dailyScheduler';
import { db, type GeneratedChallengeRecord, type ReviewItemRecord } from '../db/database';
import { getLocalDateKey, saveGeneratedChallenge } from '../db/helpers';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  computeTopicMastery,
  mapChallengeDifficultyToAdaptive,
  recommendTargetDifficulty,
} from '../services/adaptiveEngine';
import { generateAIChallenge } from '../services/aiClient';
import { pythonRuntime } from '../services/python/pyodideRuntime';
import { getDueReviews, submitReviewGrade } from '../services/spacedRepetition';
import {
  TOPIC_CATEGORIES,
  type AdaptiveDifficulty,
  type ReviewQuality,
  type TopicCategory,
} from '../types/adaptive';
import type { Challenge, ChallengeCategory } from '../types/challenge';

type CategoryFilter = 'All' | ChallengeCategory;
type PracticeTab = 'challenges' | 'collections' | 'reviews';

const CATEGORIES: CategoryFilter[] = [
  'All',
  'Coding',
  'Concept',
  'Mathematics',
  'Debug',
  'Research',
];

export function PracticePage() {
  const isOnline = useOnlineStatus();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as PracticeTab) || 'challenges';
  const [tab, setTab] = useState<PracticeTab>(
    ['challenges', 'collections', 'reviews'].includes(initialTab)
      ? initialTab
      : 'challenges'
  );
  const [category, setCategory] = useState<CategoryFilter>('All');
  const [manualDiff, setManualDiff] = useState<AdaptiveDifficulty | 'Auto'>('Auto');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>(
    CHALLENGE_COLLECTIONS[0].id
  );

  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const [genOpen, setGenOpen] = useState(false);
  const [genTopic, setGenTopic] = useState<TopicCategory>('Neural Networks');
  const [genDiff, setGenDiff] = useState<AdaptiveDifficulty>('Intermediate');
  const [genKind, setGenKind] = useState<'python' | 'choice'>('python');
  const [generating, setGenerating] = useState(false);
  const [genStatus, setGenStatus] = useState<string | null>(null);
  const [genError, setGenError] = useState<string | null>(null);

  useEffect(() => {
    const paramTab = searchParams.get('tab') as PracticeTab | null;
    if (paramTab && ['challenges', 'collections', 'reviews'].includes(paramTab)) {
      setTab(paramTab);
    }
  }, [searchParams]);

  const switchTab = (next: PracticeTab) => {
    setTab(next);
    setSearchParams(next === 'challenges' ? {} : { tab: next }, { replace: true });
  };

  const todayKey = getLocalDateKey();
  const lessonProgress = useLiveQuery(() => db.lessonProgress.toArray(), [], []);
  const attempts = useLiveQuery(() => db.challengeAttempts.toArray(), [], []);
  const reviewItems = useLiveQuery(
    () => db.reviewItems.toArray(),
    [],
    [] as ReviewItemRecord[]
  );
  const generatedRows = useLiveQuery(
    () => db.generatedChallenges.orderBy('createdAt').reverse().toArray(),
    [],
    [] as GeneratedChallengeRecord[]
  );

  const allChallenges: Challenge[] = [
    ...generatedRows.map((g) => g.challenge),
    ...CHALLENGES,
  ];

  const mastery = computeTopicMastery(lessonProgress, attempts, reviewItems);
  const targetDifficulty = recommendTargetDifficulty(attempts);
  const effectiveDifficulty = manualDiff === 'Auto' ? targetDifficulty : manualDiff;
  const daily = getAdaptiveDailyChallenge({
    challenges: CHALLENGES,
    mastery,
    dateKey: todayKey,
    targetDifficulty,
    manualDifficulty: manualDiff,
  });

  const solvedIds = new Set(attempts.filter((a) => a.passed).map((a) => a.challengeId));
  const dueReviews = getDueReviews(reviewItems);

  const filtered = allChallenges.filter((c) => {
    if (category !== 'All' && c.category !== category) return false;
    if (
      manualDiff !== 'Auto' &&
      mapChallengeDifficultyToAdaptive(c.difficulty) !== manualDiff
    ) {
      return false;
    }
    return true;
  });

  const handleGenerateChallenge = async () => {
    if (!isOnline || generating) return;
    setGenerating(true);
    setGenError(null);
    setGenStatus('Requesting challenge from AI...');
    try {
      const draft = await generateAIChallenge({
        topicCategory: genTopic,
        difficulty: genDiff,
        kind: genKind,
      });

      const id = `ai-${Date.now()}`;
      if (genKind === 'python') {
        const solutionCode = String((draft as any).solutionCode || '');
        const testCases = Array.isArray((draft as any).testCases)
          ? (draft as any).testCases
          : [];
        if (!solutionCode || testCases.length === 0) {
          throw new Error('Generated coding challenge was missing solutionCode or testCases.');
        }

        setGenStatus('Validating solution against test cases in Pyodide...');
        const validation = await pythonRuntime.runTests(solutionCode, testCases);
        if (!validation.passedAll) {
          throw new Error(
            'Generated coding challenge failed Pyodide self-validation and was discarded.'
          );
        }

        const validatedChallenge: Challenge = {
          id,
          title: String(draft.title || `${genTopic} Coding Drill`),
          category: 'Coding',
          difficulty: draft.difficulty || 'Medium',
          estimatedMinutes: Number(draft.estimatedMinutes || 6),
          tags: Array.isArray(draft.tags) ? draft.tags : [genTopic],
          mode: 'python',
          prompt: String(draft.prompt || ''),
          starterCode: String((draft as any).starterCode || '# Write your solution\n'),
          solutionCode,
          testCases,
          hints: Array.isArray(draft.hints) ? draft.hints : ['Check edge cases carefully.'],
          explanation: String(draft.explanation || ''),
        };
        await saveGeneratedChallenge({
          id,
          topicCategory: genTopic,
          difficulty: genDiff,
          validated: true,
          challenge: validatedChallenge,
          createdAt: Date.now(),
        });
      } else {
        const options = Array.isArray((draft as any).options)
          ? (draft as any).options
          : [];
        const correctOptionId = String((draft as any).correctOptionId || '');
        if (options.length < 2 || !options.some((o: any) => o.id === correctOptionId)) {
          throw new Error('Generated conceptual challenge had invalid options.');
        }

        const validatedChallenge: Challenge = {
          id,
          title: String(draft.title || `${genTopic} Concept Check`),
          category: 'Concept',
          difficulty: draft.difficulty || 'Medium',
          estimatedMinutes: Number(draft.estimatedMinutes || 4),
          tags: Array.isArray(draft.tags) ? draft.tags : [genTopic],
          mode: 'choice',
          prompt: String(draft.prompt || ''),
          options,
          correctOptionId,
          hints: Array.isArray(draft.hints) ? draft.hints : ['Re-read the prompt carefully.'],
          explanation: String(draft.explanation || ''),
        };
        await saveGeneratedChallenge({
          id,
          topicCategory: genTopic,
          difficulty: genDiff,
          validated: true,
          challenge: validatedChallenge,
          createdAt: Date.now(),
        });
      }

      setGenStatus('Validated & cached offline!');
      setTimeout(() => {
        setGenOpen(false);
        setGenStatus(null);
      }, 900);
    } catch (err) {
      setGenError(
        err instanceof Error ? err.message : 'Unable to generate challenge.'
      );
      setGenStatus(null);
    } finally {
      setGenerating(false);
    }
  };

  const activeCollection =
    CHALLENGE_COLLECTIONS.find((c) => c.id === selectedCollectionId) ??
    CHALLENGE_COLLECTIONS[0];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-[28px] font-semibold leading-[1.22] tracking-[-0.02em] text-[var(--text-primary)]">
            Practice &amp; Review
          </h1>
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
            Adaptive challenges, curated collections, and spaced repetition.
          </p>
        </div>
        <Badge variant="default" className="font-mono tabular-nums">
          {solvedIds.size}/{allChallenges.length} solved
        </Badge>
      </div>

      {/* Sub-view Segmented Control */}
      <div className="grid grid-cols-3 gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-1">
        {(
          [
            ['challenges', 'Challenges'],
            ['collections', 'Collections'],
            ['reviews', `Reviews (${dueReviews.length})`],
          ] as Array<[PracticeTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => switchTab(key)}
            className={`min-h-[34px] rounded-full text-xs font-medium transition ${
              tab === key
                ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'challenges' && (
        <>
          {/* Adaptive Difficulty Selector + AI Generator Trigger */}
          <div className="nl-card flex flex-wrap items-center justify-between gap-2 p-3">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {(['Auto', 'Beginner', 'Intermediate', 'Advanced'] as const).map(
                (diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setManualDiff(diff)}
                    className={`min-h-[32px] shrink-0 rounded-full border px-2.5 text-[11px] font-medium ${
                      manualDiff === diff
                        ? 'border-[var(--text-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {diff === 'Auto' ? `Auto (${targetDifficulty})` : diff}
                  </button>
                )
              )}
            </div>

            <button
              type="button"
              onClick={() => setGenOpen(true)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <Wand2 className="h-3.5 w-3.5 text-[var(--accent-primary-ink)]" />
              AI Generate
            </button>
          </div>

          {/* Adaptive Daily Challenge Spotlight */}
          <Link
            to={`/practice/${daily.id}`}
            className="nl-card block p-5 transition hover:border-[var(--border-strong)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
                Adaptive Daily Pick · {effectiveDifficulty}
              </span>
              {solvedIds.has(daily.id) ? (
                <Badge variant="success">Solved</Badge>
              ) : (
                <Badge variant="accent">{daily.category}</Badge>
              )}
            </div>
            <h2 className="mt-2.5 font-sans text-base font-semibold leading-snug text-[var(--text-primary)]">
              {daily.title}
            </h2>
            <div className="mt-2.5 flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>
                {daily.difficulty} · {daily.estimatedMinutes} min
              </span>
              <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                Open
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </Link>

          {/* Category Filter */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[34px] shrink-0 rounded-full border px-3.5 text-xs font-medium transition ${
                  category === cat
                    ? 'border-[var(--text-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Challenge Cards */}
          {filtered.length === 0 ? (
            <EmptyState
              icon={<Target className="h-5 w-5" />}
              title="No matching challenges"
              description="Switch the difficulty or category filter to view more challenges."
            />
          ) : (
            <div className="nl-card divide-y divide-[var(--border-divider)] overflow-hidden">
              {filtered.map((ch) => {
                const solved = solvedIds.has(ch.id);
                const isAi = ch.id.startsWith('ai-');
                return (
                  <Link
                    key={ch.id}
                    to={`/practice/${ch.id}`}
                    className="flex min-h-[72px] items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-[var(--bg-subtle)]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="default">{ch.category}</Badge>
                        {isAi && <Badge variant="accent">AI Verified</Badge>}
                        <Badge
                          variant={
                            ch.difficulty === 'Easy'
                              ? 'success'
                              : ch.difficulty === 'Medium'
                              ? 'warning'
                              : 'danger'
                          }
                        >
                          {ch.difficulty}
                        </Badge>
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)]">
                          <Clock className="h-3 w-3" />
                          {ch.estimatedMinutes}m
                        </span>
                      </div>
                      <h3 className="mt-2 truncate text-sm font-semibold text-[var(--text-primary)]">
                        {ch.title}
                      </h3>
                    </div>

                    <div className="shrink-0">
                      {solved ? (
                        <CheckCircle2 className="h-5 w-5 text-[var(--accent-sage)]" />
                      ) : (
                        <Target className="h-5 w-5 text-[var(--text-muted)]" />
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Collections Tab */}
      {tab === 'collections' && (
        <div className="space-y-5">
          <div className="space-y-3">
            {CHALLENGE_COLLECTIONS.map((col) => {
              const solvedInCol = col.challengeIds.filter((id) =>
                solvedIds.has(id)
              ).length;
              const isSelected = activeCollection.id === col.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setSelectedCollectionId(col.id)}
                  className={`nl-card w-full p-4 text-left transition ${
                    isSelected
                      ? 'border-[var(--text-primary)] ring-1 ring-[var(--text-primary)]'
                      : 'hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="accent">{col.accentTag}</Badge>
                    <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                      {solvedInCol}/{col.challengeIds.length} solved · {col.estimatedMinutes}m
                    </span>
                  </div>
                  <h2 className="mt-2 font-sans text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
                    {col.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {col.subtitle}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="nl-card overflow-hidden">
            <div className="flex items-center gap-2 border-b border-[var(--border-divider)] px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
              <FolderKanban className="h-4 w-4" />
              {activeCollection.title} Challenges
            </div>
            <div className="divide-y divide-[var(--border-divider)]">
              {activeCollection.challengeIds.map((cid) => {
                const ch = allChallenges.find((item) => item.id === cid);
                if (!ch) return null;
                const solved = solvedIds.has(ch.id);
                return (
                  <Link
                    key={ch.id}
                    to={`/practice/${ch.id}`}
                    className="flex min-h-[52px] items-center justify-between px-4 py-3 transition hover:bg-[var(--bg-subtle)]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {ch.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        {ch.category} · {ch.difficulty} · {ch.estimatedMinutes}m
                      </div>
                    </div>
                    {solved ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-sage)]" />
                    ) : (
                      <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Spaced Repetition Reviews Tab */}
      {tab === 'reviews' && (
        <div className="space-y-4">
          {dueReviews.length === 0 ? (
            <EmptyState
              icon={<RotateCcw className="h-5 w-5" />}
              title="All caught up!"
              description="Missed knowledge checks and challenging exercises are automatically scheduled here for spaced repetition review."
            />
          ) : (
            dueReviews.map((item) => {
              const revealed = Boolean(revealedIds[item.id]);
              return (
                <div key={item.id} className="nl-card p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="accent">{item.topicCategory}</Badge>
                    <span className="font-mono text-[11px] text-[var(--text-muted)]">
                      Interval: {item.intervalDays}d · Reps: {item.repetitions}
                    </span>
                  </div>
                  <h3 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
                    {item.title}
                  </h3>
                  <div className="text-xs">
                    <MarkdownRenderer content={item.prompt} />
                  </div>

                  {!revealed ? (
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedIds((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="min-h-[44px] w-full rounded-full bg-[var(--btn-primary-bg)] text-xs font-medium text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
                    >
                      Reveal Answer &amp; Explanation
                    </button>
                  ) : (
                    <div className="space-y-3 border-t border-[var(--border-divider)] pt-3">
                      <div className="rounded-xl border border-[var(--accent-sage-border)] bg-[var(--accent-sage-soft)] p-3 text-xs text-[var(--accent-sage-ink)]">
                        <div className="font-semibold">Answer:</div>
                        <pre className="mt-1 whitespace-pre-wrap font-mono text-[11px]">
                          {item.answerText}
                        </pre>
                      </div>
                      {item.explanation && (
                        <div className="text-xs">
                          <MarkdownRenderer content={item.explanation} />
                        </div>
                      )}
                      <div>
                        <div className="mb-1.5 text-[11px] text-[var(--text-secondary)]">
                          How well did you recall this?
                        </div>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(
                            [
                              ['again', 'Again', 'border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]'],
                              ['hard', 'Hard', 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber-ink)]'],
                              ['good', 'Good', 'border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)]'],
                              ['easy', 'Easy', 'border-[var(--accent-sage-border)] bg-[var(--accent-sage-soft)] text-[var(--accent-sage-ink)]'],
                            ] as Array<[ReviewQuality, string, string]>
                          ).map(([q, label, cls]) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => submitReviewGrade(item, q)}
                              className={`min-h-[38px] rounded-full border text-xs font-semibold ${cls}`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* AI Challenge Generator Modal */}
      {genOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-[var(--bg-overlay)] backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl sm:rounded-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-sans text-base font-semibold text-[var(--text-primary)]">
                Generate Practice Challenge
              </h2>
              <button
                type="button"
                onClick={() => setGenOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!isOnline && (
              <div className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-3 text-xs text-[var(--accent-amber-ink)]">
                Connect to the internet to generate new AI challenges. Previously generated challenges remain available offline.
              </div>
            )}

            <div className="space-y-3 text-xs">
              <label className="block">
                <span className="font-medium text-[var(--text-primary)]">Topic Category</span>
                <select
                  value={genTopic}
                  onChange={(e) => setGenTopic(e.target.value as TopicCategory)}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-[var(--text-primary)]"
                >
                  {TOPIC_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="font-medium text-[var(--text-primary)]">Difficulty</span>
                  <select
                    value={genDiff}
                    onChange={(e) => setGenDiff(e.target.value as AdaptiveDifficulty)}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-[var(--text-primary)]"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </label>

                <label className="block">
                  <span className="font-medium text-[var(--text-primary)]">Format</span>
                  <select
                    value={genKind}
                    onChange={(e) => setGenKind(e.target.value as 'python' | 'choice')}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-[var(--text-primary)]"
                  >
                    <option value="python">Python Coding (Verified)</option>
                    <option value="choice">Conceptual Choice</option>
                  </select>
                </label>
              </div>
            </div>

            {genStatus && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-primary)]">
                {genStatus}
              </div>
            )}
            {genError && (
              <div className="rounded-xl border border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] p-3 text-xs text-[var(--accent-danger)]">
                {genError}
              </div>
            )}

            <button
              type="button"
              disabled={!isOnline || generating}
              onClick={handleGenerateChallenge}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[var(--btn-primary-bg)] text-xs font-medium text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-45"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating &amp; Validating...
                </>
              ) : (
                <>
                  <Wand2 className="h-4 w-4" />
                  Generate &amp; Cache Offline
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
