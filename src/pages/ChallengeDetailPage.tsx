import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Code2,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Badge } from '../components/common/Badge';
import { CodeEditor } from '../components/common/CodeEditor';
import { EmptyState } from '../components/common/EmptyState';
import { MarkdownRenderer } from '../components/common/MarkdownRenderer';
import { getChallengeById } from '../data/challenges';
import { CHALLENGE_MISTAKE_TAG, getChallengeCategory } from '../data/topicMapping';
import { db, type ChallengeAttemptRecord } from '../db/database';
import { saveChallengeAttempt } from '../db/helpers';
import { useTutor } from '../hooks/useTutor';
import { pythonRuntime } from '../services/python/pyodideRuntime';
import { enqueueReviewItem } from '../services/spacedRepetition';
import type { EvaluationResult } from '../types/challenge';
import type { RuntimeStatus } from '../types/python';

export function ChallengeDetailPage() {
  const { challengeId = '' } = useParams();
  const navigate = useNavigate();
  const bundledChallenge = getChallengeById(challengeId);
  const generatedRow = useLiveQuery(
    () => (challengeId && !bundledChallenge ? db.generatedChallenges.get(challengeId) : undefined),
    [challengeId, bundledChallenge]
  );
  const dynamicModules = useLiveQuery(() => db.dynamicModules.toArray(), [], []);
  const dynamicMatch =
    !bundledChallenge && !generatedRow
      ? dynamicModules
          .flatMap((m) =>
            [...m.codingChallenges, ...m.conceptQuizzes, ...m.mathExercises].map((c) => ({
              challenge: c,
              topicCategory: m.topicCategory,
            }))
          )
          .find((item) => item.challenge.id === challengeId)
      : undefined;
  const challenge =
    bundledChallenge ?? generatedRow?.challenge ?? dynamicMatch?.challenge;
  const { openTutor } = useTutor();
  const startedAtRef = useRef<number>(Date.now());

  const [code, setCode] = useState('');
  const [selectedChoice, setSelectedChoice] = useState('');
  const [numericAnswer, setNumericAnswer] = useState('');
  const [hintsShown, setHintsShown] = useState(0);
  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);
  const [running, setRunning] = useState(false);
  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus>(
    pythonRuntime.getStatus()
  );

  const attempts = useLiveQuery(
    () =>
      challengeId
        ? db.challengeAttempts
            .where('challengeId')
            .equals(challengeId)
            .reverse()
            .sortBy('createdAt')
        : Promise.resolve([] as ChallengeAttemptRecord[]),
    [challengeId],
    [] as ChallengeAttemptRecord[]
  );

  useEffect(() => {
    return pythonRuntime.subscribe(setRuntimeStatus);
  }, []);

  useEffect(() => {
    if (!challenge) return;
    startedAtRef.current = Date.now();
    setHintsShown(0);
    setEvaluation(null);
    setSelectedChoice('');
    setNumericAnswer('');
    if (challenge.mode === 'python') {
      setCode(challenge.starterCode);
    }
  }, [challenge]);

  if (!challenge) {
    return (
      <EmptyState
        icon={<XCircle className="h-5 w-5" />}
        title="Challenge not found"
        description="Return to the Practice hub to pick an available challenge."
        action={
          <Link
            to="/practice"
            className="inline-flex min-h-[40px] items-center rounded-full bg-[#191918] px-4 text-xs font-medium text-white"
          >
            Back to Practice
          </Link>
        }
      />
    );
  }

  const isSolved = attempts.some((a) => a.passed);

  const handleRunPythonTests = async () => {
    if (challenge.mode !== 'python' || running) return;
    setRunning(true);
    try {
      const res = await pythonRuntime.runTests(code, challenge.testCases);
      const passed = res.passedAll;
      const passedCount = res.results.filter((r) => r.passed).length;

      setEvaluation({
        passed,
        stdout: res.stdout,
        stderr: res.stderr,
        testResults: res.results,
        feedback: passed
          ? `All ${res.results.length} test cases passed in ${res.durationMs}ms.`
          : `${passedCount}/${res.results.length} test cases passed. Review the output below.`,
      });

      const durationSec = Math.max(
        1,
        Math.round((Date.now() - startedAtRef.current) / 1000)
      );
      const topicCategory =
        generatedRow?.topicCategory ??
        dynamicMatch?.topicCategory ??
        getChallengeCategory(challenge.id);
      const mistakeTag = passed ? undefined : CHALLENGE_MISTAKE_TAG[challenge.id];

      await saveChallengeAttempt({
        challengeId: challenge.id,
        title: challenge.title,
        passed,
        submittedCode: code,
        hintsUsed: hintsShown,
        durationSec,
        mistakeTag,
        topicCategory,
      });

      if (!passed || hintsShown > 0) {
        await enqueueReviewItem({
          id: `ch-${challenge.id}`,
          sourceType: 'challenge',
          refId: challenge.id,
          title: challenge.title,
          prompt: challenge.prompt,
          answerText: challenge.solutionCode,
          explanation: challenge.explanation,
          topicCategory,
          dueImmediately: !passed,
        });
      }
    } finally {
      setRunning(false);
    }
  };

  const handleSubmitNonCode = async () => {
    const durationSec = Math.max(
      1,
      Math.round((Date.now() - startedAtRef.current) / 1000)
    );
    const topicCategory =
      generatedRow?.topicCategory ??
      dynamicMatch?.topicCategory ??
      getChallengeCategory(challenge.id);

    if (challenge.mode === 'choice') {
      if (!selectedChoice) return;
      const passed = selectedChoice === challenge.correctOptionId;
      const rightLabel =
        challenge.options.find((o) => o.id === challenge.correctOptionId)?.label ?? '';
      setEvaluation({
        passed,
        feedback: passed
          ? 'Correct! Review the key takeaway below.'
          : 'Not quite. Read the explanation or reveal a hint and try again.',
      });
      await saveChallengeAttempt({
        challengeId: challenge.id,
        title: challenge.title,
        passed,
        submittedAnswer: selectedChoice,
        hintsUsed: hintsShown,
        durationSec,
        mistakeTag: passed ? undefined : CHALLENGE_MISTAKE_TAG[challenge.id],
        topicCategory,
      });
      if (!passed || hintsShown > 0) {
        await enqueueReviewItem({
          id: `ch-${challenge.id}`,
          sourceType: 'challenge',
          refId: challenge.id,
          title: challenge.title,
          prompt: challenge.prompt,
          answerText: rightLabel,
          explanation: challenge.explanation,
          topicCategory,
          dueImmediately: !passed,
        });
      }
    } else if (challenge.mode === 'numeric') {
      const trimmed = numericAnswer.trim();
      if (!trimmed) return;
      const passed = challenge.expectedAnswers.some(
        (ans) => Math.abs(Number(trimmed) - Number(ans)) < 1e-4 || trimmed === ans
      );
      setEvaluation({
        passed,
        feedback: passed
          ? 'Exact match! Well done.'
          : 'Incorrect value. Check your derivative step by step.',
      });
      await saveChallengeAttempt({
        challengeId: challenge.id,
        title: challenge.title,
        passed,
        submittedAnswer: trimmed,
        hintsUsed: hintsShown,
        durationSec,
        mistakeTag: passed ? undefined : CHALLENGE_MISTAKE_TAG[challenge.id],
        topicCategory,
      });
      if (!passed || hintsShown > 0) {
        await enqueueReviewItem({
          id: `ch-${challenge.id}`,
          sourceType: 'challenge',
          refId: challenge.id,
          title: challenge.title,
          prompt: challenge.prompt,
          answerText: challenge.expectedAnswers[0] ?? '',
          explanation: challenge.explanation,
          topicCategory,
          dueImmediately: !passed,
        });
      }
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/practice"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#DCD7CD] bg-white px-3.5 text-xs font-medium text-[#191918] hover:bg-[#FAF8F4]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Practice
        </Link>

        <button
          type="button"
          onClick={() =>
            openTutor(
              {
                source: 'challenge',
                challengeId: challenge.id,
                title: challenge.title,
                summary: challenge.prompt,
                code:
                  challenge.mode === 'python'
                    ? code
                    : challenge.mode === 'choice'
                    ? challenge.codeSnippet
                    : undefined,
              },
              'Give me a small guiding hint without spoiling the answer.'
            )
          }
          className="inline-flex min-h-[38px] items-center rounded-full border border-[#DCD7CD] bg-white px-3.5 text-xs font-medium text-[#191918] hover:bg-[#FAF8F4]"
        >
          Tutor Hint
        </button>
      </div>

      {/* Challenge Header */}
      <header className="nl-card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="accent">{challenge.category}</Badge>
          <Badge
            variant={
              challenge.difficulty === 'Easy'
                ? 'success'
                : challenge.difficulty === 'Medium'
                ? 'warning'
                : 'danger'
            }
          >
            {challenge.difficulty}
          </Badge>
          <span className="inline-flex items-center gap-1 font-mono text-xs text-[#9C988E]">
            <Clock className="h-3.5 w-3.5" />
            {challenge.estimatedMinutes} min
          </span>
          {isSolved && <Badge variant="success">Solved</Badge>}
        </div>
        <h1 className="mt-3 font-serif text-[22px] font-medium leading-snug text-[#191918]">
          {challenge.title}
        </h1>
        <div className="mt-3">
          <MarkdownRenderer content={challenge.prompt} />
        </div>
        {challenge.mode !== 'python' && challenge.codeSnippet && (
          <div className="mt-3">
            <MarkdownRenderer content={`\`\`\`python\n${challenge.codeSnippet}\n\`\`\``} />
          </div>
        )}
      </header>

      {/* Progressive Hints */}
      {challenge.hints.length > 0 && (
        <section className="nl-card p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9A5B13]">
              <Lightbulb className="h-4 w-4" />
              Progressive Hints ({hintsShown}/{challenge.hints.length})
            </div>
            {hintsShown < challenge.hints.length && (
              <button
                type="button"
                onClick={() =>
                  setHintsShown((n) => Math.min(challenge.hints.length, n + 1))
                }
                className="min-h-[32px] rounded-full border border-[#EEDBB8] bg-[#FBF4E8] px-3 text-xs font-medium text-[#9A5B13]"
              >
                Reveal Hint {hintsShown + 1}
              </button>
            )}
          </div>
          {hintsShown > 0 && (
            <div className="mt-3 space-y-2">
              {challenge.hints.slice(0, hintsShown).map((hint, idx) => (
                <div
                  key={hint}
                  className="rounded-xl border border-[#EFECE6] bg-[#FAF8F4] px-3.5 py-2.5 text-xs leading-relaxed text-[#373530]"
                >
                  <span className="font-semibold text-[#9A5B13]">Hint {idx + 1}: </span>
                  {hint}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Interactive Submission Workspace */}
      {challenge.mode === 'python' && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#68655E]">
              Python 3 (Pyodide ·{' '}
              {runtimeStatus === 'loading'
                ? 'Loading WASM...'
                : runtimeStatus === 'ready'
                ? 'Ready Offline'
                : 'On-demand'}
              )
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => navigate('/lab', { state: { preloadCode: code } })}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#DCD7CD] bg-white px-3 text-xs font-medium text-[#191918] hover:bg-[#FAF8F4]"
              >
                <Code2 className="h-3.5 w-3.5" />
                Open in Lab
              </button>
              <button
                type="button"
                onClick={() => setCode(challenge.starterCode)}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#DCD7CD] bg-white px-3 text-xs font-medium text-[#68655E] hover:text-[#191918]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>
          </div>

          <CodeEditor value={code} onChange={setCode} minHeight={210} maxHeight={360} />

          <button
            type="button"
            disabled={running}
            onClick={handleRunPythonTests}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#191918] text-xs font-medium text-white transition hover:bg-[#2F2F2D] disabled:opacity-60"
          >
            {running ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {runtimeStatus === 'loading'
                  ? 'Loading Python Runtime...'
                  : 'Running Tests...'}
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Run &amp; Evaluate Tests
              </>
            )}
          </button>
        </section>
      )}

      {challenge.mode === 'choice' && (
        <section className="space-y-2.5">
          {challenge.options.map((opt) => {
            const active = selectedChoice === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedChoice(opt.id)}
                className={`min-h-[48px] w-full rounded-2xl border p-4 text-left text-xs leading-relaxed transition ${
                  active
                    ? 'border-[#191918] bg-[#FAF8F4] font-medium text-[#191918] ring-1 ring-[#191918]'
                    : 'border-[#E6E2D8] bg-white text-[#373530] hover:border-[#DCD7CD]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
          <button
            type="button"
            disabled={!selectedChoice}
            onClick={handleSubmitNonCode}
            className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#191918] text-xs font-medium text-white transition hover:bg-[#2F2F2D] disabled:opacity-45"
          >
            Submit Answer
          </button>
        </section>
      )}

      {challenge.mode === 'numeric' && (
        <section className="space-y-3">
          <input
            type="text"
            inputMode="decimal"
            value={numericAnswer}
            onChange={(e) => setNumericAnswer(e.target.value)}
            placeholder={challenge.placeholder ?? 'Enter your answer'}
            className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] bg-white px-4 font-mono text-sm text-[#191918] placeholder-[#9C988E] focus:border-[#191918] focus:outline-none"
          />
          <button
            type="button"
            disabled={!numericAnswer.trim()}
            onClick={handleSubmitNonCode}
            className="flex min-h-[48px] w-full items-center justify-center rounded-full bg-[#191918] text-xs font-medium text-white transition hover:bg-[#2F2F2D] disabled:opacity-45"
          >
            Check Answer
          </button>
        </section>
      )}

      {/* Evaluation & Explanation */}
      {evaluation && (
        <section
          className={`space-y-3 rounded-2xl border p-4 ${
            evaluation.passed
              ? 'border-[#D3E3D8] bg-[#EEF5F0]'
              : 'border-[#EBCBC9] bg-[#FBEFEF]'
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            {evaluation.passed ? (
              <>
                <CheckCircle2 className="h-5 w-5 text-[#356343]" />
                <span className="text-[#356343]">Passed</span>
              </>
            ) : (
              <>
                <XCircle className="h-5 w-5 text-[#9F3630]" />
                <span className="text-[#9F3630]">Needs Attention</span>
              </>
            )}
          </div>
          <p className="text-xs text-[#191918]">{evaluation.feedback}</p>

          {evaluation.testResults && evaluation.testResults.length > 0 && (
            <div className="space-y-1.5">
              {evaluation.testResults.map((tr) => (
                <div
                  key={tr.id}
                  className="rounded-xl border border-[#E6E2D8] bg-white px-3 py-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#191918]">{tr.name}</span>
                    <Badge variant={tr.passed ? 'success' : 'danger'}>
                      {tr.passed ? 'PASS' : 'FAIL'}
                    </Badge>
                  </div>
                  {tr.error && (
                    <pre className="mt-1.5 overflow-x-auto font-mono text-[11px] text-[#9F3630]">
                      {tr.error}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}

          {evaluation.stdout && (
            <div className="rounded-xl border border-[#E6E2D8] bg-white p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#68655E]">
                Stdout
              </div>
              <pre className="mt-1 overflow-x-auto font-mono text-xs text-[#191918]">
                {evaluation.stdout}
              </pre>
            </div>
          )}

          {evaluation.stderr && (
            <div className="rounded-xl border border-[#EBCBC9] bg-white p-3">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9F3630]">
                Stderr
              </div>
              <pre className="mt-1 overflow-x-auto font-mono text-xs text-[#9F3630]">
                {evaluation.stderr}
              </pre>
            </div>
          )}

          {(evaluation.passed || attempts.length >= 2) && (
            <div className="rounded-xl border border-[#E6E2D8] bg-white p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9E472A]">
                Explanation
              </div>
              <div className="mt-1.5 text-xs">
                <MarkdownRenderer content={challenge.explanation} />
              </div>
            </div>
          )}
        </section>
      )}

      {/* Attempt History */}
      {attempts.length > 0 && (
        <section className="nl-card overflow-hidden">
          <div className="border-b border-[#EFECE6] px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#68655E]">
            Recent Attempts ({attempts.length})
          </div>
          <div className="divide-y divide-[#EFECE6]">
            {attempts.slice(0, 4).map((att) => (
              <div
                key={att.id}
                className="flex items-center justify-between px-4 py-3 text-xs text-[#373530]"
              >
                <span className="font-mono text-[11px]">
                  {new Date(att.createdAt).toLocaleString()}
                </span>
                <Badge variant={att.passed ? 'success' : 'muted'}>
                  {att.passed ? 'Passed' : 'Attempted'}
                </Badge>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
