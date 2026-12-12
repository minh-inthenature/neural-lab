import type { CodingTestCase } from '../../types/challenge';
import type {
  ExecutionResult,
  PythonRuntime,
  RuntimeStatus,
  TestExecutionResult,
} from '../../types/python';

interface PendingCall {
  resolve: (value: any) => void;
  reject: (reason?: any) => void;
  timer: ReturnType<typeof setTimeout>;
}

const DEFAULT_TIMEOUT_MS = 10_000;

export class PyodideRuntime implements PythonRuntime {
  private worker: Worker | null = null;
  private status: RuntimeStatus = 'idle';
  private listeners = new Set<(status: RuntimeStatus) => void>();
  private nextId = 1;
  private pending = new Map<number, PendingCall>();
  private initPromise: Promise<void> | null = null;

  getStatus(): RuntimeStatus {
    return this.status;
  }

  subscribe(listener: (status: RuntimeStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setStatus(next: RuntimeStatus) {
    this.status = next;
    for (const listener of this.listeners) {
      listener(next);
    }
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('./pyodide.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event) => {
      const data = event.data;
      const call = this.pending.get(data.id);
      if (!call) return;
      clearTimeout(call.timer);
      this.pending.delete(data.id);
      call.resolve(data);
    };
    worker.onerror = (err) => {
      for (const [, call] of this.pending) {
        clearTimeout(call.timer);
        call.reject(new Error(err.message || 'Python Web Worker crashed'));
      }
      this.pending.clear();
      this.setStatus('error');
    };
    this.worker = worker;
    return worker;
  }

  private dispatch(payload: Record<string, unknown>, timeoutMs: number): Promise<any> {
    const worker = this.ensureWorker();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.terminate();
        resolve({
          id,
          ok: false,
          passedAll: false,
          results: [],
          stdout: '',
          stderr: `Execution timed out after ${Math.round(timeoutMs / 1000)}s (possible infinite loop). Worker reset.`,
          durationMs: timeoutMs,
          timedOut: true,
        });
      }, timeoutMs);

      this.pending.set(id, { resolve, reject, timer });
      worker.postMessage({ id, ...payload });
    });
  }

  async init(): Promise<void> {
    if (this.status === 'ready') return;
    if (this.initPromise) return this.initPromise;

    this.setStatus('loading');
    this.initPromise = (async () => {
      try {
        const res = await this.dispatch({ type: 'init' }, 45_000);
        if (!res.ok) {
          this.setStatus(navigator.onLine ? 'error' : 'offline-uncached');
          throw new Error(res.stderr || 'Failed to initialize Pyodide runtime');
        }
        this.setStatus('ready');
      } catch (err) {
        this.setStatus(navigator.onLine ? 'error' : 'offline-uncached');
        this.initPromise = null;
        throw err;
      }
    })();

    return this.initPromise;
  }

  async runCode(code: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<ExecutionResult> {
    if (this.status !== 'ready') {
      await this.init();
    }
    this.setStatus('running');
    try {
      const res = await this.dispatch({ type: 'run', code }, timeoutMs);
      this.setStatus(res.timedOut ? 'idle' : 'ready');
      return {
        ok: Boolean(res.ok),
        stdout: String(res.stdout ?? ''),
        stderr: String(res.stderr ?? ''),
        durationMs: Number(res.durationMs ?? 0),
        timedOut: Boolean(res.timedOut),
      };
    } catch (err) {
      this.setStatus('error');
      return {
        ok: false,
        stdout: '',
        stderr: err instanceof Error ? err.message : String(err),
        durationMs: 0,
      };
    }
  }

  async runTests(
    userCode: string,
    testCases: CodingTestCase[],
    timeoutMs = DEFAULT_TIMEOUT_MS
  ): Promise<TestExecutionResult> {
    if (this.status !== 'ready') {
      await this.init();
    }
    this.setStatus('running');
    try {
      const res = await this.dispatch(
        { type: 'test', code: userCode, testCases },
        timeoutMs
      );
      this.setStatus(res.timedOut ? 'idle' : 'ready');
      return {
        ok: Boolean(res.ok),
        passedAll: Boolean(res.passedAll),
        stdout: String(res.stdout ?? ''),
        stderr: String(res.stderr ?? ''),
        durationMs: Number(res.durationMs ?? 0),
        timedOut: Boolean(res.timedOut),
        results: Array.isArray(res.results) ? res.results : [],
      };
    } catch (err) {
      this.setStatus('error');
      return {
        ok: false,
        passedAll: false,
        stdout: '',
        stderr: err instanceof Error ? err.message : String(err),
        durationMs: 0,
        results: [],
      };
    }
  }

  terminate(): void {
    for (const [, call] of this.pending) {
      clearTimeout(call.timer);
    }
    this.pending.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.initPromise = null;
    this.setStatus('idle');
  }
}

export const pythonRuntime: PythonRuntime = new PyodideRuntime();
