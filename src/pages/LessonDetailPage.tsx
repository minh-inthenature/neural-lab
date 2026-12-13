import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Bookmark, CheckCircle2, Clock } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { MarkdownRenderer, type LessonReadingMode } from '../components/common/MarkdownRenderer';
import { ComponentExplainView } from '../components/learn/ComponentExplainView';
import { getArchitectureBlock } from '../data/architectures';
import { findModuleById } from '../data/curriculum';
import { getLessonById } from '../data/lessons';
import { LESSON_TO_CATEGORY } from '../data/topicMapping';
import { db } from '../db/database';
import {
  markLessonCompleted,
  markLessonOpened,
  saveKnowledgeCheckAnswer,
  toggleLessonBookmark,
} from '../db/helpers';
import { useTutor } from '../hooks/useTutor';
import { enqueueReviewItem } from '../services/spacedRepetition';

export function LessonDetailPage() {
  const { lessonId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [readingMode, setReadingMode] = useState<LessonReadingMode>('full');
  const lesson = getLessonById(lessonId);
  const { openTutor } = useTutor();

  const archParam = searchParams.get('arch');
  const blockParam = searchParams.get('block');
  const activeComponent =
    archParam && blockParam ? getArchitectureBlock(archParam, blockParam) : undefined;

  const progress = useLiveQuery(
    () => (lessonId ? db.lessonProgress.get(lessonId) : undefined),
    [lessonId]
  );

  useEffect(() => {
    if (lesson) {
      markLessonOpened(lesson.id, lesson.title);
    }
  }, [lesson]);

  if (!lesson) {
    return (
      <EmptyState
        icon={<Bookmark className="h-5 w-5" />}
        title="Lesson not found"
        description="This lesson may not be available offline yet."
        action={
          <Link
            to="/learn"
            className="inline-flex min-h-[40px] items-center rounded-full bg-[var(--btn-primary-bg)] px-4 text-xs font-medium text-[var(--btn-primary-text)]"
          >
            Back to Curriculum
          </Link>
        }
      />
    );
  }

  const isCompleted = progress?.status === 'completed';
  const isBookmarked = progress?.bookmarked ?? false;
  const quizAnswers = progress?.quizAnswers ?? {};

  const openArchBlock = (archId: string, blockId: string) => {
    setSearchParams({ arch: archId, block: blockId });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeArchBlock = () => {
    setSearchParams({});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (activeComponent) {
    return (
      <ComponentExplainView
        blueprint={activeComponent.blueprint}
        activeBlockId={activeComponent.block.id}
        onSelectBlock={(nextBlockId) =>
          openArchBlock(activeComponent.blueprint.id, nextBlockId)
        }
        onBack={closeArchBlock}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/learn"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Curriculum
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleLessonBookmark(lesson.id)}
            aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark lesson'}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition ${
              isBookmarked
                ? 'border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary-ink)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-[var(--accent-primary)]' : ''}`} />
            {isBookmarked ? 'Saved' : 'Save'}
          </button>

          <button
            type="button"
            onClick={() =>
              openTutor({
                source: 'lesson',
                lessonId: lesson.id,
                moduleTitle: findModuleById(lesson.moduleId)?.title,
                title: lesson.title,
                summary: lesson.summary,
              })
            }
            className="inline-flex min-h-[38px] items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            Ask AI
          </button>
        </div>
      </div>

      {/* Header Card */}
      <header className="nl-card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="accent">{lesson.difficulty}</Badge>
          <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--text-muted)]">
            <Clock className="h-3.5 w-3.5" />
            {lesson.estimatedMinutes} min read
          </span>
          {isCompleted && <Badge variant="success">Completed</Badge>}
        </div>
        <h1 className="mt-3 font-serif text-[26px] font-semibold leading-[1.22] tracking-[-0.02em] text-[var(--text-primary)]">
          {lesson.title}
        </h1>
        <p className="mt-1.5 text-xs font-medium leading-relaxed text-[var(--text-secondary)]">
          {lesson.subtitle}
        </p>

        {/* Key Takeaways */}
        <div className="mt-4 rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
            Key Takeaways
          </div>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--text-prose)]">
            {lesson.keyTakeaways.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </header>

      {/* Reading Depth Toggle + Main Lesson Markdown + KaTeX + Interactive Diagrams */}
      <article className="nl-card p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-divider)] pb-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Reading Depth
          </span>
          <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5">
            <button
              type="button"
              onClick={() => setReadingMode('intuition')}
              className={`min-h-[30px] rounded-full px-3 text-[11px] font-medium transition-colors ${
                readingMode === 'intuition'
                  ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Intuition &amp; Flow
            </button>
            <button
              type="button"
              onClick={() => setReadingMode('full')}
              className={`min-h-[30px] rounded-full px-3 text-[11px] font-medium transition-colors ${
                readingMode === 'full'
                  ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Full Research Depth
            </button>
          </div>
        </div>

        <MarkdownRenderer
          content={lesson.content}
          diagrams={lesson.diagrams}
          readingMode={readingMode}
          onSelectArchBlock={openArchBlock}
        />
      </article>

      {/* Knowledge Checks */}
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
              <p className="mt-1.5 text-sm font-medium leading-snug text-[var(--text-primary)]">
                {kc.question}
              </p>

              <div className="mt-3 space-y-2">
                {kc.options.map((opt, optIdx) => {
                  const isPicked = selected === optIdx;
                  const isRightOption = optIdx === kc.correctIndex;

                  let style =
                    'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-prose)] hover:border-[var(--text-primary)]';
                  if (answered) {
                    if (isRightOption) {
                      style = 'border-[var(--accent-sage-border)] bg-[var(--accent-sage-soft)] text-[var(--accent-sage-ink)] font-medium';
                    } else if (isPicked) {
                      style = 'border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] text-[var(--accent-danger)]';
                    }
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={async () => {
                        await saveKnowledgeCheckAnswer(lesson.id, kc.id, optIdx);
                        if (optIdx !== kc.correctIndex) {
                          await enqueueReviewItem({
                            id: `kc-${lesson.id}-${kc.id}`,
                            sourceType: 'knowledge_check',
                            refId: lesson.id,
                            title: `${lesson.title}: Knowledge Check`,
                            prompt: kc.question,
                            answerText: kc.options[kc.correctIndex] ?? '',
                            explanation: kc.explanation,
                            topicCategory: LESSON_TO_CATEGORY[lesson.id] ?? 'Neural Networks',
                            dueImmediately: true,
                          });
                        }
                      }}
                      className={`min-h-[44px] w-full rounded-xl border px-3.5 py-2.5 text-left text-xs leading-relaxed transition ${style}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              {answered && (
                <div
                  className={`mt-3 rounded-xl border p-3 text-xs leading-relaxed ${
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

      {/* Complete Lesson CTA */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => markLessonCompleted(lesson.id, lesson.title, !isCompleted)}
          className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full text-xs font-medium transition active:scale-[0.99] ${
            isCompleted
              ? 'border border-[var(--accent-sage-border)] bg-[var(--accent-sage-soft)] text-[var(--accent-sage-ink)]'
              : 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          {isCompleted ? 'Lesson Completed (Tap to Unmark)' : 'Mark Lesson as Complete'}
        </button>
      </div>
    </div>
  );
}
