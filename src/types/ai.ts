export type TutorMode = 'socratic' | 'direct' | 'code_review';

export interface TutorContext {
  source: 'general' | 'lesson' | 'challenge' | 'python-lab' | 'paper' | 'dynamic-lesson';
  title?: string;
  moduleTitle?: string;
  summary?: string;
  selectedEquation?: string;
  code?: string;
  lessonId?: string;
  challengeId?: string;
  recentMistakes?: string[];
  paperTitle?: string;
  paperExcerpt?: string;
  referencesSummary?: string;
  learningProgressSummary?: string;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: TutorMode;
  createdAt: number;
}

export interface AIHealthStatus {
  ok: boolean;
  aiConfigured: boolean;
  provider: 'gemini' | 'openai' | null;
  model?: string | null;
}
