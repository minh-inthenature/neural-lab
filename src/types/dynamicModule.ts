import type { TopicCategory } from './adaptive';
import type { ChoiceChallenge, CodingChallenge, NumericChallenge } from './challenge';
import type { DifficultyLevel, KnowledgeCheck } from './curriculum';

export type GenerationMode = 'quick_learn' | 'deep_dive';

export type TopicClassification =
  | 'established_concept'
  | 'recent_research'
  | 'ambiguous_term';

export type ReferenceSource =
  | 'arxiv'
  | 'semantic_scholar'
  | 'user_url'
  | 'unverified';

export type ClaimProvenance =
  | 'original_paper_claim'
  | 'established_background'
  | 'ai_interpretation';

export interface ModuleReference {
  id: string;
  title: string;
  authors: string[];
  year?: number | string;
  url?: string;
  source: ReferenceSource;
  verified: boolean;
  abstract?: string;
}

export interface DynamicLesson {
  id: string;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  provenance: ClaimProvenance;
  keyTakeaways: string[];
  content: string;
  knowledgeChecks: KnowledgeCheck[];
  referenceIds: string[];
}

export interface ModuleValidationReport {
  schemaValid: boolean;
  verifiedSourcesCount: number;
  unverifiedSourcesCount: number;
  codingTestsTotal: number;
  codingTestsPassed: number;
  warnings: string[];
}

export interface DynamicModule {
  id: string;
  title: string;
  description: string;
  mode: GenerationMode;
  topicCategory: TopicCategory;
  topicClassification: TopicClassification;
  learningObjectives: string[];
  difficulty: DifficultyLevel;
  estimatedMinutes: number;
  prerequisites: string[];
  relatedCurriculumIds: string[];
  parentNodeId?: string;
  collectionName: string;
  lessons: DynamicLesson[];
  codingChallenges: CodingChallenge[];
  conceptQuizzes: ChoiceChallenge[];
  mathExercises: Array<ChoiceChallenge | NumericChallenge>;
  references: ModuleReference[];
  notes: string;
  createdAt: number;
  updatedAt: number;
  contentVersion: number;
  generationStatus: 'validated' | 'draft';
  validationReport: ModuleValidationReport;
}
