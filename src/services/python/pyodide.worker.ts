// Dedicated Web Worker for isolated Pyodide Python execution
const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.2/full/';

interface WorkerRequest {
  id: number;
  type: 'init' | 'run' | 'test';
  code?: string;
  testCases?: Array<{ id: string; name: string; testCode: string }>;
}

let pyodideInstance: any = null;
let loadPromise: Promise<any> | null = null;

async function ensurePyodide() {
  if (pyodideInstance) return pyodideInstance;
  if (!loadPromise) {
    loadPromise = (async () => {
      const mod = await import(/* @vite-ignore */ `${PYODIDE_INDEX_URL}pyodide.mjs`);
      const py = await mod.loadPyodide({ indexURL: PYODIDE_INDEX_URL });
      pyodideInstance = py;
      return py;
    })();
  }
  return loadPromise;
}

async function prepareExecution(py: any, code: string) {
  await py.loadPackagesFromImports(code);
  // Reset stdout/stderr capture buffers cleanly in Python
  await py.runPythonAsync(`
import sys, io
_nl_stdout = io.StringIO()
_nl_stderr = io.StringIO()
_nl_old_out, _nl_old_err = sys.stdout, sys.stderr
sys.stdout = _nl_stdout
sys.stderr = _nl_stderr
`);
}

async function collectStreams(py: any): Promise<{ stdout: string; stderr: string }> {
  const out = await py.runPythonAsync(`
sys.stdout = _nl_old_out
sys.stderr = _nl_old_err
(_nl_stdout.getvalue(), _nl_stderr.getvalue())
`);
  const arr = out.toJs();
  out.destroy?.();
  return {
    stdout: String(arr[0] ?? ''),
    stderr: String(arr[1] ?? ''),
  };
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, type, code = '', testCases = [] } = event.data;
  const started = performance.now();

  try {
    const py = await ensurePyodide();

    if (type === 'init') {
      // Pre-warm numpy in background cache as well
      await py.loadPackage(['numpy']);
      self.postMessage({ id, ok: true, stdout: '', stderr: '', durationMs: Math.round(performance.now() - started) });
      return;
    }

    if (type === 'run') {
      await prepareExecution(py, code);
      let execError = '';
      try {
        await py.runPythonAsync(code);
      } catch (err) {
        execError = err instanceof Error ? err.message : String(err);
      }
      const streams = await collectStreams(py);
      const stderr = [streams.stderr, execError].filter(Boolean).join('\n');
      self.postMessage({
        id,
        ok: !execError,
        stdout: streams.stdout,
        stderr,
        durationMs: Math.round(performance.now() - started),
      });
      return;
    }

    if (type === 'test') {
      const combined = [code, ...testCases.map((t) => t.testCode)].join('\n');
      await prepareExecution(py, combined);

      // Run user submission in a fresh namespace dict
      const ns = py.globals.get('dict')();
      let execError = '';
      try {
        await py.runPythonAsync(code, { globals: ns });
      } catch (err) {
        execError = err instanceof Error ? err.message : String(err);
      }

      const results: Array<{ id: string; name: string; passed: boolean; error?: string }> = [];
      if (!execError) {
        for (const tc of testCases) {
          try {
            await py.runPythonAsync(tc.testCode, { globals: ns });
            results.push({ id: tc.id, name: tc.name, passed: true });
          } catch (err) {
            results.push({
              id: tc.id,
              name: tc.name,
              passed: false,
              error: err instanceof Error ? err.message : String(err),
            });
          }
        }
      } else {
        for (const tc of testCases) {
          results.push({
            id: tc.id,
            name: tc.name,
            passed: false,
            error: 'Skipped due to syntax or runtime error in submission.',
          });
        }
      }
      ns.destroy?.();

      const streams = await collectStreams(py);
      const stderr = [streams.stderr, execError].filter(Boolean).join('\n');
      const passedAll = !execError && results.every((r) => r.passed);
      self.postMessage({
        id,
        ok: !execError,
        passedAll,
        results,
        stdout: streams.stdout,
        stderr,
        durationMs: Math.round(performance.now() - started),
      });
    }
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      passedAll: false,
      results: [],
      stdout: '',
      stderr: err instanceof Error ? err.message : String(err),
      durationMs: Math.round(performance.now() - started),
    });
  }
};
