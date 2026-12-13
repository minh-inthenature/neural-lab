import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractText } from 'unpdf';
import { isSafePublicUrl, retrieveTopicResearch } from './research.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

function getConfiguredProvider() {
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (geminiKey) {
    return {
      provider: 'gemini',
      apiKey: geminiKey,
      model: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
      source: 'env',
    };
  }
  if (openaiKey) {
    return {
      provider: 'openai',
      apiKey: openaiKey,
      model: process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
      baseUrl: (process.env.OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/$/, ''),
      source: 'env',
    };
  }
  return null;
}

function resolveProviderConfig(req) {
  const apiKey = req.get('x-ai-api-key')?.trim();
  if (apiKey) {
    const rawProvider = req.get('x-ai-provider')?.trim().toLowerCase() || 'gemini';
    const model = req.get('x-ai-model')?.trim();
    const rawBaseUrl = req.get('x-ai-base-url')?.trim();

    if (rawProvider === 'openai') {
      return {
        provider: 'openai',
        apiKey,
        model: model || 'gpt-4o-mini',
        baseUrl: 'https://api.openai.com/v1',
        source: 'user',
      };
    }

    if (rawProvider === 'custom') {
      const normalizedBaseUrl = (rawBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
      if (!/^https?:\/\/.+/i.test(normalizedBaseUrl)) {
        return { invalidBaseUrl: true };
      }
      return {
        provider: 'custom',
        apiKey,
        model: model || 'gpt-4o-mini',
        baseUrl: normalizedBaseUrl,
        source: 'user',
      };
    }

    return {
      provider: 'gemini',
      apiKey,
      model: model || 'gemini-2.5-flash',
      source: 'user',
    };
  }

  return getConfiguredProvider();
}

function sanitizeProviderError(err, apiKey) {
  const rawMessage = err instanceof Error ? err.message : String(err || 'Failed to reach AI provider.');
  let message = rawMessage;

  // Extract concise message from JSON error payloads if present
  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart));
      const nestedMessage =
        parsed?.error?.message || parsed?.message || parsed?.detail;
      if (typeof nestedMessage === 'string' && nestedMessage.trim()) {
        message = nestedMessage.trim();
      }
    } catch {
      // Fall back to raw message
    }
  }

  if (apiKey) {
    message = message.split(apiKey).join('[REDACTED]');
  }

  const combined = `${rawMessage} ${message}`;
  const isAuthError =
    /\b(401|403)\b/.test(combined) ||
    /API_KEY_INVALID|invalid_api_key|Incorrect API key|PERMISSION_DENIED|Unauthorized/i.test(
      combined
    );

  return {
    isAuthError,
    message: message.slice(0, 260),
  };
}

function guardProviderConfig(req, res, actionLabel) {
  const cfg = resolveProviderConfig(req);
  if (cfg?.invalidBaseUrl) {
    res.status(400).json({
      error: 'INVALID_BASE_URL',
      message: 'Custom Base URL must start with http:// or https://.',
    });
    return null;
  }
  if (!cfg) {
    res.status(503).json({
      error: 'AI_NOT_CONFIGURED',
      message: `No AI API key is configured. Add your key in Profile → AI Configuration or set GEMINI_API_KEY / OPENAI_API_KEY in .env to ${actionLabel}.`,
    });
    return null;
  }
  return cfg;
}

function buildSystemPrompt(mode, context) {
  let behavior;
  if (mode === 'code_review') {
    behavior = `You are Neural Lab's Senior Deep Learning Code Reviewer using the 4-Layer Researcher-Intuitive Standard.
REVIEW RULES:
1. **Mental Model & Failure Mode:** Identify the core conceptual bug, gradient hazard, or numerical instability in plain English first.
2. **Step-by-Step Tensor Shape Trace:** Trace concrete tensor dimensions line-by-line (e.g., \`(B, C, H, W) -> (B, D, H/P, W/P) -> (B, N, D)\`) and pinpoint axis/broadcasting mismatches.
3. **Annotated Mathematics:** Verify invariants or equations with clean LaTeX ($...$ / $$...$$), mapping every symbol to its role and shape.
4. **Minimal PyTorch & Research Tradeoffs:** Provide an idiomatic fix and 1–2 practical compute/memory or gradient-flow takeaways.`;
  } else if (mode === 'direct') {
    behavior = `You are Neural Lab's Deep Learning AI Tutor in Direct Explanation mode, strictly following the 4-Layer Researcher-Intuitive Standard.
TEACHING RULES — structure explanations cleanly through these 4 steps:
1. **Mental Model & Failure Mode:** Start with a 2–3 sentence analogy and the bottleneck/failure mode that motivated the idea.
2. **Step-by-Step Tensor Shape Trace:** Track concrete dimensions across every operation (e.g., \`(B, 3, 224, 224) -> (B, 196, 768) -> (B, 197, 768)\`).
3. **Annotated Mathematics:** Present clean LaTeX ($...$ / $$...$$) where every symbol is immediately mapped to its physical role and tensor shape—no symbol soup.
4. **Minimal PyTorch & Research Tradeoffs:** Provide a concise, self-contained PyTorch snippet and 2–3 takeaways (compute/memory scaling, gradient flow, inductive bias, or ablations).`;
  } else {
    behavior = `You are Neural Lab's Socratic Deep Learning Tutor using the Researcher-Intuitive method.
TEACHING RULES:
- Guide the learner along the 4-layer rhythm (**Mental Model & Failure Mode -> Tensor Shape Trace -> Annotated Math -> PyTorch & Tradeoffs**) without dumping the final answer or full solution code.
- Ask **one focused question at a time** that nudges the learner to deduce the next tensor shape, gradient behavior, failure mode, or architectural bottleneck.
- Acknowledge accurate intuition briefly, clarify misconceptions gently, and keep responses crisp for mobile screens.
- Only reveal the complete 4-layer explanation if the learner explicitly asks for the full answer.`;
  }

  if (!context) return behavior;

  const ctxParts = [`\n\nCURRENT LEARNING CONTEXT (${context.source || 'general'}):`];
  if (context.moduleTitle) ctxParts.push(`Module: ${context.moduleTitle}`);
  if (context.title) ctxParts.push(`Topic/Title: ${context.title}`);
  if (context.selectedEquation) ctxParts.push(`Focused Equation: ${context.selectedEquation}`);
  if (context.summary) ctxParts.push(`Context Details: ${String(context.summary).slice(0, 2500)}`);
  if (Array.isArray(context.recentMistakes) && context.recentMistakes.length > 0) {
    ctxParts.push(`Learner's Recent Mistake Patterns: ${context.recentMistakes.join('; ')}`);
  }
  if (context.paperTitle) ctxParts.push(`Paper Title: ${context.paperTitle}`);
  if (context.paperExcerpt) {
    ctxParts.push(`Paper Excerpt:\n${String(context.paperExcerpt).slice(0, 3500)}`);
  }
  if (context.referencesSummary) {
    ctxParts.push(`Module References:\n${String(context.referencesSummary).slice(0, 2000)}`);
  }
  if (context.learningProgressSummary) {
    ctxParts.push(`Learner Progress: ${String(context.learningProgressSummary).slice(0, 800)}`);
  }
  if (context.code) {
    ctxParts.push(`Learner's Current Code:\n\`\`\`python\n${String(context.code).slice(0, 3500)}\n\`\`\``);
  }
  return behavior + ctxParts.join('\n');
}

async function callLLM({ cfg, systemPrompt, messages, maxTokens = 900 }) {
  return cfg.provider === 'gemini'
    ? callGemini({ ...cfg, systemPrompt, messages, maxTokens })
    : callOpenAI({ ...cfg, systemPrompt, messages, maxTokens });
}

function extractJsonObject(rawText) {
  const cleaned = String(rawText)
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const slice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;
  return JSON.parse(slice);
}

async function callGemini({ apiKey, model, systemPrompt, messages, maxTokens = 900 }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const contents = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.content || '') }],
  }));

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: maxTokens,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API error (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = await response.json();
  const reply = data?.candidates?.[0]?.content?.parts
    ?.map((p) => p.text)
    .filter(Boolean)
    .join('\n');

  if (!reply) {
    throw new Error('Gemini returned an empty response.');
  }
  return reply;
}

async function callOpenAI({ apiKey, model, baseUrl, systemPrompt, messages, maxTokens = 900 }) {
  const url = `${baseUrl}/chat/completions`;
  const chatMessages = [
    { role: 'system', content: systemPrompt },
    ...messages.map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || ''),
    })),
  ];

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: chatMessages,
      temperature: 0.4,
      max_tokens: maxTokens,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`OpenAI-compatible API error (${response.status}): ${errText.slice(0, 300)}`);
  }

  const data = await response.json();
  const reply = data?.choices?.[0]?.message?.content;
  if (!reply) {
    throw new Error('Provider returned an empty response.');
  }
  return reply;
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (req, res) => {
    const cfg = resolveProviderConfig(req);
    if (!cfg || cfg.invalidBaseUrl) {
      return res.json({
        ok: true,
        aiConfigured: false,
        provider: null,
        model: null,
      });
    }
    return res.json({
      ok: true,
      aiConfigured: true,
      provider: cfg.provider,
      model: cfg.model,
    });
  });

  app.post('/api/ai/test', async (req, res) => {
    const cfg = resolveProviderConfig(req);
    if (!cfg) {
      return res.status(400).json({
        ok: false,
        error: 'AI_NOT_CONFIGURED',
        message: 'Please enter an API key to test.',
      });
    }
    if (cfg.invalidBaseUrl) {
      return res.status(400).json({
        ok: false,
        error: 'INVALID_BASE_URL',
        message: 'Custom Base URL must start with http:// or https://.',
      });
    }

    try {
      await callLLM({
        cfg,
        systemPrompt: 'Reply with OK.',
        messages: [{ role: 'user', content: 'Ping' }],
        maxTokens: 16,
      });
      return res.json({
        ok: true,
        provider: cfg.provider,
        model: cfg.model,
      });
    } catch (err) {
      const sanitized = sanitizeProviderError(err, cfg.apiKey);
      console.error('[AI Test Error]', sanitized.message);
      return res.status(sanitized.isAuthError ? 401 : 502).json({
        ok: false,
        error: sanitized.isAuthError ? 'INVALID_API_KEY' : 'AI_UPSTREAM_ERROR',
        message: sanitized.message,
      });
    }
  });

  app.post('/api/ai/tutor', async (req, res) => {
    const cfg = guardProviderConfig(req, res, 'enable AI tutoring');
    if (!cfg) return;

    const { messages, mode = 'socratic', context } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Request body must include a non-empty messages array.',
      });
    }

    const sanitizedMessages = messages
      .slice(-12)
      .map((m) => ({
        role: m?.role === 'assistant' ? 'assistant' : 'user',
        content: String(m?.content ?? '').slice(0, 4000),
      }))
      .filter((m) => m.content.trim().length > 0);

    if (sanitizedMessages.length === 0) {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Messages cannot be empty.',
      });
    }

    try {
      const systemPrompt = buildSystemPrompt(mode, context);
      const reply = await callLLM({
        cfg,
        systemPrompt,
        messages: sanitizedMessages,
      });

      return res.json({
        reply,
        provider: cfg.provider,
        model: cfg.model,
      });
    } catch (err) {
      const sanitized = sanitizeProviderError(err, cfg.apiKey);
      console.error('[AI Tutor Error]', sanitized.message);
      return res.status(sanitized.isAuthError ? 401 : 502).json({
        error: sanitized.isAuthError ? 'INVALID_API_KEY' : 'AI_UPSTREAM_ERROR',
        message: sanitized.message,
      });
    }
  });

  app.post('/api/ai/generate-challenge', async (req, res) => {
    const cfg = guardProviderConfig(req, res, 'generate new challenges');
    if (!cfg) return;

    const { topicCategory = 'Neural Networks', difficulty = 'Beginner', kind = 'python' } =
      req.body || {};

    const schemaHint =
      kind === 'python'
        ? `{
  "title": "short title",
  "category": "Coding",
  "difficulty": "Easy" | "Medium" | "Hard",
  "estimatedMinutes": 5,
  "tags": ["tag1", "tag2"],
  "mode": "python",
  "prompt": "clear problem markdown with math if needed",
  "starterCode": "def fn(...):\\n    pass\\n",
  "solutionCode": "def fn(...):\\n    return ...",
  "testCases": [
    { "id": "t1", "name": "case 1", "testCode": "assert ..." },
    { "id": "t2", "name": "case 2", "testCode": "assert ..." }
  ],
  "hints": ["hint 1", "hint 2"],
  "explanation": "why this works"
}`
        : `{
  "title": "short title",
  "category": "Concept",
  "difficulty": "Easy" | "Medium" | "Hard",
  "estimatedMinutes": 4,
  "tags": ["tag1", "tag2"],
  "mode": "choice",
  "prompt": "clear conceptual question",
  "options": [
    { "id": "a", "label": "..." },
    { "id": "b", "label": "..." },
    { "id": "c", "label": "..." },
    { "id": "d", "label": "..." }
  ],
  "correctOptionId": "b",
  "hints": ["hint 1", "hint 2"],
  "explanation": "detailed explanation"
}`;

    const systemPrompt = `You create verified, self-contained Deep Learning practice challenges for Neural Lab.
Return ONLY valid JSON matching the requested schema (no markdown fences or commentary).
For Python coding challenges, ONLY use Python standard library or NumPy (never PyTorch/TensorFlow), and ensure solutionCode passes every testCode assert cleanly.`;

    try {
      const raw = await callLLM({
        cfg,
        systemPrompt,
        maxTokens: 1400,
        messages: [
          {
            role: 'user',
            content: `Create a ${difficulty} level challenge for topic "${topicCategory}" (mode: ${kind}).\nJSON schema:\n${schemaHint}`,
          },
        ],
      });
      const parsed = extractJsonObject(raw);
      return res.json({ challenge: parsed });
    } catch (err) {
      const sanitized = sanitizeProviderError(err, cfg.apiKey);
      console.error('[AI Generate Challenge Error]', sanitized.message);
      return res.status(sanitized.isAuthError ? 401 : 502).json({
        error: sanitized.isAuthError ? 'INVALID_API_KEY' : 'AI_GENERATION_ERROR',
        message: sanitized.message,
      });
    }
  });

  app.post('/api/ai/generate-materials', async (req, res) => {
    const cfg = guardProviderConfig(req, res, 'generate study materials');
    if (!cfg) return;

    const { type = 'flashcards', topicCategory = 'Neural Networks', title = '', summary = '' } =
      req.body || {};

    const systemPrompt = `You generate Researcher-Intuitive Deep Learning study materials in strict JSON (no markdown fences).
If type is "flashcards", return: { "type": "flashcards", "title": "...", "topicCategory": "${topicCategory}", "flashcards": [{ "front": "...", "back": "..." }] } (4–5 cards probing failure modes, concrete tensor shapes, symbol roles, and architectural/ablation tradeoffs).
If type is "summary", return: { "type": "summary", "title": "...", "topicCategory": "${topicCategory}", "markdownSummary": "..." } structured into the 4 Researcher-Intuitive layers: 1. Mental Model & Failure Mode, 2. Step-by-Step Tensor Shape Trace, 3. Annotated Mathematics, 4. Minimal PyTorch & Research Tradeoffs.
If type is "quiz", return: { "type": "quiz", "title": "...", "topicCategory": "${topicCategory}", "quizQuestions": [{ "question": "...", "options": ["..."], "correctIndex": 0, "explanation": "..." }] } (3 questions).`;

    try {
      const raw = await callLLM({
        cfg,
        systemPrompt,
        maxTokens: 1300,
        messages: [
          {
            role: 'user',
            content: `Generate "${type}" study material for "${title || topicCategory}". Context: ${String(summary).slice(0, 1500)}`,
          },
        ],
      });
      const material = extractJsonObject(raw);
      return res.json({ material });
    } catch (err) {
      const sanitized = sanitizeProviderError(err, cfg.apiKey);
      console.error('[AI Materials Error]', sanitized.message);
      return res.status(sanitized.isAuthError ? 401 : 502).json({
        error: sanitized.isAuthError ? 'INVALID_API_KEY' : 'AI_GENERATION_ERROR',
        message: sanitized.message,
      });
    }
  });

  app.post('/api/paper/extract', async (req, res) => {
    const { fileName = 'paper.pdf', base64Pdf } = req.body || {};
    if (!base64Pdf || typeof base64Pdf !== 'string') {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Missing base64Pdf payload.',
      });
    }

    try {
      const rawBase64 = base64Pdf.includes(',') ? base64Pdf.split(',')[1] : base64Pdf;
      const bytes = Uint8Array.from(Buffer.from(rawBase64, 'base64'));
      const result = await extractText(bytes, { mergePages: true });
      const text = Array.isArray(result.text) ? result.text.join('\n\n') : String(result.text || '');
      const cleanTitle = path.basename(String(fileName), path.extname(String(fileName)));

      return res.json({
        title: cleanTitle || 'Uploaded Paper',
        pageCount: Number(result.totalPages || 1),
        text: text.slice(0, 40000),
      });
    } catch (err) {
      console.error('[PDF Extract Error]', err);
      return res.status(422).json({
        error: 'PDF_EXTRACT_FAILED',
        message: 'Could not extract readable text from this PDF file.',
      });
    }
  });

  app.post('/api/ai/paper', async (req, res) => {
    const cfg = guardProviderConfig(req, res, 'analyze research papers');
    if (!cfg) return;

    const { title = 'Research Paper', text = '' } = req.body || {};
    if (!String(text).trim()) {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Paper text is required for analysis.',
      });
    }

    const availableLessons = [
      'linear-algebra',
      'gradient-descent',
      'backpropagation',
      'image-representation',
      'convolution',
      'resnet',
      'object-detection',
      'modern-detectors',
      'image-segmentation',
      'vision-transformer',
      'self-supervised-learning',
      'multimodal-learning',
      'self-attention',
      'quantization',
    ];

    const systemPrompt = `You are a Deep Learning Research Paper Assistant.
Return ONLY valid JSON with this exact schema:
{
  "summary": "2-3 sentence plain-language summary",
  "methodology": "concise markdown explanation of training/objective/method",
  "architecture": "concise markdown explanation of model components & tensor flow",
  "abbreviations": [{ "term": "e.g. MHA", "meaning": "Multi-Head Attention" }],
  "relatedLessonIds": ["subset of: ${availableLessons.join(', ')}"]
}`;

    try {
      const raw = await callLLM({
        cfg,
        systemPrompt,
        maxTokens: 1400,
        messages: [
          {
            role: 'user',
            content: `Analyze this paper titled "${String(title).slice(0, 200)}":\n\n${String(text).slice(0, 12000)}`,
          },
        ],
      });
      const analysis = extractJsonObject(raw);
      return res.json({ analysis });
    } catch (err) {
      const sanitized = sanitizeProviderError(err, cfg.apiKey);
      console.error('[AI Paper Error]', sanitized.message);
      return res.status(sanitized.isAuthError ? 401 : 502).json({
        error: sanitized.isAuthError ? 'INVALID_API_KEY' : 'AI_UPSTREAM_ERROR',
        message: sanitized.message,
      });
    }
  });

  app.post('/api/research/retrieve', async (req, res) => {
    const { topic = '', url = '', description = '' } = req.body || {};
    if (!String(topic).trim()) {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'A topic name or paper title is required.',
      });
    }
    if (url && !isSafePublicUrl(String(url).trim())) {
      return res.status(400).json({
        error: 'INVALID_URL',
        message: 'Public URL must use http:// or https:// and cannot target local/private addresses.',
      });
    }

    try {
      const research = await retrieveTopicResearch({
        topic: String(topic).trim(),
        url: String(url).trim(),
        description: String(description).trim(),
      });
      return res.json(research);
    } catch (err) {
      return res.status(502).json({
        error: 'RETRIEVAL_FAILED',
        message: err instanceof Error ? err.message : 'Research retrieval failed.',
      });
    }
  });

  app.post('/api/ai/create-module', async (req, res) => {
    const cfg = guardProviderConfig(req, res, 'generate dynamic learning modules');
    if (!cfg) return;

    const {
      topic = '',
      url = '',
      description = '',
      mode = 'quick_learn',
      difficulty = 'Intermediate',
      collectionName = '',
      retrievedResearch,
    } = req.body || {};

    if (!String(topic).trim()) {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Topic name is required.',
      });
    }

    try {
      const research =
        retrievedResearch && Array.isArray(retrievedResearch.references)
          ? retrievedResearch
          : await retrieveTopicResearch({
              topic: String(topic).trim(),
              url: String(url).trim(),
              description: String(description).trim(),
            });

      const verifiedRefsText =
        research.references.length > 0
          ? research.references
              .map(
                (r) =>
                  `- [${r.id}] "${r.title}" (${r.year || 'n.d.'}, ${r.source}, url: ${r.url || 'none'})\n  Abstract: ${(r.abstract || '').slice(0, 450)}`
              )
              .join('\n')
          : 'None retrieved.';

      const modeSpec =
        mode === 'deep_dive'
          ? `Mode: DEEP DIVE (comprehensive curriculum, ~45–75 min total).
Include 5 structured lessons covering: (1) Prerequisites & Problem Motivation, (2) Mathematical Foundations, (3) Architecture & Mechanism Breakdown, (4) Implementation & Practical Code, (5) Comparisons, Experiments & Ablations.
Include 1-2 Python/NumPy coding challenges, 2 concept quizzes, and 1-2 mathematical exercises.`
          : `Mode: QUICK LEARN (compact module, ~15–30 min total).
Include 3–4 focused lessons covering core concepts, essential KaTeX equations, and practical intuition.
Include 1 Python/NumPy coding challenge, 1–2 concept quizzes, and 1 mathematical exercise.`;

      const systemPrompt = `You are Neural Lab's Curriculum Architect. Generate a strictly valid JSON learning module (NO markdown fences outside JSON string values).
CRITICAL TRUST RULES:
1. NEVER fabricate paper titles, authors, dates, citations, or URLs. Only cite referenceIds from the VERIFIED SOURCES list below.
2. Clearly distinguish in lesson "provenance" field: "original_paper_claim" (claims grounded in retrieved paper abstracts/text), "established_background" (standard textbook ML/math), or "ai_interpretation" (synthesized examples/explanations).
3. For Python codingChallenges, ONLY use Python standard library or NumPy (never PyTorch/TensorFlow), and verify your solutionCode passes all testCases assertions.
4. Use Markdown + LaTeX ($...$ and $$...$$) inside lesson "content".

JSON SCHEMA:
{
  "title": "concise module title",
  "description": "1-2 sentence overview",
  "topicCategory": "one of: Linear Algebra, Calculus, Probability, Machine Learning, Neural Networks, Computer Vision, Transformers, Multimodal Learning, Model Optimization, Edge AI",
  "difficulty": "${difficulty}",
  "estimatedMinutes": 25,
  "learningObjectives": ["objective 1", "objective 2", "objective 3"],
  "prerequisites": ["prereq 1", "prereq 2"],
  "relatedCurriculumIds": ["subset of: linear-algebra, gradient-descent, backpropagation, image-representation, convolution, resnet, object-detection, modern-detectors, image-segmentation, vision-transformer, self-supervised-learning, multimodal-learning, self-attention, quantization"],
  "collectionName": "${collectionName || ''}",
  "lessons": [
    {
      "id": "lesson-1",
      "title": "...",
      "subtitle": "...",
      "estimatedMinutes": 6,
      "provenance": "original_paper_claim" | "established_background" | "ai_interpretation",
      "keyTakeaways": ["...", "..."],
      "content": "markdown with $math$ and \`\`\`python snippets",
      "referenceIds": ["ids from verified sources"],
      "knowledgeChecks": [
        { "id": "kc-1", "question": "...", "options": ["...", "...", "...", "..."], "correctIndex": 0, "explanation": "..." }
      ]
    }
  ],
  "codingChallenges": [
    {
      "title": "...", "difficulty": "Easy"|"Medium"|"Hard", "estimatedMinutes": 6, "tags": ["..."],
      "prompt": "...", "starterCode": "def fn(...):\\n    pass\\n", "solutionCode": "def fn(...):\\n    ...",
      "testCases": [{ "id": "t1", "name": "...", "testCode": "assert ..." }],
      "hints": ["..."], "explanation": "..."
    }
  ],
  "conceptQuizzes": [
    {
      "title": "...", "difficulty": "Easy"|"Medium"|"Hard", "estimatedMinutes": 4, "tags": ["..."],
      "prompt": "...", "options": [{"id":"a","label":"..."},{"id":"b","label":"..."},{"id":"c","label":"..."}],
      "correctOptionId": "a", "hints": ["..."], "explanation": "..."
    }
  ],
  "mathExercises": [
    {
      "title": "...", "difficulty": "Easy"|"Medium"|"Hard", "estimatedMinutes": 4, "tags": ["..."],
      "mode": "numeric", "prompt": "...", "expectedAnswers": ["4"], "hints": ["..."], "explanation": "..."
    }
  ]
}`;

      const userPrompt = `Topic: ${topic}
Learner Goals: ${description || 'Understand core theory, math, and implementation.'}
Topic Classification: ${research.classification}
${modeSpec}

VERIFIED SOURCES:
${verifiedRefsText}
${research.urlExcerpt ? `\nUSER URL EXCERPT:\n${research.urlExcerpt.slice(0, 2500)}` : ''}`;

      const raw = await callLLM({
        cfg,
        systemPrompt,
        maxTokens: mode === 'deep_dive' ? 4200 : 2800,
        messages: [{ role: 'user', content: userPrompt }],
      });

      const parsedModule = extractJsonObject(raw);
      return res.json({
        rawModule: parsedModule,
        research,
      });
    } catch (err) {
      const sanitized = sanitizeProviderError(err, cfg.apiKey);
      console.error('[AI Create Module Error]', sanitized.message);
      return res.status(sanitized.isAuthError ? 401 : 502).json({
        error: sanitized.isAuthError ? 'INVALID_API_KEY' : 'MODULE_GENERATION_FAILED',
        message: sanitized.message,
      });
    }
  });

  app.post('/api/ai/regenerate-lesson', async (req, res) => {
    const cfg = guardProviderConfig(req, res, 'regenerate lessons');
    if (!cfg) return;

    const { moduleTitle, lessonTitle, feedback = '', references = [] } = req.body || {};
    if (!moduleTitle || !lessonTitle) {
      return res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'moduleTitle and lessonTitle are required.',
      });
    }

    const refsText = Array.isArray(references) && references.length > 0
      ? references.map((r) => `- [${r.id}] ${r.title} (${r.url || 'no url'})`).join('\n')
      : 'None.';

    const systemPrompt = `Regenerate one Deep Learning lesson as strict JSON (no outer markdown fences):
{
  "title": "${lessonTitle}",
  "subtitle": "...",
  "estimatedMinutes": 7,
  "provenance": "original_paper_claim" | "established_background" | "ai_interpretation",
  "keyTakeaways": ["...", "..."],
  "content": "rich markdown with KaTeX ($...$, $$...$$) and python code",
  "referenceIds": [],
  "knowledgeChecks": [
    { "id": "kc-1", "question": "...", "options": ["...", "...", "...", "..."], "correctIndex": 0, "explanation": "..." }
  ]
}`;

    try {
      const raw = await callLLM({
        cfg,
        systemPrompt,
        maxTokens: 1600,
        messages: [
          {
            role: 'user',
            content: `Module: ${moduleTitle}\nLesson: ${lessonTitle}\nLearner request: ${feedback || 'Make the explanation clearer with a concrete mathematical walkthrough and Python example.'}\nVerified References:\n${refsText}`,
          },
        ],
      });
      const lesson = extractJsonObject(raw);
      return res.json({ lesson });
    } catch (err) {
      const sanitized = sanitizeProviderError(err, cfg.apiKey);
      console.error('[AI Regenerate Lesson Error]', sanitized.message);
      return res.status(sanitized.isAuthError ? 401 : 502).json({
        error: sanitized.isAuthError ? 'INVALID_API_KEY' : 'AI_UPSTREAM_ERROR',
        message: sanitized.message,
      });
    }
  });

  // Serve static production build when dist/ exists
  if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  return app;
}

// Start listening only when run directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const port = Number(process.env.PORT || 8787);
  const app = createApp();
  app.listen(port, () => {
    const cfg = getConfiguredProvider();
    console.log(
      `[Neural Lab API] Listening on http://localhost:${port} | AI Tutor: ${
        cfg ? `${cfg.provider} (${cfg.model})` : 'not configured'
      }`
    );
  });
}
