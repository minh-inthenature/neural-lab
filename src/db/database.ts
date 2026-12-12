import Dexie, { type Table } from 'dexie';
import type {
  AdaptiveDifficulty,
  PaperAnalysisData,
  StudyMaterialContent,
  TopicCategory,
} from '../types/adaptive';
import type { Challenge } from '../types/challenge';
import type { DynamicModule } from '../types/dynamicModule';

export type LessonStatus = 'not_started' | 'in_progress' | 'completed';

export interface LessonProgressRecord {
  lessonId: string;
  status: LessonStatus;
  bookmarked: boolean;
  quizAnswers: Record<string, number>;
  lastOpenedAt: number;
  completedAt?: number;
}

export interface ChallengeAttemptRecord {
  id?: number;
  challengeId: string;
  dateKey: string;
  passed: boolean;
  submittedCode?: string;
  submittedAnswer?: string;
  hintsUsed: number;
  durationSec?: number;
  mistakeTag?: string;
  topicCategory?: TopicCategory;
  createdAt: number;
}

export interface SnippetRecord {
  id: string;
  title: string;
  code: string;
  category?: string;
  createdAt: number;
  updatedAt: number;
}

export type ActivityType = 'lesson' | 'challenge' | 'python' | 'review' | 'paper';

export interface ActivityLogRecord {
  id?: number;
  type: ActivityType;
  refId: string;
  title: string;
  dateKey: string;
  timestamp: number;
}

export interface UserPrefRecord {
  key: string;
  value: string | number | boolean;
}

export interface ReviewItemRecord {
  id: string;
  sourceType: 'challenge' | 'knowledge_check' | 'flashcard';
  refId: string;
  title: string;
  prompt: string;
  answerText: string;
  explanation: string;
  topicCategory: TopicCategory;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  dueAt: number;
  lastReviewedAt?: number;
  lastPassed?: boolean;
  reviewCount: number;
  passCount: number;
}

export interface GeneratedChallengeRecord {
  id: string;
  topicCategory: TopicCategory;
  difficulty: AdaptiveDifficulty;
  validated: boolean;
  challenge: Challenge;
  createdAt: number;
}

export interface StudyMaterialRecord {
  id: string;
  type: 'flashcards' | 'summary' | 'quiz';
  topicCategory: TopicCategory;
  title: string;
  content: StudyMaterialContent;
  createdAt: number;
}

export interface ExecutionHistoryRecord {
  id?: number;
  snippetId: string;
  snippetTitle: string;
  code: string;
  ok: boolean;
  stdout: string;
  stderr: string;
  durationMs: number;
  timestamp: number;
}

export interface PaperRecord {
  id: string;
  title: string;
  fileName?: string;
  rawText: string;
  pageCount?: number;
  analysis?: PaperAnalysisData;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export class NeuralLabDB extends Dexie {
  lessonProgress!: Table<LessonProgressRecord, string>;
  challengeAttempts!: Table<ChallengeAttemptRecord, number>;
  snippets!: Table<SnippetRecord, string>;
  activityLog!: Table<ActivityLogRecord, number>;
  userPrefs!: Table<UserPrefRecord, string>;
  reviewItems!: Table<ReviewItemRecord, string>;
  generatedChallenges!: Table<GeneratedChallengeRecord, string>;
  studyMaterials!: Table<StudyMaterialRecord, string>;
  executionHistory!: Table<ExecutionHistoryRecord, number>;
  papers!: Table<PaperRecord, string>;
  dynamicModules!: Table<DynamicModule, string>;

  constructor() {
    super('NeuralLabDB');
    this.version(1).stores({
      lessonProgress: 'lessonId, status, bookmarked, lastOpenedAt',
      challengeAttempts: '++id, challengeId, dateKey, passed, createdAt',
      snippets: 'id, updatedAt',
      activityLog: '++id, type, refId, dateKey, timestamp',
      userPrefs: 'key',
    });
    this.version(2).stores({
      lessonProgress: 'lessonId, status, bookmarked, lastOpenedAt',
      challengeAttempts: '++id, challengeId, dateKey, passed, topicCategory, createdAt',
      snippets: 'id, updatedAt',
      activityLog: '++id, type, refId, dateKey, timestamp',
      userPrefs: 'key',
      reviewItems: 'id, sourceType, topicCategory, dueAt',
      generatedChallenges: 'id, topicCategory, difficulty, createdAt',
      studyMaterials: 'id, type, topicCategory, createdAt',
      executionHistory: '++id, snippetId, timestamp',
      papers: 'id, updatedAt',
    });
    this.version(3).stores({
      lessonProgress: 'lessonId, status, bookmarked, lastOpenedAt',
      challengeAttempts: '++id, challengeId, dateKey, passed, topicCategory, createdAt',
      snippets: 'id, updatedAt',
      activityLog: '++id, type, refId, dateKey, timestamp',
      userPrefs: 'key',
      reviewItems: 'id, sourceType, topicCategory, dueAt',
      generatedChallenges: 'id, topicCategory, difficulty, createdAt',
      studyMaterials: 'id, type, topicCategory, createdAt',
      executionHistory: '++id, snippetId, timestamp',
      papers: 'id, updatedAt',
      dynamicModules: 'id, topicCategory, collectionName, updatedAt',
    });
  }
}

export const db = new NeuralLabDB();
