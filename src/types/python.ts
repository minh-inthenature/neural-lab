import type { CodingTestCase, TestCaseResult } from './challenge';

export type RuntimeStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'running'
  | 'error'
  | 'offline-uncached';

export interface ExecutionResult {
  ok: boolean;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut?: boolean;
}

export interface TestExecutionResult {
  ok: boolean;
  passedAll: boolean;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut?: boolean;
  results: TestCaseResult[];
}

export interface PythonRuntime {
  getStatus(): RuntimeStatus;
  subscribe(listener: (status: RuntimeStatus) => void): () => void;
  init(): Promise<void>;
  runCode(code: string, timeoutMs?: number): Promise<ExecutionResult>;
  runTests(
    userCode: string,
    testCases: CodingTestCase[],
    timeoutMs?: number
  ): Promise<TestExecutionResult>;
  terminate(): void;
}

export interface CodeSnippet {
  id: string;
  title: string;
  code: string;
  createdAt: number;
  updatedAt: number;
}

export interface StarterTemplate {
  id: string;
  title: string;
  description: string;
  category: string;
  code: string;
}
