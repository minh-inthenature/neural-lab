import type { Challenge } from './challenge';

export const TOPIC_CATEGORIES = [
  'Linear Algebra',
  'Calculus',
  'Probability',
  'Machine Learning',
  'Neural Networks',
  'Computer Vision',
  'Transformers',
  'Multimodal Learning',
  'Model Optimization',
  'Edge AI',
] as const;

export type TopicCategory = (typeof TOPIC_CATEGORIES)[number];

export type MasteryStatus = 'unassessed' | 'weak' | 'developing' | 'strong';

export interface MasteryEstimate {
  category: TopicCategory;
  score: number; // 0..100
  status: MasteryStatus;
  attemptsCount: number;
  correctCount: number;
  lessonsCompleted: number;
  lessonsTotal: number;
  hintRate: number;
  reviewRetention: number | null;
  signalsSummary: string;
}

export type AdaptiveDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type ReviewQuality = 'again' | 'hard' | 'good' | 'easy';

export interface LearningRecommendation {
  id: string;
  title: string;
  reason: string;
  actionLabel: string;
  route: string;
  estimatedMinutes: number;
  priority: 'high' | 'medium' | 'normal';
  kind: 'review' | 'lesson' | 'challenge' | 'prerequisite' | 'visual';
  category: TopicCategory;
}

export interface MistakeInsight {
  tag: string;
  count: number;
  message: string;
  recommendedRoute: string;
  recommendedLabel: string;
}

export interface ChallengeCollection {
  id: string;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  challengeIds: string[];
  accentTag: string;
}

export interface GeneratedChallengeWrapper {
  id: string;
  topicCategory: TopicCategory;
  difficulty: AdaptiveDifficulty;
  validated: boolean;
  challenge: Challenge;
  createdAt: number;
}

export interface FlashcardItem {
  front: string;
  back: string;
}

export interface StudyMaterialContent {
  type: 'flashcards' | 'summary' | 'quiz';
  title: string;
  topicCategory: TopicCategory;
  flashcards?: FlashcardItem[];
  markdownSummary?: string;
  quizQuestions?: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

export interface PaperAnalysisData {
  summary: string;
  methodology: string;
  architecture: string;
  abbreviations: Array<{ term: string; meaning: string }>;
  relatedLessonIds: string[];
}
