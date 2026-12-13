import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronRight, Clock, FolderPlus, Library, Search, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../common/Badge';
import { EmptyState } from '../common/EmptyState';
import { db } from '../../db/database';
import type { DynamicModule } from '../../types/dynamicModule';

interface LibraryViewProps {
  onOpenCreate: () => void;
}

export function LibraryView({ onOpenCreate }: LibraryViewProps) {
  const [search, setSearch] = useState('');
  const [collectionFilter, setCollectionFilter] = useState('All');

  const modules = useLiveQuery(
    () => db.dynamicModules.orderBy('updatedAt').reverse().toArray(),
    [],
    [] as DynamicModule[]
  );
  const progressRecords = useLiveQuery(() => db.lessonProgress.toArray(), [], []);
  const progressMap = new Map(progressRecords.map((p) => [p.lessonId, p]));

  const collections = [
    'All',
    ...Array.from(new Set(modules.map((m) => m.collectionName).filter(Boolean))),
  ];

  const q = search.trim().toLowerCase();
  const filtered = modules.filter((m) => {
    if (collectionFilter !== 'All' && m.collectionName !== collectionFilter) {
      return false;
    }
    if (q) {
      return (
        m.title.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.topicCategory.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="nl-card p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
            Personal Learning Library
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            Create AI-researched modules for any new paper or architecture and study offline.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCreate}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full bg-[var(--btn-primary-bg)] px-4 text-xs font-medium text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
        >
          <FolderPlus className="h-3.5 w-3.5" />
          Create
        </button>
      </div>

      {modules.length > 0 && (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your saved modules..."
              className="min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] pl-10 pr-4 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--text-primary)] focus:outline-none"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {collections.map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => setCollectionFilter(col)}
                className={`min-h-[34px] shrink-0 rounded-full border px-3 text-xs font-medium ${
                  collectionFilter === col
                    ? 'border-[var(--text-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                }`}
              >
                {col}
              </button>
            ))}
          </div>
        </>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Library className="h-5 w-5" />}
          title="No custom modules saved yet"
          description="Tap Create to generate a Quick Learn or Deep Dive module on Masked Autoencoders, DINOv2, Token Merging, or any research topic."
          action={
            <button
              type="button"
              onClick={onOpenCreate}
              className="inline-flex min-h-[40px] items-center rounded-full bg-[var(--btn-primary-bg)] px-4 text-xs font-medium text-[var(--btn-primary-text)]"
            >
              Create Learning Module
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((mod) => {
            const doneCount = mod.lessons.filter(
              (l) => progressMap.get(`dyn:${mod.id}:${l.id}`)?.status === 'completed'
            ).length;
            const totalLessons = mod.lessons.length;
            const totalExercises =
              mod.codingChallenges.length +
              mod.conceptQuizzes.length +
              mod.mathExercises.length;

            return (
              <Link
                key={mod.id}
                to={`/learn/module/${mod.id}`}
                className="nl-card block p-4 transition hover:border-[var(--border-strong)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="accent">
                      {mod.mode === 'deep_dive' ? 'Deep Dive' : 'Quick Learn'}
                    </Badge>
                    <Badge variant="default">{mod.collectionName}</Badge>
                    {mod.validationReport.verifiedSourcesCount > 0 && (
                      <Badge variant="success">
                        <ShieldCheck className="h-3 w-3" />
                        {mod.validationReport.verifiedSourcesCount} verified
                      </Badge>
                    )}
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                </div>

                <h3 className="mt-2.5 font-sans text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
                  {mod.title}
                </h3>
                <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                  {mod.description}
                </p>

                <div className="mt-3 flex items-center justify-between font-mono text-[11px] text-[var(--text-muted)]">
                  <span>
                    {doneCount}/{totalLessons} lessons · {totalExercises} exercises
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {mod.estimatedMinutes}m · Offline
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
