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
            className="inline-flex min-h-[40px] items-center rounded-full bg-[#191918] px-4 text-xs font-medium text-white"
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
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#DCD7CD] bg-white px-3.5 text-xs font-medium text-[#191918] hover:bg-[#FAF8F4]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Library
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleStartEdit}
            aria-label="Edit module"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#DCD7CD] bg-white text-[#68655E] hover:text-[#191918]"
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
            className="inline-flex min-h-[38px] items-center rounded-full border border-[#DCD7CD] bg-white px-3.5 text-xs font-medium text-[#191918] hover:bg-[#FAF8F4]"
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
              className="min-h-[40px] w-full rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] px-3 text-sm font-semibold text-[#191918]"
            />
            <textarea
              rows={2}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className="w-full rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] p-2.5 text-[#373530]"
            />
            <input
              type="text"
              value={editCollection}
              onChange={(e) => setEditCollection(e.target.value)}
              placeholder="Collection"
              className="min-h-[38px] w-full rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] px-3 text-[#191918]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleSaveEdit}
                className="min-h-[38px] flex-1 rounded-full bg-[#191918] font-medium text-white"
              >
                Save Changes
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-[38px] rounded-full border border-[#DCD7CD] bg-white px-4 text-[#191918]"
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
              <span className="inline-flex items-center gap-1 font-mono text-xs text-[#9C988E]">
                <Clock className="h-3.5 w-3.5" />
                {mod.estimatedMinutes}m
              </span>
            </div>
            <h1 className="font-serif text-[26px] font-medium leading-tight tracking-tight text-[#191918]">
              {mod.title}
            </h1>
            <p className="text-xs leading-relaxed text-[#68655E]">{mod.description}</p>
          </>
        )}

        {mod.learningObjectives.length > 0 && (
          <div className="rounded-xl border border-[#EFECE6] bg-[#FAF8F4] p-3.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9E472A]">
              Learning Objectives
            </div>
            <ul className="mt-1.5 space-y-1 text-xs text-[#373530]">
              {mod.learningObjectives.map((obj) => (
                <li key={obj} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C86D51]" />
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
                  className="inline-flex items-center gap-1 rounded-full border border-[#D3E3D8] bg-[#EEF5F0] px-2.5 py-0.5 text-[11px] font-medium text-[#356343]"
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
        <div className="border-b border-[#EFECE6] px-4 py-3.5">
          <h2 className="font-serif text-base font-medium text-[#191918]">
            Lessons ({mod.lessons.length})
          </h2>
        </div>
        <div className="divide-y divide-[#EFECE6]">
          {mod.lessons.map((lesson, idx) => {
            const pKey = `dyn:${mod.id}:${lesson.id}`;
            const rec = progressMap.get(pKey);
            const done = rec?.status === 'completed';
            const bookmarked = rec?.bookmarked ?? false;
            return (
              <Link
                key={lesson.id}
                to={`/learn/module/${mod.id}/lesson/${lesson.id}`}
                className="flex min-h-[60px] items-center justify-between gap-3 px-4 py-3.5 transition hover:bg-[#FAF9F6]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-[#191918]">
                      {idx + 1}. {lesson.title}
                    </span>
                    {done && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4A7C59]" />}
                    {bookmarked && (
                      <Bookmark className="h-3.5 w-3.5 shrink-0 fill-[#C86D51] text-[#C86D51]" />
                    )}
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-xs text-[#68655E]">
                    {lesson.subtitle} · {lesson.estimatedMinutes}m
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#9C988E]" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* Practice Exercises */}
      {allExercises.length > 0 && (
        <section className="nl-card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[#EFECE6] px-4 py-3.5">
            <Target className="h-4 w-4 text-[#9E472A]" />
            <h2 className="font-serif text-base font-medium text-[#191918]">
              Practice &amp; Exercises ({allExercises.length})
            </h2>
          </div>
          <div className="divide-y divide-[#EFECE6]">
            {allExercises.map((ex) => {
              const solved = solvedIds.has(ex.id);
              return (
                <Link
                  key={ex.id}
                  to={`/practice/${ex.id}`}
                  className="flex min-h-[52px] items-center justify-between px-4 py-3.5 transition hover:bg-[#FAF9F6]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[#191918]">
                      {ex.title}
                    </div>
                    <div className="text-[11px] text-[#68655E]">
                      {ex.category} · {ex.difficulty} · {ex.estimatedMinutes}m
                    </div>
                  </div>
                  {solved ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4A7C59]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#9C988E]" />
                  )}
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* References & Trust Provenance */}
      <section className="nl-card overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-[#EFECE6] px-4 py-3.5">
          <h2 className="font-serif text-base font-medium text-[#191918]">
            References ({mod.references.length})
          </h2>
          <button
            type="button"
            disabled={!isOnline || refreshingRefs}
            onClick={handleRefreshResearch}
            className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#DCD7CD] bg-white px-3 text-[11px] font-medium text-[#191918] disabled:opacity-45"
          >
            <RefreshCw className={`h-3 w-3 ${refreshingRefs ? 'animate-spin' : ''}`} />
            Update Research
          </button>
        </div>

        {mod.references.length === 0 ? (
          <div className="m-4 rounded-xl border border-[#EEDBB8] bg-[#FBF4E8] p-3 text-xs text-[#9A5B13]">
            No external references attached. Lessons are AI-generated background explanations.
          </div>
        ) : (
          <div className="divide-y divide-[#EFECE6]">
            {mod.references.map((ref) => (
              <div key={ref.id} className="px-4 py-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-[#191918]">{ref.title}</span>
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
                <div className="mt-1 text-[11px] text-[#68655E]">
                  {ref.authors.length > 0 ? ref.authors.join(', ') : ref.source}{' '}
                  {ref.year ? `(${ref.year})` : ''}
                </div>
                {ref.verified && ref.url && (
                  <a
                    href={ref.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#9E472A] hover:underline"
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
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#68655E]">
          Personal Notes (Saved Offline)
        </label>
        <textarea
          rows={3}
          value={mod.notes}
          onChange={(e) => updateDynamicModuleMeta(mod.id, { notes: e.target.value })}
          placeholder="Add personal insights, questions, or experiment results..."
          className="mt-2 w-full rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] p-3 text-xs text-[#191918] placeholder-[#9C988E] focus:border-[#191918] focus:bg-white focus:outline-none"
        />
      </section>

      {/* Delete Module */}
      <section className="pt-1">
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-full border border-[#EBCBC9] bg-[#FBEFEF] text-xs font-medium text-[#9F3630]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Module
          </button>
        ) : (
          <div className="nl-card p-4 flex gap-2">
            <button
              type="button"
              onClick={handleDelete}
              className="min-h-[40px] flex-1 rounded-full bg-[#9F3630] text-xs font-medium text-white"
            >
              Confirm Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="min-h-[40px] flex-1 rounded-full border border-[#DCD7CD] bg-white text-xs text-[#191918]"
            >
              Cancel
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
