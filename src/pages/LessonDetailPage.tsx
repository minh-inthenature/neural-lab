import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Bookmark, CheckCircle2, Clock } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { MarkdownRenderer } from '../components/common/MarkdownRenderer';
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
  const lesson = getLessonById(lessonId);
  const { openTutor } = useTutor();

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
            className="inline-flex min-h-[40px] items-center rounded-full bg-[#191918] px-4 text-xs font-medium text-white"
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

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/learn"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#DCD7CD] bg-white px-3.5 text-xs font-medium text-[#191918] hover:bg-[#FAF8F4]"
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
                ? 'border-[#E9D3C7] bg-[#F8EFEA] text-[#9E472A]'
                : 'border-[#DCD7CD] bg-white text-[#191918] hover:bg-[#FAF8F4]'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-[#C86D51]' : ''}`} />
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
            className="inline-flex min-h-[38px] items-center rounded-full border border-[#DCD7CD] bg-white px-3.5 text-xs font-medium text-[#191918] hover:bg-[#FAF8F4]"
          >
            Ask AI
          </button>
        </div>
      </div>

      {/* Header Card */}
      <header className="nl-card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="accent">{lesson.difficulty}</Badge>
          <span className="inline-flex items-center gap-1 font-mono text-xs text-[#9C988E]">
            <Clock className="h-3.5 w-3.5" />
            {lesson.estimatedMinutes} min read
          </span>
          {isCompleted && <Badge variant="success">Completed</Badge>}
        </div>
        <h1 className="mt-3 font-serif text-[26px] font-medium leading-tight tracking-tight text-[#191918]">
          {lesson.title}
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[#68655E]">
          {lesson.subtitle}
        </p>

        {/* Key Takeaways */}
        <div className="mt-4 rounded-xl border border-[#EFECE6] bg-[#FAF8F4] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9E472A]">
            Key Takeaways
          </div>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#373530]">
            {lesson.keyTakeaways.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C86D51]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </header>

      {/* Main Lesson Markdown + KaTeX + SVG Diagrams */}
      <article className="nl-card p-5 sm:p-6">
        <MarkdownRenderer content={lesson.content} diagrams={lesson.diagrams} />
      </article>

      {/* Knowledge Checks */}
      <section className="space-y-3.5">
        <h2 className="font-serif text-lg font-medium text-[#191918]">
          Knowledge Checks
        </h2>
        {lesson.knowledgeChecks.map((kc, idx) => {
          const selected = quizAnswers[kc.id];
          const answered = selected !== undefined;
          const isCorrect = selected === kc.correctIndex;

          return (
            <div key={kc.id} className="nl-card p-4 sm:p-5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9E472A]">
                Check {idx + 1} of {lesson.knowledgeChecks.length}
              </div>
              <p className="mt-1.5 text-sm font-medium leading-snug text-[#191918]">
                {kc.question}
              </p>

              <div className="mt-3 space-y-2">
                {kc.options.map((opt, optIdx) => {
                  const isPicked = selected === optIdx;
                  const isRightOption = optIdx === kc.correctIndex;

                  let style =
                    'border-[#E6E2D8] bg-[#FAF8F4] text-[#373530] hover:border-[#191918]';
                  if (answered) {
                    if (isRightOption) {
                      style = 'border-[#D3E3D8] bg-[#EEF5F0] text-[#356343] font-medium';
                    } else if (isPicked) {
                      style = 'border-[#EBCBC9] bg-[#FBEFEF] text-[#9F3630]';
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
                      ? 'border-[#D3E3D8] bg-[#EEF5F0] text-[#356343]'
                      : 'border-[#EEDBB8] bg-[#FBF4E8] text-[#9A5B13]'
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
              ? 'border border-[#D3E3D8] bg-[#EEF5F0] text-[#356343]'
              : 'bg-[#191918] text-white hover:bg-[#2F2F2D]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4" />
          {isCompleted ? 'Lesson Completed (Tap to Unmark)' : 'Mark Lesson as Complete'}
        </button>
      </div>
    </div>
  );
}
