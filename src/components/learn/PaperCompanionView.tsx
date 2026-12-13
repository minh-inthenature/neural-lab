import { useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, FileText, Loader2, Trash2, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../common/Badge';
import { EmptyState } from '../common/EmptyState';
import { MarkdownRenderer } from '../common/MarkdownRenderer';
import { findTopicById } from '../../data/curriculum';
import { db, type PaperRecord } from '../../db/database';
import { deletePaperRecord, recordActivity, savePaperRecord } from '../../db/helpers';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useTutor } from '../../hooks/useTutor';
import { analyzePaperWithAI, extractPaperPdf } from '../../services/aiClient';

export function PaperCompanionView() {
  const isOnline = useOnlineStatus();
  const { openTutor } = useTutor();

  const papers = useLiveQuery(
    () => db.papers.orderBy('updatedAt').reverse().toArray(),
    [],
    [] as PaperRecord[]
  );

  const [selectedId, setSelectedId] = useState<string>('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualText, setManualText] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activePaper =
    papers.find((p) => p.id === selectedId) ?? papers[0] ?? null;

  const handlePdfUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setExtracting(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected PDF.'));
        reader.readAsDataURL(file);
      });

      const extracted = await extractPaperPdf({
        fileName: file.name,
        base64Pdf: dataUrl,
      });

      const id = `paper-${Date.now()}`;
      const record: PaperRecord = {
        id,
        title: extracted.title,
        fileName: file.name,
        rawText: extracted.text,
        pageCount: extracted.pageCount,
        notes: '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await savePaperRecord(record);
      await recordActivity('paper', id, `Added paper: ${record.title}`);
      setSelectedId(id);
      setShowAddForm(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not extract PDF. Make sure the local server is running, or paste the abstract below.'
      );
    } finally {
      setExtracting(false);
      e.target.value = '';
    }
  };

  const handleSaveManual = async () => {
    if (!manualTitle.trim() || !manualText.trim()) return;
    const id = `paper-${Date.now()}`;
    const record: PaperRecord = {
      id,
      title: manualTitle.trim(),
      rawText: manualText.trim(),
      notes: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await savePaperRecord(record);
    await recordActivity('paper', id, `Saved paper notes: ${record.title}`);
    setSelectedId(id);
    setManualTitle('');
    setManualText('');
    setShowAddForm(false);
  };

  const handleAnalyze = async (paper: PaperRecord) => {
    if (!isOnline || analyzing) return;
    setAnalyzing(true);
    setErrorMsg(null);
    try {
      const analysis = await analyzePaperWithAI({
        title: paper.title,
        text: paper.rawText,
      });
      await savePaperRecord({ ...paper, analysis });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to analyze paper. Ensure AI API key is configured on the server.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="nl-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
              Research Paper Companion
            </h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Upload a PDF or paste an abstract; annotations &amp; summaries cache offline.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="min-h-[36px] rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            {showAddForm ? 'Cancel' : 'Paste Text'}
          </button>
        </div>

        <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-subtle)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]">
          {extracting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Extracting PDF text...
            </>
          ) : (
            <>
              <Upload className="h-4 w-4 text-[var(--text-secondary)]" />
              Upload Research Paper (.pdf)
            </>
          )}
          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={handlePdfUpload}
            disabled={extracting}
            className="hidden"
          />
        </label>

        {showAddForm && (
          <div className="space-y-2.5 border-t border-[var(--border-divider)] pt-3">
            <input
              type="text"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="Paper title (e.g. Attention Is All You Need)"
              className="min-h-[40px] w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--text-primary)] focus:bg-[var(--bg-card)] focus:outline-none"
            />
            <textarea
              rows={4}
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder="Paste paper abstract, method section, or notes..."
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--text-primary)] focus:bg-[var(--bg-card)] focus:outline-none"
            />
            <button
              type="button"
              disabled={!manualTitle.trim() || !manualText.trim()}
              onClick={handleSaveManual}
              className="min-h-[40px] w-full rounded-full bg-[var(--btn-primary-bg)] text-xs font-medium text-[var(--btn-primary-text)] disabled:opacity-45"
            >
              Save Paper Offline
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-[var(--accent-danger-border)] bg-[var(--accent-danger-soft)] p-3 text-xs text-[var(--accent-danger)]">
            {errorMsg}
          </div>
        )}
      </div>

      {papers.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title="No saved papers yet"
          description="Upload a PDF or paste an abstract to decode abbreviations, methodology, and connected Neural Lab lessons."
        />
      ) : (
        <>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {papers.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(p.id)}
                className={`min-h-[34px] max-w-[200px] shrink-0 truncate rounded-full border px-3.5 text-xs font-medium ${
                  activePaper?.id === p.id
                    ? 'border-[var(--text-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                }`}
              >
                {p.title}
              </button>
            ))}
          </div>

          {activePaper && (
            <div className="nl-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="success">Cached Offline</Badge>
                    {activePaper.pageCount && (
                      <Badge variant="muted">{activePaper.pageCount} pages</Badge>
                    )}
                  </div>
                  <h3 className="mt-2 font-sans text-base font-semibold leading-snug text-[var(--text-primary)]">
                    {activePaper.title}
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Delete paper"
                  onClick={() => deletePaperRecord(activePaper.id)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--accent-danger-soft)] hover:text-[var(--accent-danger)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!isOnline || analyzing}
                  onClick={() => handleAnalyze(activePaper)}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--btn-primary-bg)] px-4 text-xs font-medium text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] disabled:opacity-45"
                >
                  {analyzing && <Loader2 className="h-4 w-4 animate-spin" />}
                  {analyzing
                    ? 'Analyzing...'
                    : activePaper.analysis
                    ? 'Re-Analyze Paper'
                    : 'Summarize & Decode Terms'}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    openTutor({
                      source: 'paper',
                      title: activePaper.title,
                      paperTitle: activePaper.title,
                      paperExcerpt: activePaper.rawText.slice(0, 3000),
                      summary: activePaper.analysis?.summary,
                    })
                  }
                  className="inline-flex min-h-[42px] items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  Ask AI Tutor
                </button>
              </div>

              {!isOnline && (
                <p className="text-[11px] text-[var(--accent-amber-ink)]">
                  Offline mode: your cached paper text, notes, and any previously generated analysis remain available.
                </p>
              )}

              {activePaper.analysis && (
                <div className="space-y-3 border-t border-[var(--border-divider)] pt-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
                      Summary
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-prose)]">
                      {activePaper.analysis.summary}
                    </p>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
                      Methodology &amp; Architecture
                    </div>
                    <div className="mt-1 text-xs">
                      <MarkdownRenderer
                        content={`${activePaper.analysis.methodology}\n\n${activePaper.analysis.architecture}`}
                      />
                    </div>
                  </div>

                  {activePaper.analysis.abbreviations?.length > 0 && (
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
                        Key Terminology &amp; Abbreviations
                      </div>
                      <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {activePaper.analysis.abbreviations.map((abbr) => (
                          <div
                            key={abbr.term}
                            className="rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] px-3 py-2 text-xs"
                          >
                            <span className="font-mono font-semibold text-[var(--accent-primary-ink)]">
                              {abbr.term}:{' '}
                            </span>
                            <span className="text-[var(--text-prose)]">{abbr.meaning}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activePaper.analysis.relatedLessonIds?.length > 0 && (
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-sage-ink)]">
                        Related Neural Lab Lessons
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-2">
                        {activePaper.analysis.relatedLessonIds.map((lid) => {
                          const topic = findTopicById(lid);
                          if (!topic) return null;
                          return (
                            <Link
                              key={lid}
                              to={`/learn/${lid}`}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[var(--accent-sage-border)] bg-[var(--accent-sage-soft)] px-3 text-xs font-medium text-[var(--accent-sage-ink)]"
                            >
                              <BookOpen className="h-3.5 w-3.5" />
                              {topic.title}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="border-t border-[var(--border-divider)] pt-3">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Personal Notes (Saved Offline)
                </label>
                <textarea
                  rows={3}
                  value={activePaper.notes}
                  onChange={(e) =>
                    savePaperRecord({ ...activePaper, notes: e.target.value })
                  }
                  placeholder="Write takeaways, equation notes, or follow-up questions..."
                  className="mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--text-primary)] focus:bg-[var(--bg-card)] focus:outline-none"
                />
              </div>

              <details className="rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] p-3 text-xs">
                <summary className="cursor-pointer font-medium text-[var(--text-primary)]">
                  View Extracted Text ({activePaper.rawText.length} chars)
                </summary>
                <pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-[var(--text-secondary)]">
                  {activePaper.rawText.slice(0, 6000)}
                </pre>
              </details>
            </div>
          )}
        </>
      )}
    </div>
  );
}
