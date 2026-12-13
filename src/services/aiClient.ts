import type {
  AdaptiveDifficulty,
  PaperAnalysisData,
  StudyMaterialContent,
  TopicCategory,
} from '../types/adaptive';
import type {
  AIHealthStatus,
  AIProvider,
  TutorContext,
  TutorMessage,
  TutorMode,
  UserAIConfig,
} from '../types/ai';
import { getAIRequestHeaders } from './aiConfig';
import type { Challenge } from '../types/challenge';
import type {
  GenerationMode,
  ModuleReference,
  TopicClassification,
} from '../types/dynamicModule';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

function aiHeaders(override?: Partial<UserAIConfig> | null): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...getAIRequestHeaders(override),
  };
}

export async function fetchAIHealth(): Promise<AIHealthStatus> {
  try {
    const res = await fetch(apiUrl('/api/health'), {
      cache: 'no-store',
      headers: getAIRequestHeaders(),
    });
    if (!res.ok) {
      return { ok: false, aiConfigured: false, provider: null };
    }
    return (await res.json()) as AIHealthStatus;
  } catch {
    return { ok: false, aiConfigured: false, provider: null };
  }
}

export async function testAIConnection(config: {
  provider: AIProvider;
  model: string;
  apiKey: string;
  baseUrl?: string;
}): Promise<{
  ok: boolean;
  provider?: AIProvider;
  model?: string;
  error?: string;
  message?: string;
}> {
  const res = await fetch(apiUrl('/api/ai/test'), {
    method: 'POST',
    headers: aiHeaders(config),
    body: JSON.stringify({}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      error: data.error || 'CONNECTION_FAILED',
      message: data.message || `Connection test failed (${res.status})`,
    };
  }
  return {
    ok: true,
    provider: data.provider as AIProvider | undefined,
    model: typeof data.model === 'string' ? data.model : undefined,
  };
}

export class TutorApiError extends Error {
  code: string;
  status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function sendTutorMessage(params: {
  messages: Pick<TutorMessage, 'role' | 'content'>[];
  mode: TutorMode;
  context?: TutorContext;
}): Promise<{ reply: string; provider: string; model: string }> {
  const res = await fetch(apiUrl('/api/ai/tutor'), {
    method: 'POST',
    headers: aiHeaders(),
    body: JSON.stringify(params),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new TutorApiError(
      data.error || 'REQUEST_FAILED',
      data.message || `Tutor request failed (${res.status})`,
      res.status
    );
  }

  return data as { reply: string; provider: string; model: string };
}

export async function generateAIChallenge(params: {
  topicCategory: TopicCategory;
  difficulty: AdaptiveDifficulty;
  kind: 'python' | 'choice';
}): Promise<Partial<Challenge>> {
  const res = await fetch(apiUrl('/api/ai/generate-challenge'), {
    method: 'POST',
    headers: aiHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new TutorApiError(
      data.error || 'GENERATION_FAILED',
      data.message || `Challenge generation failed (${res.status})`,
      res.status
    );
  }
  return data.challenge as Partial<Challenge>;
}

export async function generateAIStudyMaterial(params: {
  type: 'flashcards' | 'summary' | 'quiz';
  topicCategory: TopicCategory;
  title?: string;
  summary?: string;
}): Promise<StudyMaterialContent> {
  const res = await fetch(apiUrl('/api/ai/generate-materials'), {
    method: 'POST',
    headers: aiHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new TutorApiError(
      data.error || 'GENERATION_FAILED',
      data.message || `Material generation failed (${res.status})`,
      res.status
    );
  }
  return data.material as StudyMaterialContent;
}

export async function extractPaperPdf(params: {
  fileName: string;
  base64Pdf: string;
}): Promise<{ title: string; pageCount: number; text: string }> {
  const res = await fetch(apiUrl('/api/paper/extract'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new TutorApiError(
      data.error || 'PDF_EXTRACT_FAILED',
      data.message || `PDF extraction failed (${res.status})`,
      res.status
    );
  }
  return data as { title: string; pageCount: number; text: string };
}

export async function analyzePaperWithAI(params: {
  title: string;
  text: string;
}): Promise<PaperAnalysisData> {
  const res = await fetch(apiUrl('/api/ai/paper'), {
    method: 'POST',
    headers: aiHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new TutorApiError(
      data.error || 'PAPER_ANALYSIS_FAILED',
      data.message || `Paper analysis failed (${res.status})`,
      res.status
    );
  }
  return data.analysis as PaperAnalysisData;
}

export interface ResearchRetrievalResponse {
  classification: TopicClassification;
  references: ModuleReference[];
  urlExcerpt: string;
  warnings: string[];
}

export async function retrieveResearchSources(params: {
  topic: string;
  url?: string;
  description?: string;
}): Promise<ResearchRetrievalResponse> {
  const res = await fetch(apiUrl('/api/research/retrieve'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new TutorApiError(
      data.error || 'RETRIEVAL_FAILED',
      data.message || `Research retrieval failed (${res.status})`,
      res.status
    );
  }
  return data as ResearchRetrievalResponse;
}

export async function createDynamicModule(params: {
  topic: string;
  url?: string;
  description?: string;
  mode: GenerationMode;
  difficulty: 'Foundational' | 'Intermediate' | 'Advanced';
  collectionName?: string;
  retrievedResearch?: ResearchRetrievalResponse;
}): Promise<{ rawModule: any; research: ResearchRetrievalResponse }> {
  const res = await fetch(apiUrl('/api/ai/create-module'), {
    method: 'POST',
    headers: aiHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new TutorApiError(
      data.error || 'MODULE_GENERATION_FAILED',
      data.message || `Module generation failed (${res.status})`,
      res.status
    );
  }
  return data as { rawModule: any; research: ResearchRetrievalResponse };
}

export async function regenerateDynamicLesson(params: {
  moduleTitle: string;
  lessonTitle: string;
  feedback?: string;
  references?: ModuleReference[];
}): Promise<any> {
  const res = await fetch(apiUrl('/api/ai/regenerate-lesson'), {
    method: 'POST',
    headers: aiHeaders(),
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new TutorApiError(
      data.error || 'REGENERATE_FAILED',
      data.message || `Lesson regeneration failed (${res.status})`,
      res.status
    );
  }
  return data.lesson;
}
