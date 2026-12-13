import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FolderPlus,
  Search,
  X,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { CreateModuleModal } from '../components/learn/CreateModuleModal';
import { KnowledgeGraphView } from '../components/learn/KnowledgeGraphView';
import { LibraryView } from '../components/learn/LibraryView';
import { PaperCompanionView } from '../components/learn/PaperCompanionView';
import { VisualLabsView } from '../components/learn/visualizations/VisualLabsView';
import { CURRICULUM_MODULES } from '../data/curriculum';
import { db } from '../db/database';
import { useTutor } from '../hooks/useTutor';
import { computeTopicMastery } from '../services/adaptiveEngine';
import type { TopicSummary } from '../types/curriculum';
import type { DynamicModule } from '../types/dynamicModule';

type FilterTab = 'all' | 'available' | 'bookmarked' | 'completed';
type LearnSection = 'curriculum' | 'library' | 'graph' | 'visuals' | 'papers';

export function LearnPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSection = (searchParams.get('tab') as LearnSection) || 'curriculum';
  const [section, setSection] = useState<LearnSection>(
    ['curriculum', 'library', 'graph', 'visuals', 'papers'].includes(initialSection)
      ? initialSection
      : 'curriculum'
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [createInitialTopic, setCreateInitialTopic] = useState<string | undefined>(undefined);
  const [createInitialParentNodeId, setCreateInitialParentNodeId] = useState<string | undefined>(
    undefined
  );
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterTab>('all');
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(CURRICULUM_MODULES.map((m) => [m.id, true]))
  );
  const [previewTopic, setPreviewTopic] = useState<TopicSummary | null>(null);
  const { openTutor } = useTutor();

  useEffect(() => {
    const paramTab = searchParams.get('tab') as LearnSection | null;
    if (
      paramTab &&
      ['curriculum', 'library', 'graph', 'visuals', 'papers'].includes(paramTab)
    ) {
      setSection(paramTab);
    }
  }, [searchParams]);

  const progressRecords = useLiveQuery(() => db.lessonProgress.toArray(), [], []);
  const attempts = useLiveQuery(() => db.challengeAttempts.toArray(), [], []);
  const reviewItems = useLiveQuery(() => db.reviewItems.toArray(), [], []);
  const dynamicModules = useLiveQuery(
    () => db.dynamicModules.orderBy('updatedAt').reverse().toArray(),
    [],
    [] as DynamicModule[]
  );
  const mastery = computeTopicMastery(progressRecords, attempts, reviewItems);
  const progressMap = new Map(progressRecords.map((r) => [r.lessonId, r]));

  const switchSection = (next: LearnSection) => {
    setSection(next);
    setSearchParams(next === 'curriculum' ? {} : { tab: next }, { replace: true });
  };

  const toggleModule = (id: string) => {
    setExpandedModules((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const query = search.trim().toLowerCase();

  const filteredModules = CURRICULUM_MODULES.map((mod) => {
    const topics = mod.topics.filter((t) => {
      const rec = progressMap.get(t.id);
      if (filter === 'available' && !t.hasFullLesson) return false;
      if (filter === 'bookmarked' && !rec?.bookmarked) return false;
      if (filter === 'completed' && rec?.status !== 'completed') return false;
      if (query) {
        return (
          t.title.toLowerCase().includes(query) ||
          t.shortDescription.toLowerCase().includes(query) ||
          mod.title.toLowerCase().includes(query)
        );
      }
      return true;
    });
    return { ...mod, topics };
  }).filter((m) => m.topics.length > 0);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-[28px] font-semibold leading-[1.22] tracking-[-0.02em] text-[var(--text-primary)]">
            Learn &amp; Explore
          </h1>
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
            Curriculum, personal AI library, knowledge map, visuals, and papers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full bg-[var(--btn-primary-bg)] px-3.5 text-xs font-medium text-[var(--btn-primary-text)] transition hover:bg-[var(--btn-primary-hover)]"
        >
          <FolderPlus className="h-3.5 w-3.5" />
          Create
        </button>
      </div>

      {/* Sub-view Segmented Bar */}
      <div className="grid grid-cols-5 gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-1">
        {(
          [
            ['curriculum', 'Core'],
            ['library', 'Library'],
            ['graph', 'Graph'],
            ['visuals', 'Visuals'],
            ['papers', 'Papers'],
          ] as Array<[LearnSection, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => switchSection(key)}
            className={`min-h-[34px] rounded-full px-1 text-[11px] font-medium transition ${
              section === key
                ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {section === 'library' && (
        <LibraryView onOpenCreate={() => setCreateOpen(true)} />
      )}
      {section === 'graph' && (
        <KnowledgeGraphView
          mastery={mastery}
          dynamicModules={dynamicModules}
          onGenerateTopic={(topicTitle, parentNodeId) => {
            setCreateInitialTopic(topicTitle);
            setCreateInitialParentNodeId(parentNodeId);
            setCreateOpen(true);
          }}
        />
      )}
      {section === 'visuals' && <VisualLabsView />}
      {section === 'papers' && <PaperCompanionView />}

      <CreateModuleModal
        open={createOpen}
        initialTopic={createInitialTopic}
        initialParentNodeId={createInitialParentNodeId}
        onClose={() => {
          setCreateOpen(false);
          setCreateInitialTopic(undefined);
          setCreateInitialParentNodeId(undefined);
        }}
        onSaved={(moduleId) => navigate(`/learn/module/${moduleId}`)}
      />

      {section === 'curriculum' && (
        <>
          {/* Search */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search topics (e.g. Backpropagation, CNN, Attention)"
              className="min-h-[44px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--text-primary)] focus:outline-none"
            />
          </div>

          {/* Filter Pills */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {(
              [
                ['all', 'All Topics'],
                ['available', 'Full Lessons'],
                ['bookmarked', 'Bookmarked'],
                ['completed', 'Completed'],
              ] as Array<[FilterTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`min-h-[34px] shrink-0 rounded-full border px-3.5 text-xs font-medium transition ${
                  filter === key
                    ? 'border-[var(--text-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Modules List */}
          {filteredModules.length === 0 ? (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="No matching topics"
              description="Try clearing your search or switching the topic filter."
            />
          ) : (
            <div className="space-y-4">
              {filteredModules.map((mod) => {
                const isOpen = expandedModules[mod.id] ?? true;
                const completedCount = mod.topics.filter(
                  (t) => progressMap.get(t.id)?.status === 'completed'
                ).length;

                return (
                  <div key={mod.id} className="nl-card overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleModule(mod.id)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-[var(--bg-subtle)]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
                            {mod.accentLabel}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--text-muted)]">
                            {completedCount}/{mod.topics.length} done
                          </span>
                        </div>
                        <h2 className="mt-0.5 font-sans text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
                          {mod.title}
                        </h2>
                      </div>
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="divide-y divide-[var(--border-divider)] border-t border-[var(--border-divider)]">
                        {mod.topics.map((topic) => {
                          const rec = progressMap.get(topic.id);
                          const isCompleted = rec?.status === 'completed';
                          const isBookmarked = rec?.bookmarked ?? false;

                          if (topic.hasFullLesson) {
                            return (
                              <Link
                                key={topic.id}
                                to={`/learn/${topic.id}`}
                                className="flex min-h-[60px] items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-[var(--bg-subtle)]"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                                      {topic.title}
                                    </span>
                                    {isCompleted && (
                                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-sage)]" />
                                    )}
                                    {isBookmarked && (
                                      <Bookmark className="h-3.5 w-3.5 shrink-0 fill-[var(--accent-primary)] text-[var(--accent-primary)]" />
                                    )}
                                  </div>
                                  <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-secondary)]">
                                    {topic.shortDescription}
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  <Badge variant="accent">Lesson</Badge>
                                  <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                                </div>
                              </Link>
                            );
                          }

                          return (
                            <button
                              key={topic.id}
                              type="button"
                              onClick={() => setPreviewTopic(topic)}
                              className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-[var(--bg-subtle)]"
                            >
                              <div className="min-w-0">
                                <span className="truncate text-sm font-medium text-[var(--text-secondary)]">
                                  {topic.title}
                                </span>
                                <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-muted)]">
                                  {topic.shortDescription}
                                </p>
                              </div>
                              <Badge variant="muted">
                                Roadmap
                              </Badge>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Roadmap Topic Preview Sheet */}
          {previewTopic && (
            <div
              className="fixed inset-0 z-40 flex items-end justify-center bg-[var(--bg-overlay)] p-0 backdrop-blur-xs sm:items-center sm:p-4"
              role="dialog"
              aria-modal="true"
            >
              <div className="w-full max-w-md rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl sm:rounded-2xl">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Badge variant="muted">Curriculum Roadmap</Badge>
                    <h3 className="mt-2 font-sans text-lg font-semibold leading-snug text-[var(--text-primary)]">
                      {previewTopic.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewTopic(null)}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-[var(--text-prose)]">
                  {previewTopic.shortDescription}
                </p>

                <div className="mt-4 flex flex-wrap gap-2 text-xs text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1">
                    <Clock className="h-3.5 w-3.5" />
                    Est. {previewTopic.estimatedMinutes}m
                  </span>
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1">
                    {previewTopic.difficulty}
                  </span>
                </div>

                {previewTopic.prerequisites.length > 0 && (
                  <div className="mt-3 text-xs text-[var(--text-secondary)]">
                    Recommended prerequisites:{' '}
                    <span className="font-medium text-[var(--text-primary)]">
                      {previewTopic.prerequisites.join(', ')}
                    </span>
                  </div>
                )}

                <p className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                  Full interactive lesson content for this roadmap topic is queued, or you can generate a custom module now or study it with AI Tutor.
                </p>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const title = previewTopic.title;
                      const summary = previewTopic.shortDescription;
                      setPreviewTopic(null);
                      openTutor(
                        { source: 'lesson', title, summary },
                        `Teach me the core intuition and key formulas for ${title}.`
                      );
                    }}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-[var(--btn-primary-bg)] px-4 text-xs font-medium text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
                  >
                    Study with AI Tutor
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTopic(null)}
                    className="min-h-[44px] rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--text-primary)]"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
