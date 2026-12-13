import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { KNOWLEDGE_NODES } from '../../data/knowledgeGraph';
import { Badge } from '../common/Badge';
import { recordActivity, saveDynamicModule } from '../../db/helpers';
import { useAIConfig } from '../../hooks/useAIConfig';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import {
  createDynamicModule,
  fetchAIHealth,
  retrieveResearchSources,
  type ResearchRetrievalResponse,
} from '../../services/aiClient';
import {
  validateAndSanitizeModule,
  validateModuleCodingChallenges,
} from '../../services/moduleValidator';
import { pythonRuntime } from '../../services/python/pyodideRuntime';
import type { AIHealthStatus } from '../../types/ai';
import type { DifficultyLevel } from '../../types/curriculum';
import type { DynamicModule, GenerationMode } from '../../types/dynamicModule';
import { AIConfigPanel } from '../ai/AIConfigPanel';

interface CreateModuleModalProps {
  open: boolean;
  onClose: () => void;
  onSaved?: (moduleId: string) => void;
  initialTopic?: string;
  initialParentNodeId?: string;
}

export function CreateModuleModal({
  open,
  onClose,
  onSaved,
  initialTopic,
  initialParentNodeId,
}: CreateModuleModalProps) {
  const isOnline = useOnlineStatus();
  const { config: userConfig } = useAIConfig();
  const [health, setHealth] = useState<AIHealthStatus | null>(null);
  const [showConfigSheet, setShowConfigSheet] = useState(false);

  const [topic, setTopic] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [mode, setMode] = useState<GenerationMode>('quick_learn');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Intermediate');
  const [collectionName, setCollectionName] = useState('');
  const [parentNodeId, setParentNodeId] = useState('');

  const [research, setResearch] = useState<ResearchRetrievalResponse | null>(null);
  const [retrieving, setRetrieving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [stepLabel, setStepLabel] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [previewModule, setPreviewModule] = useState<DynamicModule | null>(null);
  const [editableTitle, setEditableTitle] = useState('');
  const [editableCollection, setEditableCollection] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialTopic) {
      setTopic(initialTopic);
      setResearch(null);
    }
    if (initialParentNodeId) {
      setParentNodeId(initialParentNodeId);
    }
    if (isOnline) {
      fetchAIHealth().then(setHealth);
    }
  }, [open, isOnline, initialTopic, initialParentNodeId]);

  if (!open) return null;

  const unconfigured =
    isOnline && !userConfig?.apiKey && health !== null && !health.aiConfigured;

  const handleRetrieveOnly = async () => {
    if (!topic.trim() || !isOnline || retrieving) return;
    setRetrieving(true);
    setErrorMsg(null);
    try {
      const res = await retrieveResearchSources({
        topic: topic.trim(),
        url: url.trim() || undefined,
        description: description.trim() || undefined,
      });
      setResearch(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Research retrieval failed.');
    } finally {
      setRetrieving(false);
    }
  };

  const handleGeneratePreview = async () => {
    if (!topic.trim() || !isOnline || generating) return;
    setGenerating(true);
    setErrorMsg(null);
    setPreviewModule(null);

    try {
      let currentResearch = research;
      if (!currentResearch) {
        setStepLabel('1/3 Retrieving arXiv, Semantic Scholar & URL references...');
        currentResearch = await retrieveResearchSources({
          topic: topic.trim(),
          url: url.trim() || undefined,
          description: description.trim() || undefined,
        });
        setResearch(currentResearch);
      }

      setStepLabel('2/3 Generating structured curriculum via AI...');
      const { rawModule, research: usedResearch } = await createDynamicModule({
        topic: topic.trim(),
        url: url.trim() || undefined,
        description: description.trim() || undefined,
        mode,
        difficulty,
        collectionName: collectionName.trim() || undefined,
        retrievedResearch: currentResearch,
      });

      setStepLabel('3/3 Validating JSON schema & testing coding exercises in Pyodide...');
      const sanitized = validateAndSanitizeModule({
        raw: rawModule,
        verifiedReferences: usedResearch.references,
        mode,
        topicClassification: usedResearch.classification,
        collectionName: collectionName.trim() || undefined,
        parentNodeId: parentNodeId || undefined,
      });

      const validated = await validateModuleCodingChallenges(sanitized, (code, tests) =>
        pythonRuntime.runTests(code, tests)
      );

      setPreviewModule(validated);
      setEditableTitle(validated.title);
      setEditableCollection(validated.collectionName);
      setStepLabel(null);
    } catch (err) {
      setStepLabel(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate learning module.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!previewModule) return;
    const finalMod: DynamicModule = {
      ...previewModule,
      title: editableTitle.trim() || previewModule.title,
      collectionName: editableCollection.trim() || previewModule.collectionName,
    };
    await saveDynamicModule(finalMod);
    await recordActivity('lesson', finalMod.id, `Created module: ${finalMod.title}`);
    setPreviewModule(null);
    setResearch(null);
    setTopic('');
    setUrl('');
    setDescription('');
    onSaved?.(finalMod.id);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[var(--bg-overlay)] backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create Learning Module"
    >
      <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl sm:rounded-2xl space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <Badge variant="accent">Dynamic Curriculum</Badge>
            <h2 className="mt-1.5 font-serif text-xl font-semibold leading-[1.22] tracking-[-0.02em] text-[var(--text-primary)]">
              Create Learning Module
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Introduce any paper, architecture, or concept with source retrieval &amp; validation.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Create Learning Module"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!isOnline && (
          <div className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-3 text-xs text-[var(--accent-amber-ink)]">
            Generating new modules requires an internet connection. Previously saved modules remain accessible offline in your Library.
          </div>
        )}

        {unconfigured && !showConfigSheet && (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 text-xs space-y-2.5">
            <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
              AI API Key Not Configured
            </div>
            <p className="text-[var(--text-secondary)]">
              Paste your Gemini, OpenAI, or OpenAI-compatible key to generate and validate custom modules.
            </p>
            <button
              type="button"
              onClick={() => setShowConfigSheet(true)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[var(--btn-primary-bg)] px-4 text-xs font-medium text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Configure API Key
            </button>
          </div>
        )}

        {showConfigSheet && (
          <AIConfigPanel
            variant="inline"
            serverHealth={health}
            onSaved={() => {
              setShowConfigSheet(false);
              setErrorMsg(null);
              if (isOnline) {
                fetchAIHealth().then(setHealth);
              }
            }}
            onCleared={() => {
              if (isOnline) {
                fetchAIHealth().then(setHealth);
              }
            }}
            onClose={() => setShowConfigSheet(false)}
          />
        )}

        {!previewModule ? (
          <>
            <div className="space-y-3 text-xs">
              <label className="block">
                <span className="font-medium text-[var(--text-primary)]">
                  Topic, Paper Title, or Architecture *
                </span>
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => {
                    setTopic(e.target.value);
                    setResearch(null);
                  }}
                  placeholder="e.g. Masked Autoencoders (MAE), DINOv2, Token Merging"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--text-primary)] focus:bg-[var(--bg-card)] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="font-medium text-[var(--text-primary)]">
                  Public Research URL (Optional)
                </span>
                <input
                  type="url"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    setResearch(null);
                  }}
                  placeholder="https://arxiv.org/abs/2111.06377"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--text-primary)] focus:bg-[var(--bg-card)] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="font-medium text-[var(--text-primary)]">
                  What do you want to focus on? (Optional)
                </span>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Pretraining objective, asymmetric encoder-decoder, and comparison with ViT."
                  className="mt-1 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-2.5 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--text-primary)] focus:bg-[var(--bg-card)] focus:outline-none"
                />
              </label>

              <div>
                <span className="font-medium text-[var(--text-primary)]">Generation Depth</span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setMode('quick_learn')}
                    className={`rounded-xl border p-3 text-left transition ${
                      mode === 'quick_learn'
                        ? 'border-[var(--text-primary)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <div className="font-semibold">Quick Learn</div>
                    <div className="mt-0.5 text-[11px] opacity-80">
                      3–4 lessons · 15–30 min · quizzes + coding drill
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('deep_dive')}
                    className={`rounded-xl border p-3 text-left transition ${
                      mode === 'deep_dive'
                        ? 'border-[var(--text-primary)] bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <div className="font-semibold">Deep Dive</div>
                    <div className="mt-0.5 text-[11px] opacity-80">
                      5+ lessons · prereqs, math, architecture &amp; ablations
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="font-medium text-[var(--text-primary)]">Difficulty</span>
                  <select
                    value={difficulty}
                    onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)]"
                  >
                    <option value="Foundational">Foundational</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </label>

                <label className="block">
                  <span className="font-medium text-[var(--text-primary)]">Collection</span>
                  <input
                    type="text"
                    value={collectionName}
                    onChange={(e) => setCollectionName(e.target.value)}
                    placeholder="e.g. Computer Vision"
                    className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="font-medium text-[var(--text-primary)]">
                  Parent Concept on Knowledge Graph (Optional)
                </span>
                <select
                  value={parentNodeId}
                  onChange={(e) => setParentNodeId(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2.5 text-xs text-[var(--text-primary)]"
                >
                  <option value="">Auto-link from curriculum topics</option>
                  {KNOWLEDGE_NODES.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.label} (Tier {node.tier})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {research && (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-sage-ink)]">
                    <ShieldCheck className="h-4 w-4" />
                    Retrieved Sources ({research.references.length})
                  </span>
                  <Badge variant="muted">{research.classification.replace('_', ' ')}</Badge>
                </div>

                {research.references.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    No external papers matched directly. AI content will be clearly marked as unverified background knowledge.
                  </p>
                ) : (
                  <div className="max-h-40 space-y-1.5 overflow-y-auto">
                    {research.references.map((ref) => (
                      <div
                        key={ref.id}
                        className="rounded-xl border border-[var(--border-divider)] bg-[var(--bg-card)] p-2.5 text-[11px]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {ref.title}
                          </span>
                          {ref.url && (
                            <a
                              href={ref.url}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0 text-[var(--accent-primary-ink)]"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                        <div className="mt-0.5 text-[var(--text-secondary)]">
                          {ref.source.toUpperCase()} {ref.year ? `· ${ref.year}` : ''}
                          {ref.authors.length > 0 ? ` · ${ref.authors[0]}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {stepLabel && (
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-primary)]">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                <span>{stepLabel}</span>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl border border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] p-3 text-xs text-[var(--accent-danger)]">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                disabled={!topic.trim() || !isOnline || retrieving || generating}
                onClick={handleRetrieveOnly}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] disabled:opacity-45"
              >
                {retrieving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4 text-[var(--text-secondary)]" />
                )}
                Preview Research Sources
              </button>

              <button
                type="button"
                disabled={!topic.trim() || !isOnline || unconfigured || generating}
                onClick={handleGeneratePreview}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-[var(--btn-primary-bg)] px-4 text-xs font-medium text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-45"
              >
                {generating && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Generate &amp; Validate Module
              </button>
            </div>
          </>
        ) : (
          <div className="space-y-3.5">
            <div className="rounded-2xl border border-[var(--accent-sage-border)] bg-[var(--accent-sage-soft)] p-3.5 text-xs space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-[var(--accent-sage-ink)]">
                <CheckCircle2 className="h-4 w-4" />
                Module Validated — Ready to Save
              </div>
              <div className="text-[var(--accent-sage-ink)]">
                {previewModule.lessons.length} lessons ·{' '}
                {previewModule.validationReport.verifiedSourcesCount} verified sources ·{' '}
                {previewModule.validationReport.codingTestsPassed}/
                {previewModule.validationReport.codingTestsTotal} coding exercises verified in Pyodide
              </div>
            </div>

            {previewModule.validationReport.warnings.length > 0 && (
              <div className="rounded-xl border border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] p-3 text-[11px] text-[var(--accent-amber-ink)] space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Validation Notes
                </div>
                {previewModule.validationReport.warnings.map((w) => (
                  <p key={w}>{w}</p>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2.5 text-xs">
              <label className="block">
                <span className="text-[var(--text-secondary)]">Module Title</span>
                <input
                  type="text"
                  value={editableTitle}
                  onChange={(e) => setEditableTitle(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-[var(--text-primary)]"
                />
              </label>
              <label className="block">
                <span className="text-[var(--text-secondary)]">Collection</span>
                <input
                  type="text"
                  value={editableCollection}
                  onChange={(e) => setEditableCollection(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-[var(--text-primary)]"
                />
              </label>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Included Lessons ({previewModule.lessons.length})
              </div>
              {previewModule.lessons.map((l, idx) => (
                <div key={l.id} className="flex items-center justify-between text-xs text-[var(--text-primary)]">
                  <span className="truncate">
                    {idx + 1}. {l.title}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
                    {l.estimatedMinutes}m
                  </span>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPreviewModule(null)}
                className="min-h-[44px] rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--text-primary)]"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleConfirmSave}
                className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-[var(--btn-primary-bg)] text-xs font-medium text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
              >
                <BookOpen className="h-4 w-4" />
                Save to Personal Library
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
