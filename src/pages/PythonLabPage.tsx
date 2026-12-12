import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookTemplate,
  Eraser,
  FolderPlus,
  History,
  Loader2,
  Play,
  RotateCcw,
  Save,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { CodeEditor } from '../components/common/CodeEditor';
import { STARTER_TEMPLATES } from '../data/starterTemplates';
import { db, type ExecutionHistoryRecord } from '../db/database';
import {
  deleteSnippet,
  ensureDefaultSnippets,
  recordActivity,
  recordExecutionRun,
  saveSnippet,
} from '../db/helpers';
import { useTutor } from '../hooks/useTutor';
import { pythonRuntime } from '../services/python/pyodideRuntime';
import type { RuntimeStatus } from '../types/python';

export function PythonLabPage() {
  const location = useLocation();
  const { openTutor } = useTutor();

  const snippets = useLiveQuery(
    () => db.snippets.orderBy('updatedAt').reverse().toArray(),
    [],
    []
  );
  const execHistory = useLiveQuery(
    () => db.executionHistory.orderBy('timestamp').reverse().limit(15).toArray(),
    [],
    [] as ExecutionHistoryRecord[]
  );

  const [activeId, setActiveId] = useState<string>('');
  const [title, setTitle] = useState('Scratchpad');
  const [code, setCode] = useState('');
  const [stdout, setStdout] = useState('');
  const [stderr, setStderr] = useState('');
  const [durationMs, setDurationMs] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateCat, setTemplateCat] = useState<string>('All');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus>(
    pythonRuntime.getStatus()
  );

  useEffect(() => {
    ensureDefaultSnippets();
    return pythonRuntime.subscribe(setRuntimeStatus);
  }, []);

  useEffect(() => {
    const state = location.state as { preloadCode?: string } | null;
    if (state?.preloadCode) {
      const id = `snippet-${Date.now()}`;
      const nextSnippet = {
        id,
        title: 'Lesson Experiment',
        code: state.preloadCode,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      saveSnippet(nextSnippet).then(() => {
        setActiveId(id);
        setTitle(nextSnippet.title);
        setCode(nextSnippet.code);
      });
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  useEffect(() => {
    if (snippets.length === 0) return;
    if (!activeId || !snippets.some((s) => s.id === activeId)) {
      const first = snippets[0];
      setActiveId(first.id);
      setTitle(first.title);
      setCode(first.code);
    }
  }, [snippets, activeId]);

  const handleSelectSnippet = (id: string) => {
    const found = snippets.find((s) => s.id === id);
    if (!found) return;
    setActiveId(found.id);
    setTitle(found.title);
    setCode(found.code);
  };

  const handleNewSnippet = async () => {
    const now = Date.now();
    const next = {
      id: `snippet-${now}`,
      title: `Snippet ${snippets.length + 1}`,
      code: '# New Python experiment\nprint("Hello, Neural Lab!")\n',
      createdAt: now,
      updatedAt: now,
    };
    await saveSnippet(next);
    setActiveId(next.id);
    setTitle(next.title);
    setCode(next.code);
  };

  const handleSave = async () => {
    const id = activeId || `snippet-${Date.now()}`;
    const existing = snippets.find((s) => s.id === id);
    await saveSnippet({
      id,
      title: title.trim() || 'Untitled Snippet',
      code,
      createdAt: existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    });
    setActiveId(id);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1500);
  };

  const handleDelete = async () => {
    if (!activeId || snippets.length <= 1) return;
    await deleteSnippet(activeId);
    setActiveId('');
  };

  const handleRun = async () => {
    if (running) return;
    setRunning(true);
    setStdout('');
    setStderr('');
    setDurationMs(null);
    await handleSave();

    try {
      const res = await pythonRuntime.runCode(code);
      setStdout(res.stdout);
      setStderr(res.stderr);
      setDurationMs(res.durationMs);
      await recordActivity('python', activeId || 'lab', `Ran ${title || 'Python snippet'}`);
      await recordExecutionRun({
        snippetId: activeId || 'lab',
        snippetTitle: title || 'Python snippet',
        code,
        ok: res.ok,
        stdout: res.stdout,
        stderr: res.stderr,
        durationMs: res.durationMs,
      });
    } finally {
      setRunning(false);
    }
  };

  const handleStop = () => {
    pythonRuntime.terminate();
    setRunning(false);
    setStderr('Execution stopped by user. Worker reset.');
  };

  const handleApplyTemplate = (tplCode: string, tplTitle: string) => {
    setTitle(tplTitle);
    setCode(tplCode);
    setTemplatesOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-serif text-[28px] font-medium leading-tight tracking-tight text-[#191918]">
            Python Lab
          </h1>
          <p className="mt-0.5 text-xs text-[#68655E]">
            Offline-capable Python 3 &amp; NumPy via Pyodide WASM
          </p>
        </div>
        <Badge
          variant={
            runtimeStatus === 'ready'
              ? 'success'
              : runtimeStatus === 'loading' || runtimeStatus === 'running'
              ? 'accent'
              : runtimeStatus === 'error' || runtimeStatus === 'offline-uncached'
              ? 'danger'
              : 'muted'
          }
        >
          {runtimeStatus === 'ready'
            ? 'Runtime Ready'
            : runtimeStatus === 'loading'
            ? 'Loading Pyodide...'
            : runtimeStatus === 'running'
            ? 'Running...'
            : runtimeStatus === 'offline-uncached'
            ? 'Needs Online Cache'
            : 'Idle'}
        </Badge>
      </div>

      {/* Snippet Manager Bar */}
      <div className="nl-card p-3.5 space-y-2.5">
        <div className="flex items-center gap-2">
          <select
            aria-label="Select saved snippet"
            value={activeId}
            onChange={(e) => handleSelectSnippet(e.target.value)}
            className="min-h-[40px] flex-1 rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] px-3 text-xs font-medium text-[#191918] focus:border-[#191918] focus:outline-none"
          >
            {snippets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleNewSnippet}
            title="New snippet"
            aria-label="New snippet"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DCD7CD] bg-white text-[#191918] hover:bg-[#FAF8F4]"
          >
            <FolderPlus className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setTemplatesOpen(true)}
            title="Starter templates"
            aria-label="Starter templates"
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#DCD7CD] bg-white px-3 text-xs font-medium text-[#191918] hover:bg-[#FAF8F4]"
          >
            <BookTemplate className="h-4 w-4 text-[#9E472A]" />
            <span className="hidden sm:inline">Templates</span>
          </button>

          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            title="Execution history"
            aria-label="Execution history"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
              historyOpen
                ? 'border-[#191918] bg-[#191918] text-white'
                : 'border-[#DCD7CD] bg-white text-[#191918] hover:bg-[#FAF8F4]'
            }`}
          >
            <History className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Snippet title"
            placeholder="Snippet title"
            className="min-h-[38px] flex-1 rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] px-3 text-xs text-[#191918] focus:border-[#191918] focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DCD7CD] bg-white px-3 text-xs font-medium text-[#191918] hover:bg-[#FAF8F4]"
          >
            <Save className="h-3.5 w-3.5 text-[#4A7C59]" />
            {savedToast ? 'Saved' : 'Save'}
          </button>
          {snippets.length > 1 && (
            <button
              type="button"
              onClick={handleDelete}
              aria-label="Delete snippet"
              className="flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#DCD7CD] bg-white text-[#9C988E] hover:text-[#9F3630]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <CodeEditor value={code} onChange={setCode} minHeight={230} maxHeight={380} />

      {/* Action Buttons */}
      <div className="flex items-center gap-2">
        {running ? (
          <button
            type="button"
            onClick={handleStop}
            className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-[#9F3630] text-xs font-medium text-white"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
            Stop Execution
          </button>
        ) : (
          <button
            type="button"
            onClick={handleRun}
            className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-[#191918] text-xs font-medium text-white transition hover:bg-[#2F2F2D] active:scale-[0.99]"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Run Code
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setStdout('');
            setStderr('');
            setDurationMs(null);
          }}
          className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full border border-[#DCD7CD] bg-white px-4 text-xs font-medium text-[#68655E] hover:text-[#191918]"
        >
          <Eraser className="h-4 w-4" />
          Clear
        </button>

        <button
          type="button"
          onClick={() =>
            openTutor({
              source: 'python-lab',
              title: title || 'Python Lab Snippet',
              code,
              summary: stderr ? `Latest error:\n${stderr}` : undefined,
            })
          }
          className="inline-flex min-h-[46px] items-center rounded-full border border-[#DCD7CD] bg-white px-4 text-xs font-medium text-[#191918] hover:bg-[#FAF8F4]"
        >
          Ask AI
        </button>
      </div>

      {/* Output Console */}
      <section className="overflow-hidden rounded-2xl border border-[#E6E2D8] bg-white">
        <div className="flex items-center justify-between border-b border-[#EFECE6] bg-[#FAF8F4] px-4 py-2.5">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#68655E]">
            Execution Output
          </span>
          {durationMs !== null && (
            <span className="font-mono text-[11px] text-[#9C988E]">{durationMs} ms</span>
          )}
        </div>
        <div className="min-h-[110px] max-h-[240px] overflow-auto p-4 font-mono text-xs leading-relaxed">
          {running && (
            <div className="flex items-center gap-2 text-[#68655E]">
              <Loader2 className="h-4 w-4 animate-spin" />
              {runtimeStatus === 'loading'
                ? 'Downloading & initializing Pyodide + NumPy (cached for offline use)...'
                : 'Executing Python in isolated worker...'}
            </div>
          )}
          {!running && !stdout && !stderr && (
            <span className="text-[#9C988E]">
              Tap &quot;Run Code&quot; to execute Python locally. Standard library and NumPy are supported.
            </span>
          )}
          {stdout && <pre className="whitespace-pre-wrap text-[#191918]">{stdout}</pre>}
          {stderr && (
            <pre className="mt-2 whitespace-pre-wrap text-[#9F3630]">{stderr}</pre>
          )}
        </div>
      </section>

      {/* Starter Templates Modal */}
      {templatesOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-[#191918]/35 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[82dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-[#E6E2D8] bg-white p-5 shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-lg font-medium text-[#191918]">
                Code Library &amp; Templates
              </h2>
              <button
                type="button"
                onClick={() => setTemplatesOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#68655E] hover:bg-[#F3F0E9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
              {['All', ...Array.from(new Set(STARTER_TEMPLATES.map((t) => t.category)))].map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setTemplateCat(cat)}
                    className={`min-h-[30px] shrink-0 rounded-full border px-3 text-[11px] font-medium ${
                      templateCat === cat
                        ? 'border-[#191918] bg-[#191918] text-white'
                        : 'border-[#E6E2D8] bg-[#FAF8F4] text-[#68655E]'
                    }`}
                  >
                    {cat}
                  </button>
                )
              )}
            </div>
            <div className="mt-3 divide-y divide-[#EFECE6] rounded-xl border border-[#EFECE6]">
              {STARTER_TEMPLATES.filter((t) =>
                templateCat === 'All' ? true : t.category === templateCat
              ).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleApplyTemplate(tpl.code, tpl.title)}
                  className="w-full px-4 py-3.5 text-left transition hover:bg-[#FAF9F6]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#191918]">
                      {tpl.title}
                    </span>
                    <Badge variant="accent">{tpl.category}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-[#68655E]">{tpl.description}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Execution History Panel */}
      {historyOpen && (
        <section className="nl-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#EFECE6] px-4 py-3">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#68655E]">
              Execution History ({execHistory.length})
            </h2>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              className="text-xs font-medium text-[#68655E] hover:text-[#191918]"
            >
              Close
            </button>
          </div>
          {execHistory.length === 0 ? (
            <p className="px-4 py-4 text-xs text-[#9C988E]">
              Run code to record local execution snapshots here.
            </p>
          ) : (
            <div className="divide-y divide-[#EFECE6]">
              {execHistory.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-4 py-3 text-xs hover:bg-[#FAF9F6]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Badge variant={item.ok ? 'success' : 'danger'}>
                        {item.ok ? 'OK' : 'ERR'}
                      </Badge>
                      <span className="truncate font-medium text-[#191918]">
                        {item.snippetTitle}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#9C988E]">
                      {new Date(item.timestamp).toLocaleTimeString()} · {item.durationMs}ms
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCode(item.code);
                      setStdout(item.stdout);
                      setStderr(item.stderr);
                      setHistoryOpen(false);
                    }}
                    className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-full border border-[#DCD7CD] bg-white px-3 text-[11px] font-medium text-[#191918] hover:bg-[#FAF8F4]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
