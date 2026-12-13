import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Target,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { EmptyState } from '../components/common/EmptyState';
import { findTopicById } from '../data/curriculum';
import { db } from '../db/database';
import { deleteDynamicModule, updateDynamicModuleMeta } from '../db/helpers';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useTutor } from '../hooks/useTutor';
import { retrieveResearchSources } from '../services/aiClient';
import type { ModuleReference } from '../types/dynamicModule';

export function DynamicModuleDetailPage() {
  const { moduleId = '' } = useParams();
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const { openTutor } = useTutor();

  const mod = useLiveQuery(
    () => (moduleId ? db.dynamicModules.get(moduleId) : undefined),
    [moduleId]
  );
  const progressRecords = useLiveQuery(() => db.lessonProgress.toArray(), [], []);
  const attempts = useLiveQuery(() => db.challengeAttempts.toArray(), [], []);

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCollection, setEditCollection] = useState('');
  const [refreshingRefs, setRefreshingRefs] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!mod) {
    return (
      <EmptyState
        icon={<BookOpen className="h-5 w-5" />}
        title="Module not found"
        description="Return to your Personal Learning Library to browse saved modules."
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

  const progressMap = new Map(progressRecords.map((p) => [p.lessonId, p]));
  const solvedIds = new Set(attempts.filter((a) => a.passed).map((a) => a.challengeId));

  const allExercises = [
    ...mod.codingChallenges,
    ...mod.conceptQuizzes,
    ...mod.mathExercises,
  ];

  const handleStartEdit = () => {
    setEditTitle(mod.title);
    setEditDesc(mod.description);
    setEditCollection(mod.collectionName);
    setEditing(true);
  };

  const handleSaveEdit = async () => {
    await updateDynamicModuleMeta(mod.id, {
      title: editTitle.trim() || mod.title,
      description: editDesc.trim() || mod.description,
      collectionName: editCollection.trim() || mod.collectionName,
    });
    setEditing(false);
  };

  const handleRefreshResearch = async () => {
    if (!isOnline || refreshingRefs) return;
    setRefreshingRefs(true);
    try {
      const res = await retrieveResearchSources({
        topic: mod.title,
        description: mod.description,
      });
      const existingUrls = new Set(
        mod.references.map((r) => (r.url || '').toLowerCase()).filter(Boolean)
      );
      const merged: ModuleReference[] = [...mod.references];
      for (const r of res.references) {
        if (!r.url || !existingUrls.has(r.url.toLowerCase())) {
          merged.push(r);
        }
      }
      await updateDynamicModuleMeta(mod.id, {
        references: merged,
        contentVersion: mod.contentVersion + 1,
      });
    } finally {
      setRefreshingRefs(false);
    }
  };

  const handleDelete = async () => {
    await deleteDynamicModule(mod.id);
    navigate('/learn?tab=library');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/learn?tab=library"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Library
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleStartEdit}
            aria-label="Edit module"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Edit3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              openTutor({
                source: 'dynamic-lesson',
                moduleTitle: mod.title,
                title: mod.title,
                summary: mod.description,
                referencesSummary: mod.references
                  .map((r) => `${r.title} (${r.verified ? 'verified' : 'unverified'})`)
                  .join('; '),
              })
            }
            className="inline-flex min-h-[38px] items-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            Ask AI
          </button>
        </div>
      </div>

      <header className="nl-card p-5 space-y-3.5">
        {editing ? (
          <div className="space-y-2.5 text-xs">
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-sm font-semibold text-[var(--text-primary)]"
            />
            <textarea
              rows={2}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-2.5 text-[var(--text-prose)]"
            />
            <input
              type="text"
              value={editCollection}
              onChange={(e) => setEditCollection(e.target.value)}
              placeholder="Collection"
              className="min-h-[38px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-[var(--text-primary)]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSaveEdit}
                className="min-h-[38px] flex-1 rounded-full bg-[var(--btn-primary-bg)] font-medium text-[var(--btn-primary-text)]"
              >
                Save Changes
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-[38px] rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 text-[var(--text-primary)]"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="accent">
                {mod.mode === 'deep_dive' ? 'Deep Dive' : 'Quick Learn'}
              </Badge>
              <Badge variant="default">{mod.collectionName}</Badge>
              <Badge variant="muted">v{mod.contentVersion}</Badge>
              <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--text-muted)]">
                <Clock className="h-3.5 w-3.5" />
                {mod.estimatedMinutes}m
              </span>
            </div>
            <h1 className="font-serif text-[26px] font-semibold leading-[1.22] tracking-[-0.02em] text-[var(--text-primary)]">
              {mod.title}
            </h1>
            <p className="text-xs font-medium leading-relaxed text-[var(--text-secondary)]">{mod.description}</p>
          </>
        )}

        {mod.learningObjectives.length > 0 && (
          <div className="rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] p-3.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
              Learning Objectives
            </div>
            <ul className="mt-1.5 space-y-1 text-xs text-[var(--text-prose)]">
              {mod.learningObjectives.map((obj) => (
                <li key={obj} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                  <span>{obj}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {(mod.prerequisites.length > 0 || mod.relatedCurriculumIds.length > 0) && (
          <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
            {mod.prerequisites.map((p) => (
              <Badge key={p} variant="muted">
                Prereq: {p}
              </Badge>
            ))}
            {mod.relatedCurriculumIds.map((lid) => {
              const topic = findTopicById(lid);
              if (!topic) return null;
              return (
                <Link
                  key={lid}
                  to={`/learn/${lid}`}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-sage-border)] bg-[var(--accent-sage-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-sage-ink)]"
                >
                  Linked: {topic.title}
                </Link>
              );
            })}
          </div>
        )}
      </header>

      {/* Lessons List */}
      <section className="nl-card overflow-hidden">
        <div className="border-b border-[var(--border-divider)] px-4 py-3.5">
          <h2 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
            Lessons ({mod.lessons.length})
          </h2>
        </div>
        <div className="divide-y divide-[var(--border-divider)]">
          {mod.lessons.map((lesson, idx) => {
            const pKey = `dyn:${mod.id}:${lesson.id}`;
            const rec = progressMap.get(pKey);
            const done = rec?.status === 'completed';
            const bookmarked = rec?.bookmarked ?? false;
            return (
              <Link
                key={lesson.id}
                to={`/learn/module/${mod.id}/lesson/${lesson.id}`}
                className="flex min-h-[60px] items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-[var(--bg-subtle)]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                      {idx + 1}. {lesson.title}
                    </span>
                    {done && <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-sage)]" />}
                    {bookmarked && (
                      <Bookmark className="h-3.5 w-3.5 shrink-0 fill-[var(--accent-primary)] text-[var(--accent-primary)]" />
                    )}
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-secondary)]">
                    {lesson.subtitle} · {lesson.estimatedMinutes}m
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Practice Exercises */}
      {allExercises.length > 0 && (
        <section className="nl-card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[var(--border-divider)] px-4 py-3.5">
            <Target className="h-4 w-4 text-[var(--accent-primary-ink)]" />
            <h2 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
              Practice &amp; Exercises ({allExercises.length})
            </h2>
          </div>
          <div className="divide-y divide-[var(--border-divider)]">
            {allExercises.map((ex) => {
              const solved = solvedIds.has(ex.id);
              return (
                <Link
                  key={ex.id}
                  to={`/practice/${ex.id}`}
                  className="flex min-h-[52px] items-center justify-between px-4 py-3.5 transition hover:bg-[var(--bg-subtle)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                      {ex.title}
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      {ex.category} · {ex.difficulty} · {ex.estimatedMinutes}m
                    </div>
                  </div>
                  {solved ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-sage)]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                  )}
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* References & Trust Provenance */}
      <section className="nl-card overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-divider)] px-4 py-3.5">
          <h2 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
            References ({mod.references.length})
          </h2>
          <button
            type="button"
            disabled={!isOnline || refreshingRefs}
            onClick={handleRefreshResearch}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 text-[11px] font-medium text-[var(--text-primary)] disabled:opacity-45"
          >
            <RefreshCw className={`h-3 w-3 ${refreshingRefs ? 'animate-spin' : ''}`} />
            Update Research
          </button>
        </div>

        {mod.references.length === 0 ? (
          <div className="m-4 rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-3 text-xs text-[var(--accent-amber-ink)]">
            No external references attached. Lessons are AI-generated background explanations.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-divider)]">
            {mod.references.map((ref) => (
              <div key={ref.id} className="px-4 py-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">{ref.title}</span>
                  {ref.verified ? (
                    <Badge variant="success">
                      <ShieldCheck className="h-3 w-3" />
                      Verified
                    </Badge>
                  ) : (
                    <Badge variant="warning">
                      <AlertTriangle className="h-3 w-3" />
                      Unverified
                    </Badge>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  {ref.authors.length > 0 ? ref.authors.join(', ') : ref.source}{' '}
                  {ref.year ? `(${ref.year})` : ''}
                </div>
                {ref.verified && ref.url && (
                  <a
                    href={ref.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary-ink)] hover:underline"
                  >
                    Open Source <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Personal Offline Notes */}
      <section className="nl-card p-4">
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Personal Notes (Saved Offline)
        </label>
        <textarea
          rows={3}
          value={mod.notes}
          onChange={(e) => updateDynamicModuleMeta(mod.id, { notes: e.target.value })}
          placeholder="Add personal insights, questions, or experiment results..."
          className="mt-2 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--text-primary)] focus:bg-[var(--bg-card)] focus:outline-none"
        />
      </section>

      {/* Delete Module */}
      <section className="pt-1">
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-full border border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] text-xs font-medium text-[var(--accent-danger)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Module
          </button>
        ) : (
          <div className="nl-card p-4 flex gap-2">
            <button
              type="button"
              onClick={handleDelete}
              className="min-h-[40px] flex-1 rounded-full bg-[var(--accent-danger)] text-xs font-medium text-white"
            >
              Confirm Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="min-h-[40px] flex-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] text-xs text-[var(--text-primary)]"
            >
              Cancel
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
