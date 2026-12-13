import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { MarkdownRenderer } from '../components/common/MarkdownRenderer';
import { db } from '../db/database';
import {
  markLessonCompleted,
  markLessonOpened,
  saveKnowledgeCheckAnswer,
  toggleLessonBookmark,
  updateDynamicModuleMeta,
} from '../db/helpers';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useTutor } from '../hooks/useTutor';
import { regenerateDynamicLesson } from '../services/aiClient';
import { sanitizeLesson } from '../services/moduleValidator';
import { enqueueReviewItem } from '../services/spacedRepetition';

export function DynamicLessonPage() {
  const { moduleId = '', lessonId = '' } = useParams();
  const isOnline = useOnlineStatus();
  const { openTutor } = useTutor();

  const mod = useLiveQuery(
    () => (moduleId ? db.dynamicModules.get(moduleId) : undefined),
    [moduleId]
  );

  const lesson = mod?.lessons.find((l) => l.id === lessonId);
  const progressKey = mod && lesson ? `dyn:${mod.id}:${lesson.id}` : '';
  const progress = useLiveQuery(
    () => (progressKey ? db.lessonProgress.get(progressKey) : undefined),
    [progressKey]
  );

  const [regenerating, setRegenerating] = useState(false);
  const [regenError, setRegenError] = useState<string | null>(null);

  useEffect(() => {
    if (mod && lesson && progressKey) {
      markLessonOpened(progressKey, `${mod.title}: ${lesson.title}`);
    }
  }, [mod, lesson, progressKey]);

  if (!mod || !lesson) {
    return (
      <EmptyState
        icon={<Bookmark className="h-5 w-5" />}
        title="Dynamic lesson not found"
        description="Return to your Personal Learning Library to pick a saved module."
        action={
          <Link
            to="/learn?tab=library"
            className="inline-flex min-h-[40px] items-center rounded-full bg-[var(--btn-primary-bg)] px-4 text-xs font-medium text-[var(--btn-primary-text)]"
          >
            Back to Library
          </Link>
        }
      />
    );
  }

  const isCompleted = progress?.status === 'completed';
  const isBookmarked = progress?.bookmarked ?? false;
  const quizAnswers = progress?.quizAnswers ?? {};
  const attachedRefs = mod.references.filter(
    (r) => lesson.referenceIds.includes(r.id) || mod.references.length <= 2
  );

  const provenanceLabel =
    lesson.provenance === 'original_paper_claim'
      ? 'Paper-Grounded'
      : lesson.provenance === 'established_background'
      ? 'Established Background'
      : 'AI Explanation';

  const handleRegenerate = async () => {
    if (!isOnline || regenerating) return;
    setRegenerating(true);
    setRegenError(null);
    try {
      const raw = await regenerateDynamicLesson({
        moduleTitle: mod.title,
        lessonTitle: lesson.title,
        references: mod.references.filter((r) => r.verified),
      });
      const validRefIds = new Set(mod.references.map((r) => r.id));
      const idx = mod.lessons.findIndex((l) => l.id === lesson.id);
      const updatedLesson = sanitizeLesson(
        { ...raw, id: lesson.id },
        Math.max(0, idx),
        mod.id,
        validRefIds
      );
      if (!updatedLesson) {
        throw new Error('Regenerated lesson did not pass schema validation.');
      }
      const nextLessons = mod.lessons.map((l) =>
        l.id === lesson.id ? updatedLesson : l
      );
      await updateDynamicModuleMeta(mod.id, {
        lessons: nextLessons,
        contentVersion: mod.contentVersion + 1,
      });
    } catch (err) {
      setRegenError(
        err instanceof Error ? err.message : 'Unable to regenerate lesson.'
      );
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          to={`/learn/module/${mod.id}`}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Module
        </Link>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!isOnline || regenerating}
            onClick={handleRegenerate}
            title="Regenerate lesson"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-secondary)] disabled:opacity-45"
          >
            {regenerating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => toggleLessonBookmark(progressKey)}
            className={`inline-flex min-h-[38px] items-center gap-1 rounded-full border px-3 text-xs font-medium ${
              isBookmarked
                ? 'border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary-ink)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-primary)]'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-[var(--accent-primary)]' : ''}`} />
            {isBookmarked ? 'Saved' : 'Save'}
          </button>

          <button
            type="button"
            onClick={() =>
              openTutor({
                source: 'dynamic-lesson',
                lessonId: progressKey,
                moduleTitle: mod.title,
                title: lesson.title,
                summary: `${lesson.subtitle}\n\nTakeaways: ${lesson.keyTakeaways.join('; ')}`,
                referencesSummary: attachedRefs
                  .map((r) => `${r.title} (${r.verified ? 'verified' : 'unverified'})`)
                  .join('; '),
                learningProgressSummary: isCompleted
                  ? 'Learner completed this dynamic lesson.'
                  : 'Learner is currently studying this dynamic lesson.',
              })
            }
            className="inline-flex min-h-[38px] items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)]"
          >
            Ask AI
          </button>
        </div>
      </div>

      {regenError && (
        <div className="rounded-xl border border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] p-3 text-xs text-[var(--accent-danger)]">
          {regenError}
        </div>
      )}

      <header className="nl-card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={lesson.provenance === 'original_paper_claim' ? 'success' : 'accent'}>
            {provenanceLabel}
          </Badge>
          <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--text-muted)]">
            <Clock className="h-3.5 w-3.5" />
            {lesson.estimatedMinutes}m
          </span>
          {isCompleted && <Badge variant="success">Completed</Badge>}
        </div>

        <h1 className="mt-3 font-serif text-[26px] font-semibold leading-[1.22] tracking-[-0.02em] text-[var(--text-primary)]">
          {lesson.title}
        </h1>
        <p className="mt-1.5 text-xs font-medium text-[var(--text-secondary)]">{lesson.subtitle}</p>

        {lesson.keyTakeaways.length > 0 && (
          <div className="mt-4 rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
              Key Takeaways
            </div>
            <ul className="mt-2 space-y-1.5 text-xs text-[var(--text-prose)]">
              {lesson.keyTakeaways.map((k) => (
                <li key={k} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                  <span>{k}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </header>

      <article className="nl-card p-5 sm:p-6">
        <MarkdownRenderer content={lesson.content} />
      </article>

      {lesson.knowledgeChecks.length > 0 && (
        <section className="space-y-3.5">
          <h2 className="font-sans text-base font-semibold text-[var(--text-primary)]">
            Knowledge Checks
          </h2>
          {lesson.knowledgeChecks.map((kc, idx) => {
            const selected = quizAnswers[kc.id];
            const answered = selected !== undefined;
            const isCorrect = selected === kc.correctIndex;

            return (
              <div key={kc.id} className="nl-card p-4 sm:p-5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
                  Check {idx + 1} of {lesson.knowledgeChecks.length}
                </div>
                <p className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">{kc.question}</p>
                <div className="mt-3 space-y-2">
                  {kc.options.map((opt, optIdx) => {
                    const isPicked = selected === optIdx;
                    const isRight = optIdx === kc.correctIndex;
                    let cls =
                      'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-prose)] hover:border-[var(--text-primary)]';
                    if (answered) {
                      if (isRight) cls = 'border-[var(--accent-sage-border)] bg-[var(--accent-sage-soft)] text-[var(--accent-sage-ink)] font-medium';
                      else if (isPicked) cls = 'border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]';
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={async () => {
                          await saveKnowledgeCheckAnswer(progressKey, kc.id, optIdx);
                          if (optIdx !== kc.correctIndex) {
                            await enqueueReviewItem({
                              id: `dynkc-${mod.id}-${lesson.id}-${kc.id}`,
                              sourceType: 'knowledge_check',
                              refId: progressKey,
                              title: `${lesson.title}: Check`,
                              prompt: kc.question,
                              answerText: kc.options[kc.correctIndex] ?? '',
                              explanation: kc.explanation,
                              topicCategory: mod.topicCategory,
                              dueImmediately: true,
                            });
                          }
                        }}
                        className={`min-h-[44px] w-full rounded-xl border px-3.5 py-2.5 text-left text-xs ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {answered && (
                  <div
                    className={`mt-3 rounded-xl border p-3 text-xs ${
                      isCorrect
                        ? 'border-[var(--accent-sage-border)] bg-[var(--accent-sage-soft)] text-[var(--accent-sage-ink)]'
                        : 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber-ink)]'
                    }`}
                  >
                    <strong>{isCorrect ? 'Correct: ' : 'Explanation: '}</strong>
                    {kc.explanation}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {attachedRefs.length > 0 && (
        <section className="nl-card overflow-hidden">
          <div className="border-b border-[var(--border-divider)] px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Lesson References
          </div>
          <div className="divide-y divide-[var(--border-divider)]">
            {attachedRefs.map((ref) => (
              <div key={ref.id} className="flex items-center justify-between gap-2 px-4 py-3 text-xs text-[var(--text-primary)]">
                <span className="truncate">{ref.title}</span>
                {ref.verified ? (
                  <Badge variant="success">
                    <ShieldCheck className="h-3 w-3" /> Verified
                  </Badge>
                ) : (
                  <Badge variant="warning">Unverified</Badge>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <button
        type="button"
        onClick={() =>
          markLessonCompleted(progressKey, `${mod.title}: ${lesson.title}`, !isCompleted)
        }
        className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full text-xs font-medium transition ${
          isCompleted
            ? 'border border-[var(--accent-sage-border)] bg-[var(--accent-sage-soft)] text-[var(--accent-sage-ink)]'
            : 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]'
        }`}
      >
        <CheckCircle2 className="h-4 w-4" />
        {isCompleted ? 'Lesson Completed (Tap to Unmark)' : 'Mark Lesson as Complete'}
      </button>
    </div>
  );
}
