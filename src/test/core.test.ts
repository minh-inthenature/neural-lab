import { describe, expect, it } from 'vitest';
import { CHALLENGES } from '../data/challenges';
import { CHALLENGE_COLLECTIONS } from '../data/collections';
import { ALL_TOPICS, CURRICULUM_MODULES } from '../data/curriculum';
import { getAdaptiveDailyChallenge, getDailyChallenge } from '../data/dailyScheduler';
import { ALL_LESSONS, getLessonById } from '../data/lessons';
import { calculateStreakFromDates } from '../db/helpers';
import {
  buildRecommendations,
  computeTopicMastery,
  detectRepeatedMistakes,
} from '../services/adaptiveEngine';
import {
  calculateRetentionRate,
  computeNextReview,
  getDueReviews,
} from '../services/spacedRepetition';
import {
  validateAndSanitizeModule,
  validateModuleCodingChallenges,
} from '../services/moduleValidator';
import { TOPIC_CATEGORIES } from '../types/adaptive';
// @ts-expect-error ESM server module without .d.ts
import { createApp } from '../../server/index.mjs';

declare const process: { env: Record<string, string | undefined> };

describe('Curriculum & Content Integrity', () => {
  it('defines all 6 required modules and links every full lesson cleanly', () => {
    expect(CURRICULUM_MODULES).toHaveLength(6);
    const fullLessonTopics = ALL_TOPICS.filter((t) => t.hasFullLesson);
    expect(fullLessonTopics.length).toBe(ALL_LESSONS.length);

    for (const topic of fullLessonTopics) {
      const lesson = getLessonById(topic.id);
      expect(lesson).toBeDefined();
      expect(lesson?.knowledgeChecks.length).toBeGreaterThanOrEqual(2);
      expect(lesson?.content.length).toBeGreaterThan(200);
    }
  });

  it('covers all 5 challenge categories with valid schema', () => {
    const categories = new Set(CHALLENGES.map((c) => c.category));
    expect(categories).toEqual(
      new Set(['Coding', 'Concept', 'Mathematics', 'Debug', 'Research'])
    );
    for (const ch of CHALLENGES) {
      expect(ch.hints.length).toBeGreaterThanOrEqual(1);
      expect(ch.explanation.length).toBeGreaterThan(20);
      if (ch.mode === 'python') {
        expect(ch.testCases.length).toBeGreaterThanOrEqual(2);
      }
    }
  });
});

describe('Deterministic Daily Challenge Scheduler', () => {
  it('returns the exact same challenge for a given dateKey across calls', () => {
    const first = getDailyChallenge(CHALLENGES, '2026-12-12');
    const second = getDailyChallenge(CHALLENGES, '2026-12-12');
    expect(first.id).toBe(second.id);
  });

  it('varies daily challenge across different dates', () => {
    const ids = new Set(
      ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15'].map(
        (d) => getDailyChallenge(CHALLENGES, d).id
      )
    );
    expect(ids.size).toBeGreaterThan(1);
  });
});

describe('Streak Calculation', () => {
  it('counts consecutive active days ending today or yesterday', () => {
    const today = new Date('2026-12-12T12:00:00');
    expect(calculateStreakFromDates(['2026-12-12', '2026-12-11', '2026-12-10'], today)).toBe(3);
    expect(calculateStreakFromDates(['2026-12-11', '2026-12-10'], today)).toBe(2);
    expect(calculateStreakFromDates(['2026-12-09'], today)).toBe(0);
    expect(calculateStreakFromDates([], today)).toBe(0);
  });
});

describe('AI Tutor Server Endpoints', () => {
  it('reports unconfigured AI status on /api/health and returns 503 on /api/ai/tutor when no key is set', async () => {
    const prevGemini = process.env.GEMINI_API_KEY;
    const prevOpenAI = process.env.OPENAI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    const app = createApp();
    const server = app.listen(0);
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const healthRes = await fetch(`${baseUrl}/api/health`);
      expect(healthRes.status).toBe(200);
      const healthJson = await healthRes.json();
      expect(healthJson).toEqual({
        ok: true,
        aiConfigured: false,
        provider: null,
        model: null,
      });

      const tutorRes = await fetch(`${baseUrl}/api/ai/tutor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'socratic',
          messages: [{ role: 'user', content: 'What is ReLU?' }],
        }),
      });
      expect(tutorRes.status).toBe(503);
      const tutorJson = await tutorRes.json();
      expect(tutorJson.error).toBe('AI_NOT_CONFIGURED');

      const genRes = await fetch(`${baseUrl}/api/ai/generate-challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topicCategory: 'Neural Networks', difficulty: 'Beginner' }),
      });
      expect(genRes.status).toBe(503);

      const matRes = await fetch(`${baseUrl}/api/ai/generate-materials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'flashcards', topicCategory: 'Transformers' }),
      });
      expect(matRes.status).toBe(503);

      const paperRes = await fetch(`${baseUrl}/api/ai/paper`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Test', text: 'Sample abstract' }),
      });
      expect(paperRes.status).toBe(503);

      const extractRes = await fetch(`${baseUrl}/api/paper/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      expect(extractRes.status).toBe(400);

      const createModRes = await fetch(`${baseUrl}/api/ai/create-module`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: 'Masked Autoencoders (MAE)' }),
      });
      expect(createModRes.status).toBe(503);

      const regenRes = await fetch(`${baseUrl}/api/ai/regenerate-lesson`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleTitle: 'MAE', lessonTitle: 'Patch Masking' }),
      });
      expect(regenRes.status).toBe(503);

      const badUrlRes = await fetch(`${baseUrl}/api/research/retrieve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: 'MAE', url: 'http://127.0.0.1:8787/secret' }),
      });
      expect(badUrlRes.status).toBe(400);
    } finally {
      server.close();
      if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
      if (prevOpenAI !== undefined) process.env.OPENAI_API_KEY = prevOpenAI;
    }
  });
});

describe('Phase 2 Adaptive Engine, Collections & Spaced Repetition', () => {
  it('validates all 5 challenge collections reference existing challenges', () => {
    expect(CHALLENGE_COLLECTIONS).toHaveLength(5);
    const ids = new Set(CHALLENGES.map((c) => c.id));
    for (const col of CHALLENGE_COLLECTIONS) {
      expect(col.challengeIds.length).toBeGreaterThanOrEqual(3);
      for (const cid of col.challengeIds) {
        expect(ids.has(cid)).toBe(true);
      }
    }
  });

  it('estimates mastery across 10 categories and detects repeated mistakes without using time spent as mastery', () => {
    const now = Date.now();
    const mastery = computeTopicMastery(
      [
        {
          lessonId: 'linear-algebra',
          status: 'completed',
          bookmarked: false,
          quizAnswers: { 'la-kc-1': 1, 'la-kc-2': 2 },
          lastOpenedAt: now,
          completedAt: now,
        },
        {
          lessonId: 'backpropagation',
          status: 'completed',
          bookmarked: false,
          quizAnswers: { 'bp-kc-1': 1, 'bp-kc-2': 1 },
          lastOpenedAt: now,
          completedAt: now,
        },
      ],
      [
        {
          challengeId: 'math-matmul-shapes',
          dateKey: '2026-12-12',
          passed: false,
          hintsUsed: 1,
          durationSec: 600,
          mistakeTag: 'tensor_dimensions',
          topicCategory: 'Linear Algebra',
          createdAt: now - 2000,
        },
        {
          challengeId: 'debug-pytorch-shape',
          dateKey: '2026-12-12',
          passed: false,
          hintsUsed: 1,
          durationSec: 600,
          mistakeTag: 'tensor_dimensions',
          topicCategory: 'Computer Vision',
          createdAt: now - 1000,
        },
        {
          challengeId: 'code-relu',
          dateKey: '2026-12-12',
          passed: true,
          hintsUsed: 0,
          topicCategory: 'Neural Networks',
          createdAt: now - 500,
        },
        {
          challengeId: 'code-perceptron',
          dateKey: '2026-12-12',
          passed: true,
          hintsUsed: 0,
          topicCategory: 'Neural Networks',
          createdAt: now,
        },
      ],
      []
    );

    expect(mastery).toHaveLength(TOPIC_CATEGORIES.length);
    const cv = mastery.find((m) => m.category === 'Computer Vision');
    const nn = mastery.find((m) => m.category === 'Neural Networks');
    expect(cv?.status).toBe('weak');
    expect(nn?.status).toBe('strong');

    const mistakes = detectRepeatedMistakes([
      {
        challengeId: 'math-matmul-shapes',
        dateKey: '2026-12-12',
        passed: false,
        hintsUsed: 0,
        mistakeTag: 'tensor_dimensions',
        createdAt: now,
      },
      {
        challengeId: 'debug-pytorch-shape',
        dateKey: '2026-12-12',
        passed: false,
        hintsUsed: 0,
        mistakeTag: 'tensor_dimensions',
        createdAt: now,
      },
    ]);
    expect(mistakes[0]?.tag).toBe('tensor_dimensions');
    expect(mistakes[0]?.message).toContain('tensor dimensions');
  });

  it('schedules SM-2 spaced repetition reviews and builds adaptive recommendations', () => {
    const now = Date.now();
    const item = {
      id: 'ch-code-relu',
      sourceType: 'challenge' as const,
      refId: 'code-relu',
      title: 'Implement ReLU',
      prompt: 'Implement ReLU',
      answerText: 'def relu...',
      explanation: 'max(0, x)',
      topicCategory: 'Neural Networks' as const,
      intervalDays: 1,
      easeFactor: 2.5,
      repetitions: 0,
      dueAt: now - 1000,
      reviewCount: 0,
      passCount: 0,
    };

    expect(getDueReviews([item], now)).toHaveLength(1);
    const good = computeNextReview(item, 'good', now);
    expect(good.repetitions).toBe(1);
    expect(good.intervalDays).toBe(1);
    expect(good.dueAt).toBeGreaterThan(now);

    const again = computeNextReview(good, 'again', now + 86400000);
    expect(again.repetitions).toBe(0);
    expect(again.intervalDays).toBe(1);
    expect(calculateRetentionRate([again])).toBe(50);

    const mastery = computeTopicMastery([], [], [item]);
    const recs = buildRecommendations({
      mastery,
      lessonProgress: [],
      attempts: [],
      reviewItems: [item],
      availableMinutes: 10,
    });
    expect(recs[0]?.kind).toBe('review');

    const adaptiveDaily = getAdaptiveDailyChallenge({
      challenges: CHALLENGES,
      mastery,
      dateKey: '2026-12-12',
      targetDifficulty: 'Beginner',
      manualDifficulty: 'Advanced',
    });
    expect(adaptiveDaily.difficulty).toBe('Hard');
  });
});

describe('Dynamic AI Module Validation & Trust', () => {
  it('sanitizes modules, flags unverified AI citations, and filters failing coding exercises', async () => {
    const verifiedRefs = [
      {
        id: 'arxiv-1',
        title: 'Masked Autoencoders Are Scalable Vision Learners',
        authors: ['Kaiming He'],
        year: 2021,
        url: 'https://arxiv.org/abs/2111.06377',
        source: 'arxiv' as const,
        verified: true,
      },
    ];

    const raw = {
      title: 'Masked Autoencoders (MAE)',
      description: 'Self-supervised masked patch reconstruction for Vision Transformers.',
      topicCategory: 'Computer Vision',
      relatedCurriculumIds: ['self-attention', 'nonexistent-lesson'],
      references: [
        {
          id: 'fake-ref',
          title: 'Hallucinated Paper 2099',
          url: 'https://fake-example.invalid/paper',
        },
      ],
      lessons: [
        {
          id: 'l1',
          title: 'Asymmetric Encoder-Decoder',
          provenance: 'original_paper_claim',
          content: 'MAE masks 75% of image patches.',
          referenceIds: ['arxiv-1', 'fake-ref'],
          knowledgeChecks: [
            {
              question: 'What fraction of patches does MAE typically mask?',
              options: ['15%', '75%', '5%'],
              correctIndex: 1,
              explanation: 'High masking ratio (75%) eliminates spatial redundancy.',
            },
          ],
        },
      ],
      codingChallenges: [
        {
          title: 'Passing Mask Ratio',
          prompt: 'Return kept count',
          starterCode: 'def kept(n):\n    pass',
          solutionCode: 'def kept(n):\n    return int(n * 0.25)',
          testCases: [{ id: 't1', name: '196 -> 49', testCode: 'assert kept(196) == 49' }],
        },
        {
          title: 'Broken Generated Exercise',
          prompt: 'Broken exercise',
          starterCode: 'pass',
          solutionCode: 'def broken():\n    return 0',
          testCases: [{ id: 't1', name: 'fails', testCode: 'assert broken() == 1' }],
        },
      ],
    };

    const sanitized = validateAndSanitizeModule({
      raw,
      verifiedReferences: verifiedRefs,
      mode: 'quick_learn',
    });

    expect(sanitized.relatedCurriculumIds).toEqual(['self-attention']);
    expect(sanitized.validationReport.verifiedSourcesCount).toBe(1);
    expect(sanitized.validationReport.unverifiedSourcesCount).toBe(1);
    const unverifiedRef = sanitized.references.find((r) => !r.verified);
    expect(unverifiedRef?.url).toBeUndefined();

    const validated = await validateModuleCodingChallenges(sanitized, async (code) => ({
      ok: true,
      passedAll: code.includes('0.25'),
      stdout: '',
      stderr: '',
      durationMs: 5,
      results: [],
    }));

    expect(validated.codingChallenges).toHaveLength(1);
    expect(validated.codingChallenges[0].title).toBe('Passing Mask Ratio');
    expect(validated.validationReport.codingTestsTotal).toBe(2);
    expect(validated.validationReport.codingTestsPassed).toBe(1);
  });
});
