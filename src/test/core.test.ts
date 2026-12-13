import { describe, expect, it } from 'vitest';
import { CHALLENGES } from '../data/challenges';
import { CHALLENGE_COLLECTIONS } from '../data/collections';
import { ALL_TOPICS, CURRICULUM_MODULES } from '../data/curriculum';
import { getAdaptiveDailyChallenge, getDailyChallenge } from '../data/dailyScheduler';
import { KNOWLEDGE_EDGES, KNOWLEDGE_NODES } from '../data/knowledgeGraph';
import {
  buildGraphWithCustomNodes,
  computeRoutedEdges,
  extractFirstPythonCode,
  getNodeRect,
  segmentIntersectsRect,
  traceLearningPath,
} from '../services/graphRouting';
import {
  ALL_ARCHITECTURE_BLUEPRINTS,
  getArchitectureBlock,
  getArchitectureById,
} from '../data/architectures';
import { ALL_LESSONS, getLessonById } from '../data/lessons';
import { CV_LESSONS } from '../data/lessons/cv';
import { FOUNDATIONS_LESSONS } from '../data/lessons/foundations';
import { NEURAL_NETWORKS_LESSONS } from '../data/lessons/neuralNetworks';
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
import { getAIRequestHeaders } from '../services/aiConfig';
import { getStoredTheme, setTheme, subscribeTheme, toggleTheme } from '../services/theme';
import { TOPIC_CATEGORIES } from '../types/adaptive';
// @ts-expect-error ESM server module without .d.ts
import { createApp } from '../../server/index.mjs';

declare const process: { env: Record<string, string | undefined> };

describe('Curriculum & Content Integrity', () => {
  it('defines all 8 modules and links every full lesson cleanly', () => {
    expect(CURRICULUM_MODULES).toHaveLength(8);
    const fullLessonTopics = ALL_TOPICS.filter((t) => t.hasFullLesson);
    expect(fullLessonTopics.length).toBe(ALL_LESSONS.length);

    for (const topic of fullLessonTopics) {
      const lesson = getLessonById(topic.id);
      expect(lesson).toBeDefined();
      expect(lesson?.knowledgeChecks.length).toBeGreaterThanOrEqual(2);
      expect(lesson?.content.length).toBeGreaterThan(200);
    }
  });

  it('delivers all 9 Computer Vision lessons as complete full lessons without placeholders', () => {
    const cvModuleIds = ['cv-foundations', 'cv-dense-prediction', 'cv-modern-vision'];
    const cvModules = CURRICULUM_MODULES.filter((m) => cvModuleIds.includes(m.id));
    expect(cvModules).toHaveLength(3);

    const cvTopics = cvModules.flatMap((m) => m.topics);
    expect(cvTopics).toHaveLength(9);
    expect(CV_LESSONS).toHaveLength(9);

    for (const topic of cvTopics) {
      expect(topic.hasFullLesson).toBe(true);
      const lesson = getLessonById(topic.id);
      expect(lesson).toBeDefined();
      expect(lesson?.moduleId).toBe(topic.moduleId);
      expect(lesson?.knowledgeChecks.length).toBeGreaterThanOrEqual(3);
      expect(lesson?.content).toContain('```python');
      expect(lesson?.content).toContain('torch');
      expect(lesson?.content).toContain('$$');
      expect(lesson?.content).not.toMatch(/TODO|Coming soon|Content queued/i);
    }

    const cvGraphNodes = KNOWLEDGE_NODES.filter(
      (n) => n.lessonId && cvTopics.some((t) => t.id === n.lessonId)
    );
    expect(cvGraphNodes).toHaveLength(9);
    for (const node of cvGraphNodes) {
      expect(getLessonById(node.lessonId!)).toBeDefined();
    }
  });

  it('delivers all 6 Phase 3A Math & ML Foundations lessons as complete full lessons without placeholders', () => {
    const mathModule = CURRICULUM_MODULES.find((m) => m.id === 'math-foundations');
    expect(mathModule).toBeDefined();
    for (const topic of mathModule!.topics) {
      expect(topic.hasFullLesson).toBe(true);
    }

    const expectedIds = [
      'matrix-operations',
      'calculus',
      'chain-rule',
      'probability-statistics',
      'loss-functions',
      'optimization',
    ];
    expect(FOUNDATIONS_LESSONS).toHaveLength(6);
    expect(FOUNDATIONS_LESSONS.map((l) => l.id)).toEqual(expectedIds);

    for (const topicId of expectedIds) {
      const topic = ALL_TOPICS.find((t) => t.id === topicId);
      expect(topic).toBeDefined();
      expect(topic?.hasFullLesson).toBe(true);

      const lesson = getLessonById(topicId);
      expect(lesson).toBeDefined();
      expect(lesson?.moduleId).toBe(topic?.moduleId);
      expect(lesson?.title).toBe(topic?.title);
      expect(lesson?.keyTakeaways.length).toBeGreaterThanOrEqual(4);
      expect(lesson?.knowledgeChecks.length).toBeGreaterThanOrEqual(3);
      for (const kc of lesson!.knowledgeChecks) {
        expect(kc.correctIndex).toBeGreaterThanOrEqual(0);
        expect(kc.correctIndex).toBeLessThan(kc.options.length);
      }
      expect(lesson?.content.length).toBeGreaterThan(1500);
      expect(lesson?.content).toContain('```python');
      expect(lesson?.content).toContain('numpy');
      expect(lesson?.content).toContain('$$');
      expect(lesson?.content).not.toMatch(/TODO|Coming soon|Content queued/i);
    }
  });

  it('delivers all 6 Phase 3B Neural Networks lessons as complete full lessons without placeholders', () => {
    const nnModule = CURRICULUM_MODULES.find((m) => m.id === 'neural-networks');
    expect(nnModule).toBeDefined();
    for (const topic of nnModule!.topics) {
      expect(topic.hasFullLesson).toBe(true);
    }

    const expectedIds = [
      'perceptron',
      'mlp',
      'activation-functions',
      'forward-propagation',
      'optimizers',
      'regularization',
    ];
    expect(NEURAL_NETWORKS_LESSONS).toHaveLength(6);
    expect(NEURAL_NETWORKS_LESSONS.map((l) => l.id)).toEqual(expectedIds);

    for (const topicId of expectedIds) {
      const topic = ALL_TOPICS.find((t) => t.id === topicId);
      expect(topic).toBeDefined();
      expect(topic?.hasFullLesson).toBe(true);

      const lesson = getLessonById(topicId);
      expect(lesson).toBeDefined();
      expect(lesson?.moduleId).toBe(topic?.moduleId);
      expect(lesson?.title).toBe(topic?.title);
      expect(lesson?.keyTakeaways.length).toBeGreaterThanOrEqual(4);
      expect(lesson?.knowledgeChecks.length).toBeGreaterThanOrEqual(3);
      for (const kc of lesson!.knowledgeChecks) {
        expect(kc.correctIndex).toBeGreaterThanOrEqual(0);
        expect(kc.correctIndex).toBeLessThan(kc.options.length);
      }
      expect(lesson?.content.length).toBeGreaterThan(1500);
      expect(lesson?.content).toContain('```python');
      expect(lesson?.content).toContain('numpy');
      expect(lesson?.content).toContain('$$');
      expect(lesson?.content).not.toMatch(/TODO|Coming soon|Content queued/i);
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

describe('BYOK AI Configuration & Header Precedence', () => {
  it('builds custom request headers for gemini, openai, and custom providers', () => {
    expect(
      getAIRequestHeaders({
        provider: 'gemini',
        model: 'gemini-2.5-pro',
        apiKey: '  AIza-test-key  ',
      })
    ).toEqual({
      'X-AI-Provider': 'gemini',
      'X-AI-Model': 'gemini-2.5-pro',
      'X-AI-API-Key': 'AIza-test-key',
    });

    expect(
      getAIRequestHeaders({
        provider: 'openai',
        model: 'gpt-4o',
        apiKey: 'sk-test',
        baseUrl: 'https://ignored.example.com',
      })
    ).toEqual({
      'X-AI-Provider': 'openai',
      'X-AI-Model': 'gpt-4o',
      'X-AI-API-Key': 'sk-test',
    });

    expect(
      getAIRequestHeaders({
        provider: 'custom',
        model: 'llama-3.3-70b',
        apiKey: 'custom-key',
        baseUrl: 'https://openrouter.ai/api/v1/',
      })
    ).toEqual({
      'X-AI-Provider': 'custom',
      'X-AI-Model': 'llama-3.3-70b',
      'X-AI-API-Key': 'custom-key',
      'X-AI-Base-URL': 'https://openrouter.ai/api/v1',
    });
  });

  it('honors BYOK headers on /api/health, prioritizes them over .env, and validates /api/ai/test', async () => {
    const prevGemini = process.env.GEMINI_API_KEY;
    const prevOpenAI = process.env.OPENAI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    const app = createApp();
    const server = app.listen(0);
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const geminiHealth = await fetch(`${baseUrl}/api/health`, {
        headers: {
          'X-AI-Provider': 'gemini',
          'X-AI-Model': 'gemini-2.5-pro',
          'X-AI-API-Key': 'user-gemini-key',
        },
      });
      expect(geminiHealth.status).toBe(200);
      expect(await geminiHealth.json()).toEqual({
        ok: true,
        aiConfigured: true,
        provider: 'gemini',
        model: 'gemini-2.5-pro',
      });

      const customHealth = await fetch(`${baseUrl}/api/health`, {
        headers: {
          'X-AI-Provider': 'custom',
          'X-AI-Model': 'deepseek-chat',
          'X-AI-API-Key': 'user-custom-key',
          'X-AI-Base-URL': 'https://api.deepseek.com/v1',
        },
      });
      expect(customHealth.status).toBe(200);
      expect(await customHealth.json()).toEqual({
        ok: true,
        aiConfigured: true,
        provider: 'custom',
        model: 'deepseek-chat',
      });

      // User BYOK headers override .env GEMINI_API_KEY
      process.env.GEMINI_API_KEY = 'env-gemini-key';
      const overrideHealth = await fetch(`${baseUrl}/api/health`, {
        headers: {
          'X-AI-Provider': 'openai',
          'X-AI-Model': 'gpt-4o',
          'X-AI-API-Key': 'user-openai-key',
        },
      });
      expect(overrideHealth.status).toBe(200);
      expect(await overrideHealth.json()).toEqual({
        ok: true,
        aiConfigured: true,
        provider: 'openai',
        model: 'gpt-4o',
      });

      // /api/ai/test validation when unconfigured and on invalid custom base URL
      delete process.env.GEMINI_API_KEY;
      const unconfiguredTest = await fetch(`${baseUrl}/api/ai/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      expect(unconfiguredTest.status).toBe(400);
      const unconfiguredJson = await unconfiguredTest.json();
      expect(unconfiguredJson.error).toBe('AI_NOT_CONFIGURED');

      const badBaseUrlTest = await fetch(`${baseUrl}/api/ai/test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-AI-Provider': 'custom',
          'X-AI-API-Key': 'custom-key',
          'X-AI-Base-URL': 'ftp://invalid-scheme.local',
        },
        body: JSON.stringify({}),
      });
      expect(badBaseUrlTest.status).toBe(400);
      const badBaseUrlJson = await badBaseUrlTest.json();
      expect(badBaseUrlJson.error).toBe('INVALID_BASE_URL');
    } finally {
      server.close();
      if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
      if (prevOpenAI !== undefined) process.env.OPENAI_API_KEY = prevOpenAI;
    }
  });
});

describe('Knowledge Graph Smart Routing, Pathfinding & Custom Nodes', () => {
  it('routes all edges with zero intersections against non-endpoint nodes', () => {
    const routed = computeRoutedEdges(KNOWLEDGE_NODES, KNOWLEDGE_EDGES);
    expect(routed).toHaveLength(KNOWLEDGE_EDGES.length);

    for (const edge of routed) {
      expect(edge.segments.length).toBeGreaterThanOrEqual(1);
      for (const node of KNOWLEDGE_NODES) {
        if (node.id === edge.from || node.id === edge.to) continue;
        const rect = getNodeRect(node, 2);
        for (const [p1, p2] of edge.segments) {
          expect(
            segmentIntersectsRect(p1, p2, rect),
            `Edge ${edge.key} intersected intermediate node ${node.id}`
          ).toBe(false);
        }
      }
    }
  });

  it('traces transitive learning paths in topological order and computes total minutes', () => {
    const path = traceLearningPath('vit', KNOWLEDGE_NODES, KNOWLEDGE_EDGES);
    expect(path.nodeIds.has('vit')).toBe(true);
    expect(path.nodeIds.has('resnet')).toBe(true);
    expect(path.nodeIds.has('self-attention')).toBe(true);
    expect(path.nodeIds.has('linear-algebra')).toBe(true);
    expect(path.edgeKeys.has('resnet->vit')).toBe(true);
    expect(path.edgeKeys.has('self-attention->vit')).toBe(true);
    expect(path.totalMinutes).toBeGreaterThan(40);

    for (let i = 1; i < path.orderedNodes.length; i++) {
      expect(path.orderedNodes[i].tier).toBeGreaterThanOrEqual(path.orderedNodes[i - 1].tier);
    }
  });

  it('appends custom DynamicModule nodes linked to parentNodeId and extracts Python Lab snippets', () => {
    const customMod = validateAndSanitizeModule({
      raw: {
        id: 'dino-v2',
        title: 'DINOv2 Self-Distillation',
        description: 'Self-supervised ViT features.',
        topicCategory: 'Computer Vision',
        lessons: [
          {
            id: 'l1',
            title: 'DINO Overview',
            content: 'Detailed explanation of self-distillation.',
          },
        ],
      },
      verifiedReferences: [],
      mode: 'quick_learn',
      parentNodeId: 'ssl',
    });

    const expanded = buildGraphWithCustomNodes(KNOWLEDGE_NODES, KNOWLEDGE_EDGES, [customMod]);
    expect(expanded.nodes).toHaveLength(KNOWLEDGE_NODES.length + 1);
    const customNode = expanded.nodes.find((n) => n.id === 'custom-dino-v2');
    expect(customNode?.isCustom).toBe(true);
    expect(customNode?.tier).toBe(5);
    expect(expanded.edges.some((e) => e.from === 'ssl' && e.to === 'custom-dino-v2')).toBe(true);

    const vitCode = extractFirstPythonCode('vision-transformer', 'concept-cnn-vit');
    expect(vitCode).toContain('import torch');
  });
});

describe('Dual Theme Store (Warm Cream & Warm Forest)', () => {
  it('defaults to cream, switches via setTheme and toggleTheme, and notifies subscribers', () => {
    expect(getStoredTheme()).toBe('cream');
    let calls = 0;
    const unsub = subscribeTheme(() => {
      calls += 1;
    });

    expect(setTheme('forest')).toBe('forest');
    expect(getStoredTheme()).toBe('forest');
    expect(toggleTheme()).toBe('cream');
    expect(getStoredTheme()).toBe('cream');
    expect(calls).toBe(2);

    unsub();
  });
});

describe('Phase 5 Architecture Blueprints & Researcher-Intuitive Audit', () => {
  it('defines all 7 architecture blueprints with complete 4-layer Researcher-Intuitive blocks', () => {
    const expectedArchIds = [
      'vit',
      'mlp-backprop',
      'resnet-block',
      'unet',
      'fpn-detector',
      'mae',
      'clip-vlm',
    ];
    expect(ALL_ARCHITECTURE_BLUEPRINTS).toHaveLength(7);
    for (const archId of expectedArchIds) {
      const bp = getArchitectureById(archId);
      expect(bp).toBeDefined();
      expect(getLessonById(bp!.lessonId)).toBeDefined();
      expect(bp!.blocks.length).toBeGreaterThanOrEqual(4);

      for (const block of bp!.blocks) {
        expect(block.label.trim().length).toBeGreaterThan(0);
        expect(block.operation.trim().length).toBeGreaterThan(0);
        expect(block.outputShape.trim().length).toBeGreaterThan(0);
        expect(block.mentalModel.trim().length).toBeGreaterThan(40);
        expect(block.shapeTrace.length).toBeGreaterThanOrEqual(2);
        expect(block.mathLatex).toContain('$$');
        expect(block.pytorchCode).toContain('torch');
        expect(block.researchTradeoffs.length).toBeGreaterThanOrEqual(2);
        expect(getArchitectureBlock(archId, block.id)?.block.id).toBe(block.id);
      }
    }
  });

  it('provides 11 individually clickable ViT blocks (5 main flow + 6 internal encoder sub-blocks)', () => {
    const vit = getArchitectureById('vit');
    expect(vit).toBeDefined();
    expect(vit!.blocks).toHaveLength(11);
    for (const blockId of [
      'vit-input',
      'vit-patch-embed',
      'vit-cls-pos',
      'vit-encoder-block',
      'vit-mlp-head',
      'vit-ln1',
      'vit-mhsa',
      'vit-res1',
      'vit-ln2',
      'vit-ffn',
      'vit-res2',
    ]) {
      expect(getArchitectureBlock('vit', blockId)).toBeDefined();
    }
  });

  it('resolves every {{arch:<id>}} marker in all lessons and verifies 4-layer DL & CV audits', () => {
    const archMarkerRegex = /\{\{arch:([a-z0-9-]+)\}\}/gi;
    let totalArchMarkers = 0;

    for (const lesson of ALL_LESSONS) {
      for (const match of lesson.content.matchAll(archMarkerRegex)) {
        totalArchMarkers += 1;
        expect(getArchitectureById(match[1])).toBeDefined();
      }
    }
    expect(totalArchMarkers).toBeGreaterThanOrEqual(7);

    const auditedIds = [
      'perceptron',
      'mlp',
      'activation-functions',
      'forward-propagation',
      'backpropagation',
      'optimizers',
      'regularization',
      'image-representation',
      'convolution',
      'resnet',
      'object-detection',
      'modern-detectors',
      'image-segmentation',
      'vision-transformer',
      'self-supervised-learning',
      'multimodal-learning',
    ];
    for (const id of auditedIds) {
      const lesson = getLessonById(id);
      expect(lesson).toBeDefined();
      expect(lesson!.knowledgeChecks.length).toBeGreaterThanOrEqual(3);
      expect(lesson!.content).toContain('1. Mental Model & Failure Mode');
      expect(lesson!.content).toContain('2. Step-by-Step Tensor Shape Trace');
      expect(lesson!.content).toContain('3. Annotated Mathematics');
      expect(lesson!.content).toContain('4. Minimal PyTorch & Research Tradeoffs');
      expect(lesson!.content).toContain('torch');
      expect(lesson!.content).toContain('$$');
      expect(lesson!.content).not.toMatch(/TODO|Coming soon|Content queued/i);
    }
  });
});
