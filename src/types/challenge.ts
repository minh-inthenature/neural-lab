export type ChallengeCategory =
  | 'Coding'
  | 'Concept'
  | 'Mathematics'
  | 'Debug'
  | 'Research';

export type ChallengeDifficulty = 'Easy' | 'Medium' | 'Hard';

export interface CodingTestCase {
  id: string;
  name: string;
  /** Python test code run after user submission; raises AssertionError on failure */
  testCode: string;
}

export interface ChoiceOption {
  id: string;
  label: string;
}

export interface BaseChallenge {
  id: string;
  title: string;
  category: ChallengeCategory;
  difficulty: ChallengeDifficulty;
  estimatedMinutes: number;
  relatedLessonId?: string;
  tags: string[];
  prompt: string;
  hints: string[];
  explanation: string;
}

export interface CodingChallenge extends BaseChallenge {
  mode: 'python';
  starterCode: string;
  solutionCode: string;
  testCases: CodingTestCase[];
}

export interface ChoiceChallenge extends BaseChallenge {
  mode: 'choice';
  codeSnippet?: string;
  options: ChoiceOption[];
  correctOptionId: string;
}

export interface NumericChallenge extends BaseChallenge {
  mode: 'numeric';
  codeSnippet?: string;
  expectedAnswers: string[];
  placeholder?: string;
}

export type Challenge = CodingChallenge | ChoiceChallenge | NumericChallenge;

export interface TestCaseResult {
  id: string;
  name: string;
  passed: boolean;
  error?: string;
}

export interface EvaluationResult {
  passed: boolean;
  stdout?: string;
  stderr?: string;
  testResults?: TestCaseResult[];
  feedback: string;
}
