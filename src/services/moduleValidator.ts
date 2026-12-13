import { ALL_TOPICS } from '../data/curriculum';
import { TOPIC_CATEGORIES, type TopicCategory } from '../types/adaptive';
import type {
  ChoiceChallenge,
  CodingChallenge,
  CodingTestCase,
  NumericChallenge,
} from '../types/challenge';
import type { DifficultyLevel, KnowledgeCheck } from '../types/curriculum';
import type {
  ClaimProvenance,
  DynamicLesson,
  DynamicModule,
  GenerationMode,
  ModuleReference,
  TopicClassification,
} from '../types/dynamicModule';
import type { TestExecutionResult } from '../types/python';

const VALID_LESSON_IDS = new Set(ALL_TOPICS.map((t) => t.id));
const VALID_DIFFICULTIES: DifficultyLevel[] = [
  'Foundational',
  'Intermediate',
  'Advanced',
];

function asString(val: unknown, fallback = ''): string {
  return typeof val === 'string' && val.trim() ? val.trim() : fallback;
}

function asStringArray(val: unknown, fallback: string[] = []): string[] {
  if (!Array.isArray(val)) return fallback;
  return val
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
}

function normalizeUrlKey(url?: string): string {
  return (url ?? '').trim().replace(/\/+$/, '').toLowerCase();
}

function sanitizeKnowledgeCheck(raw: any, index: number, prefix: string): KnowledgeCheck | null {
  if (!raw || typeof raw !== 'object') return null;
  const question = asString(raw.question);
  const options = asStringArray(raw.options);
  if (!question || options.length < 2) return null;
  const idx = Number(raw.correctIndex);
  const correctIndex = Number.isInteger(idx) && idx >= 0 && idx < options.length ? idx : 0;
  return {
    id: asString(raw.id, `${prefix}-kc-${index + 1}`),
    question,
    options,
    correctIndex,
    explanation: asString(raw.explanation, 'Review the lesson explanation above.'),
  };
}

export function sanitizeLesson(
  raw: any,
  index: number,
  moduleId: string,
  validRefIds: Set<string>
): DynamicLesson | null {
  if (!raw || typeof raw !== 'object') return null;
  const title = asString(raw.title);
  const content = asString(raw.content);
  if (!title || !content) return null;

  const provenance: ClaimProvenance =
    raw.provenance === 'original_paper_claim' ||
    raw.provenance === 'established_background' ||
    raw.provenance === 'ai_interpretation'
      ? raw.provenance
      : 'ai_interpretation';

  const checks = Array.isArray(raw.knowledgeChecks)
    ? raw.knowledgeChecks
        .map((kc: any, i: number) => sanitizeKnowledgeCheck(kc, i, `${moduleId}-l${index + 1}`))
        .filter((x: KnowledgeCheck | null): x is KnowledgeCheck => x !== null)
    : [];

  const refIds = asStringArray(raw.referenceIds).filter((id) => validRefIds.has(id));

  return {
    id: asString(raw.id, `${moduleId}-lesson-${index + 1}`),
    title,
    subtitle: asString(raw.subtitle, 'AI-structured study lesson'),
    estimatedMinutes: Math.max(3, Math.min(30, Number(raw.estimatedMinutes) || 6)),
    provenance,
    keyTakeaways: asStringArray(raw.keyTakeaways, ['Review the core concepts and equations.']).slice(0, 5),
    content,
    knowledgeChecks: checks,
    referenceIds: refIds,
  };
}

function sanitizeCodingChallenge(raw: any, index: number, moduleId: string): CodingChallenge | null {
  if (!raw || typeof raw !== 'object') return null;
  const title = asString(raw.title);
  const prompt = asString(raw.prompt);
  const solutionCode = typeof raw.solutionCode === 'string' ? raw.solutionCode : '';
  const testCases: CodingTestCase[] = Array.isArray(raw.testCases)
    ? raw.testCases
        .map((tc: any, i: number) => ({
          id: asString(tc?.id, `tc-${i + 1}`),
          name: asString(tc?.name, `Test case ${i + 1}`),
          testCode: typeof tc?.testCode === 'string' ? tc.testCode : '',
        }))
        .filter((tc: CodingTestCase) => tc.testCode.trim().length > 0)
    : [];

  if (!title || !prompt || !solutionCode.trim() || testCases.length === 0) {
    return null;
  }

  return {
    id: `${moduleId}-code-${index + 1}`,
    title,
    category: 'Coding',
    difficulty:
      raw.difficulty === 'Easy' || raw.difficulty === 'Medium' || raw.difficulty === 'Hard'
        ? raw.difficulty
        : 'Medium',
    estimatedMinutes: Math.max(3, Math.min(20, Number(raw.estimatedMinutes) || 6)),
    tags: asStringArray(raw.tags, ['Dynamic']),
    mode: 'python',
    prompt,
    starterCode:
      typeof raw.starterCode === 'string' && raw.starterCode.trim()
        ? raw.starterCode
        : '# Implement your solution\n',
    solutionCode,
    testCases,
    hints: asStringArray(raw.hints, ['Break the calculation into clear steps.']),
    explanation: asString(raw.explanation, 'Compare your solution against the test assertions.'),
  };
}

function sanitizeChoiceChallenge(
  raw: any,
  index: number,
  moduleId: string,
  category: 'Concept' | 'Mathematics'
): ChoiceChallenge | null {
  if (!raw || typeof raw !== 'object') return null;
  const title = asString(raw.title);
  const prompt = asString(raw.prompt);
  const options: Array<{ id: string; label: string }> = Array.isArray(raw.options)
    ? raw.options
        .map((o: any, i: number) => ({
          id: asString(o?.id, String.fromCharCode(97 + i)),
          label: asString(o?.label),
        }))
        .filter((o: { id: string; label: string }) => o.label.length > 0)
    : [];
  const correctOptionId = asString(raw.correctOptionId);
  if (!title || !prompt || options.length < 2 || !options.some((o) => o.id === correctOptionId)) {
    return null;
  }

  return {
    id: `${moduleId}-${category.toLowerCase()}-${index + 1}`,
    title,
    category,
    difficulty:
      raw.difficulty === 'Easy' || raw.difficulty === 'Medium' || raw.difficulty === 'Hard'
        ? raw.difficulty
        : 'Medium',
    estimatedMinutes: Math.max(2, Math.min(15, Number(raw.estimatedMinutes) || 4)),
    tags: asStringArray(raw.tags, [category]),
    mode: 'choice',
    prompt,
    options,
    correctOptionId,
    hints: asStringArray(raw.hints, ['Revisit the key equations in the module lessons.']),
    explanation: asString(raw.explanation, 'See the lesson explanation for details.'),
  };
}

function sanitizeNumericExercise(raw: any, index: number, moduleId: string): NumericChallenge | null {
  if (!raw || typeof raw !== 'object') return null;
  const title = asString(raw.title);
  const prompt = asString(raw.prompt);
  const expectedAnswers = asStringArray(raw.expectedAnswers);
  if (!title || !prompt || expectedAnswers.length === 0) return null;

  return {
    id: `${moduleId}-math-${index + 1}`,
    title,
    category: 'Mathematics',
    difficulty:
      raw.difficulty === 'Easy' || raw.difficulty === 'Medium' || raw.difficulty === 'Hard'
        ? raw.difficulty
        : 'Medium',
    estimatedMinutes: Math.max(2, Math.min(15, Number(raw.estimatedMinutes) || 4)),
    tags: asStringArray(raw.tags, ['Mathematics']),
    mode: 'numeric',
    prompt,
    expectedAnswers,
    placeholder: asString(raw.placeholder, 'Enter numeric answer'),
    hints: asStringArray(raw.hints, ['Write down each intermediate step carefully.']),
    explanation: asString(raw.explanation, 'Check your arithmetic and units.'),
  };
}

export function validateAndSanitizeModule(params: {
  raw: any;
  verifiedReferences: ModuleReference[];
  mode: GenerationMode;
  topicClassification?: TopicClassification;
  collectionName?: string;
  parentNodeId?: string;
}): DynamicModule {
  const { raw, verifiedReferences, mode, topicClassification, collectionName, parentNodeId } = params;
  const now = Date.now();
  const id = asString(raw?.id, `dyn-${now}`);
  const warnings: string[] = [];

  // Build verified reference set so hallucinated URLs are never presented as verified
  const verifiedUrlSet = new Set(
    verifiedReferences.map((r) => normalizeUrlKey(r.url)).filter(Boolean)
  );
  const references: ModuleReference[] = [...verifiedReferences];

  if (Array.isArray(raw?.references)) {
    for (const r of raw.references) {
      if (!r || typeof r !== 'object') continue;
      const rTitle = asString(r.title);
      const rUrl = asString(r.url);
      if (!rTitle) continue;
      const alreadyVerified =
        (rUrl && verifiedUrlSet.has(normalizeUrlKey(rUrl))) ||
        verifiedReferences.some(
          (vr) => vr.title.toLowerCase() === rTitle.toLowerCase()
        );
      if (alreadyVerified) continue;

      // Any reference not backed by our retrieval pipeline is explicitly flagged unverified and stripped of unverified URL
      warnings.push(`Unverified AI-cited reference "${rTitle}" marked as unverified.`);
      references.push({
        id: asString(r.id, `ref-unverified-${references.length + 1}`),
        title: rTitle,
        authors: asStringArray(r.authors),
        year: r.year,
        source: 'unverified',
        verified: false,
        abstract: asString(r.abstract),
      });
    }
  }

  if (verifiedReferences.length === 0) {
    warnings.push(
      'No external sources were verified; module content is labeled as AI-generated background knowledge.'
    );
  }

  const validRefIds = new Set(references.map((r) => r.id));

  const lessons: DynamicLesson[] = Array.isArray(raw?.lessons)
    ? raw.lessons
        .map((l: any, i: number) => sanitizeLesson(l, i, id, validRefIds))
        .filter((x: DynamicLesson | null): x is DynamicLesson => x !== null)
    : [];

  if (lessons.length === 0) {
    throw new Error('Generated module did not contain any valid lessons.');
  }

  const codingChallenges = Array.isArray(raw?.codingChallenges)
    ? raw.codingChallenges
        .map((c: any, i: number) => sanitizeCodingChallenge(c, i, id))
        .filter((x: CodingChallenge | null): x is CodingChallenge => x !== null)
    : [];

  const conceptQuizzes = Array.isArray(raw?.conceptQuizzes)
    ? raw.conceptQuizzes
        .map((q: any, i: number) => sanitizeChoiceChallenge(q, i, id, 'Concept'))
        .filter((x: ChoiceChallenge | null): x is ChoiceChallenge => x !== null)
    : [];

  const mathExercises = Array.isArray(raw?.mathExercises)
    ? raw.mathExercises
        .map((m: any, i: number) =>
          m?.mode === 'numeric' || Array.isArray(m?.expectedAnswers)
            ? sanitizeNumericExercise(m, i, id)
            : sanitizeChoiceChallenge(m, i, id, 'Mathematics')
        )
        .filter(
          (x: ChoiceChallenge | NumericChallenge | null): x is ChoiceChallenge | NumericChallenge =>
            x !== null
        )
    : [];

  const rawCategory = asString(raw?.topicCategory, 'Neural Networks') as TopicCategory;
  const topicCategory: TopicCategory = TOPIC_CATEGORIES.includes(rawCategory)
    ? rawCategory
    : 'Neural Networks';

  const rawDiff = asString(raw?.difficulty, 'Intermediate') as DifficultyLevel;
  const difficulty: DifficultyLevel = VALID_DIFFICULTIES.includes(rawDiff)
    ? rawDiff
    : 'Intermediate';

  const classification: TopicClassification =
    topicClassification ??
    (raw?.topicClassification === 'established_concept' ||
    raw?.topicClassification === 'recent_research' ||
    raw?.topicClassification === 'ambiguous_term'
      ? raw.topicClassification
      : verifiedReferences.length > 0
      ? 'recent_research'
      : 'established_concept');

  const relatedCurriculumIds = asStringArray(raw?.relatedCurriculumIds).filter((lid) =>
    VALID_LESSON_IDS.has(lid)
  );

  const verifiedSourcesCount = references.filter((r) => r.verified).length;
  const unverifiedSourcesCount = references.length - verifiedSourcesCount;

  return {
    id,
    title: asString(raw?.title, 'Custom Deep Learning Module'),
    description: asString(raw?.description, 'Dynamically generated learning module.'),
    mode,
    topicCategory,
    topicClassification: classification,
    learningObjectives: asStringArray(raw?.learningObjectives, [
      'Understand core principles and practical applications.',
    ]),
    difficulty,
    estimatedMinutes: Math.max(
      10,
      Number(raw?.estimatedMinutes) ||
        lessons.reduce((sum, l) => sum + l.estimatedMinutes, 0)
    ),
    prerequisites: asStringArray(raw?.prerequisites),
    relatedCurriculumIds,
    ...(parentNodeId ? { parentNodeId } : {}),
    collectionName: asString(collectionName || raw?.collectionName, topicCategory),
    lessons,
    codingChallenges,
    conceptQuizzes,
    mathExercises,
    references,
    notes: '',
    createdAt: now,
    updatedAt: now,
    contentVersion: 1,
    generationStatus: 'validated',
    validationReport: {
      schemaValid: true,
      verifiedSourcesCount,
      unverifiedSourcesCount,
      codingTestsTotal: codingChallenges.length,
      codingTestsPassed: 0,
      warnings,
    },
  };
}

export async function validateModuleCodingChallenges(
  module: DynamicModule,
  runTestsFn: (
    userCode: string,
    testCases: CodingTestCase[]
  ) => Promise<TestExecutionResult>
): Promise<DynamicModule> {
  if (module.codingChallenges.length === 0) {
    return module;
  }

  const passedChallenges: CodingChallenge[] = [];
  const warnings = [...module.validationReport.warnings];

  for (const ch of module.codingChallenges) {
    try {
      const res = await runTestsFn(ch.solutionCode, ch.testCases);
      if (res.passedAll) {
        passedChallenges.push(ch);
      } else {
        warnings.push(
          `Excluded coding exercise "${ch.title}" because its reference solution failed automated Pyodide validation.`
        );
      }
    } catch {
      warnings.push(
        `Excluded coding exercise "${ch.title}" due to Python runtime validation error.`
      );
    }
  }

  return {
    ...module,
    codingChallenges: passedChallenges,
    validationReport: {
      ...module.validationReport,
      codingTestsTotal: module.codingChallenges.length,
      codingTestsPassed: passedChallenges.length,
      warnings,
    },
  };
}
