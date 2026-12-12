export type DifficultyLevel = 'Foundational' | 'Intermediate' | 'Advanced';

export interface KnowledgeCheck {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface LessonDiagram {
  id: string;
  title: string;
  caption: string;
}

export interface Lesson {
  id: string;
  moduleId: string;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  difficulty: DifficultyLevel;
  prerequisites: string[];
  summary: string;
  keyTakeaways: string[];
  /** Markdown with KaTeX math ($...$, $$...$$) and fenced python code blocks. Supports {{diagram:<id>}} markers. */
  content: string;
  diagrams?: LessonDiagram[];
  knowledgeChecks: KnowledgeCheck[];
}

export interface TopicSummary {
  id: string;
  moduleId: string;
  title: string;
  shortDescription: string;
  estimatedMinutes: number;
  difficulty: DifficultyLevel;
  prerequisites: string[];
  hasFullLesson: boolean;
}

export interface CurriculumModule {
  id: string;
  number: number;
  title: string;
  description: string;
  accentLabel: string;
  topics: TopicSummary[];
}
