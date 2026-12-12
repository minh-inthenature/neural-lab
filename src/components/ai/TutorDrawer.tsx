import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  Bot,
  Code2,
  Compass,
  Layers,
  Loader2,
  Send,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { LESSON_TO_CATEGORY } from '../../data/topicMapping';
import { db } from '../../db/database';
import { saveStudyMaterial } from '../../db/helpers';
import { useTutor } from '../../hooks/useTutor';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { detectRepeatedMistakes } from '../../services/adaptiveEngine';
import {
  fetchAIHealth,
  generateAIStudyMaterial,
  sendTutorMessage,
  TutorApiError,
} from '../../services/aiClient';
import type { AIHealthStatus, TutorMessage } from '../../types/ai';
import { MarkdownRenderer } from '../common/MarkdownRenderer';

function getQuickPrompts(source: string): string[] {
  if (source === 'lesson' || source === 'dynamic-lesson') {
    return [
      'Explain the core intuition simply',
      'Quiz me with a quick follow-up',
      'Walk me through the math step-by-step',
    ];
  }
  if (source === 'challenge') {
    return [
      'Give me a small hint without spoiling it',
      'Help me spot what is wrong in my approach',
      'Show the full explanation',
    ];
  }
  if (source === 'python-lab') {
    return [
      'Review tensor shapes and bugs in my code',
      'Explain what my code is doing',
      'Suggest a cleaner implementation',
    ];
  }
  if (source === 'paper') {
    return [
      'Explain the core architecture in plain terms',
      'Define the abbreviations and notation',
      'Connect this paper to Neural Lab lessons',
    ];
  }
  return [
    'Why do neural networks need non-linear activations?',
    'Explain self-attention Q, K, V intuition',
    'Give me a 2-minute concept check',
  ];
}

export function TutorDrawer() {
  const { isOpen, closeTutor, context, mode, setMode, initialPrompt, clearInitialPrompt } =
    useTutor();
  const isOnline = useOnlineStatus();

  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [generatingMaterial, setGeneratingMaterial] = useState(false);
  const [materialSavedNotice, setMaterialSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [health, setHealth] = useState<AIHealthStatus | null>(null);

  const attempts = useLiveQuery(() => db.challengeAttempts.toArray(), [], []);
  const mistakeInsights = detectRepeatedMistakes(attempts);

  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialPrompt) {
      setInput(initialPrompt);
      clearInitialPrompt();
    }
    if (isOnline) {
      fetchAIHealth().then(setHealth);
    }
  }, [isOpen, isOnline, initialPrompt, clearInitialPrompt]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  if (!isOpen) return null;

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || loading) return;

    if (!isOnline) {
      setErrorMsg('You are offline. Connect to the internet to ask the AI Tutor.');
      return;
    }

    const userMsg: TutorMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      mode,
      createdAt: Date.now(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!overrideText) setInput('');
    setErrorMsg(null);
    setLoading(true);

    try {
      const enrichedContext = {
        ...context,
        recentMistakes:
          context.recentMistakes ?? mistakeInsights.map((m) => m.message),
      };
      const res = await sendTutorMessage({
        messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        mode,
        context: enrichedContext,
      });

      const assistantMsg: TutorMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: res.reply,
        mode,
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      if (err instanceof TutorApiError && err.code === 'AI_NOT_CONFIGURED') {
        setHealth({ ok: true, aiConfigured: false, provider: null });
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach AI Tutor.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateMaterial = async (type: 'flashcards' | 'summary') => {
    if (!isOnline || generatingMaterial) return;
    setGeneratingMaterial(true);
    setErrorMsg(null);
    setMaterialSavedNotice(null);
    try {
      const topicCategory =
        (context.lessonId && LESSON_TO_CATEGORY[context.lessonId]) || 'Neural Networks';
      const material = await generateAIStudyMaterial({
        type,
        topicCategory,
        title: context.title,
        summary: context.summary || context.paperExcerpt,
      });
      await saveStudyMaterial({
        id: `mat-${Date.now()}`,
        type,
        topicCategory: material.topicCategory ?? topicCategory,
        title: material.title || `${context.title || topicCategory} (${type})`,
        content: material,
        createdAt: Date.now(),
      });
      setMaterialSavedNotice(`Saved ${type} offline under Profile → Study Materials.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not generate study material.'
      );
    } finally {
      setGeneratingMaterial(false);
    }
  };

  const quickPrompts = getQuickPrompts(context.source);
  const unconfigured = isOnline && health !== null && !health.aiConfigured;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#191918]/35 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="AI Learning Tutor"
    >
      <div className="flex h-[88dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl border border-[#E6E2D8] bg-white shadow-2xl sm:h-[80dvh] sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EFECE6] bg-[#FCFBF9] px-5 py-3.5">
          <div>
            <h2 className="font-serif text-lg font-medium text-[#191918]">AI Tutor</h2>
            <p className="text-[11px] text-[#68655E]">
              {context.title ? `Context: ${context.title}` : 'Deep Learning Assistant'}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                title="Clear chat"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#68655E] hover:bg-[#F3F0E9] hover:text-[#191918]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={closeTutor}
              aria-label="Close AI Tutor"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#68655E] hover:bg-[#F3F0E9] hover:text-[#191918]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Mode Toggle Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE6] bg-[#FAF8F4] px-4 py-2.5">
          <div className="inline-flex rounded-full border border-[#E6E2D8] bg-[#F3F0E9] p-0.5">
            <button
              type="button"
              onClick={() => setMode('socratic')}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-colors ${
                mode === 'socratic'
                  ? 'bg-white text-[#191918] shadow-xs'
                  : 'text-[#68655E] hover:text-[#191918]'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              Socratic
            </button>
            <button
              type="button"
              onClick={() => setMode('direct')}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-colors ${
                mode === 'direct'
                  ? 'bg-white text-[#191918] shadow-xs'
                  : 'text-[#68655E] hover:text-[#191918]'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              Direct
            </button>
            <button
              type="button"
              onClick={() => setMode('code_review')}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-colors ${
                mode === 'code_review'
                  ? 'bg-white text-[#191918] shadow-xs'
                  : 'text-[#68655E] hover:text-[#191918]'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              Code Review
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!isOnline || unconfigured || generatingMaterial}
              onClick={() => handleGenerateMaterial('flashcards')}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[#DCD7CD] bg-white px-2.5 text-[11px] font-medium text-[#191918] hover:bg-[#FAF8F4] disabled:opacity-45"
            >
              {generatingMaterial ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Layers className="h-3 w-3 text-[#68655E]" />
              )}
              Flashcards
            </button>
            <button
              type="button"
              disabled={!isOnline || unconfigured || generatingMaterial}
              onClick={() => handleGenerateMaterial('summary')}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-full border border-[#DCD7CD] bg-white px-2.5 text-[11px] font-medium text-[#191918] hover:bg-[#FAF8F4] disabled:opacity-45"
            >
              Summary
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
          {!isOnline && (
            <div className="rounded-2xl border border-[#EEDBB8] bg-[#FBF4E8] p-3.5 text-xs text-[#6B4212]">
              <div className="flex items-center gap-2 font-semibold">
                <WifiOff className="h-4 w-4 shrink-0" />
                Offline Mode Active
              </div>
              <p className="mt-1 leading-relaxed text-[#7E521C]">
                The AI Tutor requires an internet connection. Lessons, Daily Challenges, and cached Python Lab execution remain available offline.
              </p>
            </div>
          )}

          {unconfigured && (
            <div className="rounded-2xl border border-[#E6E2D8] bg-[#FAF8F4] p-4 text-xs leading-relaxed text-[#373530]">
              <div className="flex items-center gap-2 font-semibold text-[#191918]">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#C86D51]" />
                Server API Key Not Configured
              </div>
              <p className="mt-1.5 text-[#68655E]">
                AI secrets stay strictly on the backend. To enable live AI tutoring, create a{' '}
                <code className="rounded bg-[#F3F0E9] px-1.5 py-0.5 text-[#9E472A]">.env</code> file
                from <code className="rounded bg-[#F3F0E9] px-1.5 py-0.5 text-[#9E472A]">.env.example</code> and set{' '}
                <code className="rounded bg-[#F3F0E9] px-1.5 py-0.5 text-[#9E472A]">GEMINI_API_KEY</code> or{' '}
                <code className="rounded bg-[#F3F0E9] px-1.5 py-0.5 text-[#9E472A]">OPENAI_API_KEY</code>, then restart the server.
              </p>
            </div>
          )}

          {messages.length === 0 && (
            <div className="space-y-3 pt-1">
              <p className="text-xs leading-relaxed text-[#68655E]">
                Ask about equations, tensor shapes, PyTorch bugs, or ask for a Socratic hint on your current work.
              </p>
              <div className="flex flex-col gap-2">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={!isOnline || unconfigured}
                    onClick={() => handleSend(prompt)}
                    className="min-h-[42px] rounded-xl border border-[#E6E2D8] bg-[#FAF8F4] px-3.5 py-2 text-left text-xs font-medium text-[#191918] transition hover:bg-[#F3F0E9] disabled:opacity-45"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-4 py-2.5 text-sm ${
                  msg.role === 'user'
                    ? 'bg-[#191918] text-white'
                    : 'border border-[#E6E2D8] bg-[#FAF8F4] text-[#191918]'
                }`}
              >
                {msg.role === 'user' ? (
                  <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{msg.content}</p>
                ) : (
                  <div className="text-[13.5px]">
                    <MarkdownRenderer content={msg.content} />
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="rounded-2xl border border-[#E6E2D8] bg-[#FAF8F4] px-4 py-3 text-xs text-[#68655E]">
                Thinking...
              </div>
            </div>
          )}

          {materialSavedNotice && (
            <div className="rounded-xl border border-[#D3E3D8] bg-[#EEF5F0] px-3.5 py-2.5 text-xs text-[#356343]">
              {materialSavedNotice}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-[#EBCBC9] bg-[#FBEFEF] px-3.5 py-2.5 text-xs text-[#9F3630]">
              {errorMsg}
            </div>
          )}

          <div ref={listEndRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="border-t border-[#EFECE6] bg-[#FCFBF9] p-3.5 pb-safe"
        >
          <div className="flex items-end gap-2">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={
                !isOnline
                  ? 'Reconnect to ask the AI Tutor...'
                  : unconfigured
                  ? 'Configure API key in .env to enable...'
                  : 'Ask a question or request a hint...'
              }
              disabled={!isOnline || loading}
              className="max-h-28 flex-1 resize-none rounded-xl border border-[#DCD7CD] bg-white px-3 py-2.5 text-sm text-[#191918] placeholder-[#9C988E] focus:border-[#191918] focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!isOnline || !input.trim() || loading}
              aria-label="Send message"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#191918] text-white transition hover:bg-[#2F2F2D] disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
