import {
  db,
  type ActivityType,
  type GeneratedChallengeRecord,
  type PaperRecord,
  type ReviewItemRecord,
  type SnippetRecord,
  type StudyMaterialRecord,
} from './database';
import type { TopicCategory } from '../types/adaptive';
import type { DynamicModule } from '../types/dynamicModule';

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateStreakFromDates(dateKeys: string[], today: Date = new Date()): number {
  const unique = new Set(dateKeys);
  if (unique.size === 0) return 0;

  const todayKey = getLocalDateKey(today);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterday);

  // Streak stays alive if user practiced today OR yesterday
  let cursor = new Date(today);
  if (!unique.has(todayKey)) {
    if (!unique.has(yesterdayKey)) {
      return 0;
    }
    cursor = yesterday;
  }

  let streak = 0;
  while (unique.has(getLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export async function recordActivity(
  type: ActivityType,
  refId: string,
  title: string
): Promise<void> {
  const now = Date.now();
  const dateKey = getLocalDateKey(new Date(now));
  await db.activityLog.add({
    type,
    refId,
    title,
    dateKey,
    timestamp: now,
  });
}

export async function markLessonOpened(lessonId: string, title: string): Promise<void> {
  const existing = await db.lessonProgress.get(lessonId);
  const now = Date.now();
  if (!existing) {
    await db.lessonProgress.put({
      lessonId,
      status: 'in_progress',
      bookmarked: false,
      quizAnswers: {},
      lastOpenedAt: now,
    });
  } else {
    await db.lessonProgress.update(lessonId, {
      lastOpenedAt: now,
      status: existing.status === 'not_started' ? 'in_progress' : existing.status,
    });
  }
  await recordActivity('lesson', lessonId, `Opened ${title}`);
}

export async function toggleLessonBookmark(lessonId: string): Promise<boolean> {
  const existing = await db.lessonProgress.get(lessonId);
  const nextBookmarked = !(existing?.bookmarked ?? false);
  const now = Date.now();
  if (!existing) {
    await db.lessonProgress.put({
      lessonId,
      status: 'not_started',
      bookmarked: nextBookmarked,
      quizAnswers: {},
      lastOpenedAt: now,
    });
  } else {
    await db.lessonProgress.update(lessonId, { bookmarked: nextBookmarked });
  }
  return nextBookmarked;
}

export async function saveKnowledgeCheckAnswer(
  lessonId: string,
  checkId: string,
  optionIndex: number
): Promise<void> {
  const existing = await db.lessonProgress.get(lessonId);
  const now = Date.now();
  const nextQuiz = { ...(existing?.quizAnswers ?? {}), [checkId]: optionIndex };
  if (!existing) {
    await db.lessonProgress.put({
      lessonId,
      status: 'in_progress',
      bookmarked: false,
      quizAnswers: nextQuiz,
      lastOpenedAt: now,
    });
  } else {
    await db.lessonProgress.update(lessonId, {
      quizAnswers: nextQuiz,
      lastOpenedAt: now,
    });
  }
}

export async function markLessonCompleted(
  lessonId: string,
  title: string,
  completed = true
): Promise<void> {
  const existing = await db.lessonProgress.get(lessonId);
  const now = Date.now();
  await db.lessonProgress.put({
    lessonId,
    status: completed ? 'completed' : 'in_progress',
    bookmarked: existing?.bookmarked ?? false,
    quizAnswers: existing?.quizAnswers ?? {},
    lastOpenedAt: now,
    completedAt: completed ? now : undefined,
  });
  if (completed) {
    await recordActivity('lesson', lessonId, `Completed ${title}`);
  }
}

export async function saveChallengeAttempt(params: {
  challengeId: string;
  title: string;
  passed: boolean;
  submittedCode?: string;
  submittedAnswer?: string;
  hintsUsed: number;
  durationSec?: number;
  mistakeTag?: string;
  topicCategory?: TopicCategory;
}): Promise<void> {
  const now = Date.now();
  const dateKey = getLocalDateKey(new Date(now));
  await db.challengeAttempts.add({
    challengeId: params.challengeId,
    dateKey,
    passed: params.passed,
    submittedCode: params.submittedCode,
    submittedAnswer: params.submittedAnswer,
    hintsUsed: params.hintsUsed,
    durationSec: params.durationSec,
    mistakeTag: params.mistakeTag,
    topicCategory: params.topicCategory,
    createdAt: now,
  });
  await recordActivity(
    'challenge',
    params.challengeId,
    `${params.passed ? 'Solved' : 'Attempted'} ${params.title}`
  );
}

const DEFAULT_STARTER_SNIPPET: SnippetRecord = {
  id: 'snippet-welcome',
  title: 'Matrix & ReLU Scratchpad',
  code: `import numpy as np

# 1. Define a tiny 2-layer forward pass
x = np.array([1.2, -0.7, 0.4])
W = np.array([
    [0.5, -0.3, 0.8],
    [-0.4, 0.9, 0.2],
])
b = np.array([0.1, -0.2])

def relu(z):
    return np.maximum(0, z)

z = W @ x + b
a = relu(z)

print("Input x:", x)
print("Pre-activation z:", np.round(z, 4))
print("ReLU(z):", np.round(a, 4))
`,
  createdAt: 1700000000000,
  updatedAt: 1700000000000,
};

export async function ensureDefaultSnippets(): Promise<void> {
  const count = await db.snippets.count();
  if (count === 0) {
    const now = Date.now();
    await db.snippets.put({
      ...DEFAULT_STARTER_SNIPPET,
      createdAt: now,
      updatedAt: now,
    });
  }
}

export async function saveSnippet(snippet: SnippetRecord): Promise<void> {
  await db.snippets.put({
    ...snippet,
    updatedAt: Date.now(),
  });
}

export async function deleteSnippet(id: string): Promise<void> {
  await db.snippets.delete(id);
}

export async function setPref(key: string, value: string | number | boolean): Promise<void> {
  await db.userPrefs.put({ key, value });
}

export async function getPref<T extends string | number | boolean>(
  key: string,
  fallback: T
): Promise<T> {
  const rec = await db.userPrefs.get(key);
  return rec ? (rec.value as T) : fallback;
}

export async function recordExecutionRun(params: {
  snippetId: string;
  snippetTitle: string;
  code: string;
  ok: boolean;
  stdout: string;
  stderr: string;
  durationMs: number;
}): Promise<void> {
  await db.executionHistory.add({
    ...params,
    stdout: params.stdout.slice(0, 4000),
    stderr: params.stderr.slice(0, 2000),
    timestamp: Date.now(),
  });
  const count = await db.executionHistory.count();
  if (count > 40) {
    const oldest = await db.executionHistory.orderBy('timestamp').limit(count - 40).toArray();
    const ids = oldest.map((r) => r.id).filter((id): id is number => id !== undefined);
    if (ids.length > 0) {
      await db.executionHistory.bulkDelete(ids);
    }
  }
}

export async function upsertReviewItem(item: ReviewItemRecord): Promise<void> {
  await db.reviewItems.put(item);
}

export async function saveGeneratedChallenge(record: GeneratedChallengeRecord): Promise<void> {
  await db.generatedChallenges.put(record);
}

export async function saveStudyMaterial(record: StudyMaterialRecord): Promise<void> {
  await db.studyMaterials.put(record);
}

export async function savePaperRecord(record: PaperRecord): Promise<void> {
  await db.papers.put({
    ...record,
    updatedAt: Date.now(),
  });
}

export async function deletePaperRecord(id: string): Promise<void> {
  await db.papers.delete(id);
}

export async function saveDynamicModule(mod: DynamicModule): Promise<void> {
  await db.dynamicModules.put({
    ...mod,
    updatedAt: Date.now(),
  });
}

export async function updateDynamicModuleMeta(
  id: string,
  patch: Partial<
    Pick<
      DynamicModule,
      'title' | 'description' | 'collectionName' | 'notes' | 'lessons' | 'references' | 'contentVersion'
    >
  >
): Promise<void> {
  await db.dynamicModules.update(id, {
    ...patch,
    updatedAt: Date.now(),
  });
}

export async function deleteDynamicModule(id: string): Promise<void> {
  await db.dynamicModules.delete(id);
}

export async function resetAllLocalData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.lessonProgress,
      db.challengeAttempts,
      db.snippets,
      db.activityLog,
      db.userPrefs,
      db.reviewItems,
      db.generatedChallenges,
      db.studyMaterials,
      db.executionHistory,
      db.papers,
      db.dynamicModules,
    ],
    async () => {
      await db.lessonProgress.clear();
      await db.challengeAttempts.clear();
      await db.snippets.clear();
      await db.activityLog.clear();
      await db.userPrefs.clear();
      await db.reviewItems.clear();
      await db.generatedChallenges.clear();
      await db.studyMaterials.clear();
      await db.executionHistory.clear();
      await db.papers.clear();
      await db.dynamicModules.clear();
    }
  );
  await ensureDefaultSnippets();
}
