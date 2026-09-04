import Groq from 'groq-sdk';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface CompletionOptions {
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}

export interface CompletionResult {
  content: string;
  provider: 'groq' | 'gemini';
  model: string;
}

/**
 * Groq model hierarchy conforming to global rules:
 * 1. qwen/qwen3.6-27b (Fast, excellent structured JSON & reasoning)
 * 2. openai/gpt-oss-120b (High-capacity reasoning)
 * 3. openai/gpt-oss-20b (Ultra-fast lightweight fallback)
 */
const GROQ_CANDIDATE_MODELS = [
  'qwen/qwen3.6-27b',
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
];

async function callGroq(
  model: string,
  options: CompletionOptions
): Promise<string> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || apiKey.trim().length === 0) {
    throw new Error('[Groq] GROQ_API_KEY is not configured');
  }

  const groq = new Groq({ apiKey: apiKey.trim() });
  const isQwen = model.includes('qwen');
  const isGptOss = model.includes('gpt-oss');

  const completion = await groq.chat.completions.create({
    messages: options.messages,
    model,
    temperature: options.temperature ?? 0.3,
    max_completion_tokens: options.maxTokens ?? 2048,
    ...(options.jsonMode ? { response_format: { type: 'json_object' } } : {}),
    ...(isGptOss ? { reasoning_effort: 'low' as const } : {}),
    ...(isQwen ? { reasoning_effort: 'none' as const } : {}),
  });

  return completion.choices[0]?.message?.content || '';
}

async function callGemini(
  model: string,
  options: CompletionOptions
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length === 0) {
    throw new Error('[Gemini] GEMINI_API_KEY is not configured');
  }

  const cleanModel = model.replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${cleanModel}:generateContent?key=${apiKey.trim()}`;

  const systemMsg = options.messages.find((m) => m.role === 'system');
  const nonSystemMsgs = options.messages.filter((m) => m.role !== 'system');

  const contents = nonSystemMsgs.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const payload: Record<string, unknown> = {
    contents,
    generationConfig: {
      temperature: options.temperature ?? 0.3,
      maxOutputTokens: options.maxTokens ?? 2048,
      ...(options.jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };

  if (systemMsg) {
    payload.system_instruction = {
      parts: [{ text: systemMsg.content }],
    };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`[Gemini HTTP ${res.status}] ${errBody || res.statusText}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

/**
 * Executes an AI completion with comprehensive cascading multi-model & multi-provider fallback.
 *
 * Sequence:
 * 1. Groq: qwen/qwen3.6-27b
 * 2. Groq: openai/gpt-oss-120b
 * 3. Google Gemini: gemini-2.5-flash / gemini-2.0-flash (if GEMINI_API_KEY present)
 * 4. Groq: openai/gpt-oss-20b (emergency fast-tier)
 */
export async function executeResilientCompletion(
  options: CompletionOptions
): Promise<CompletionResult> {
  // 1. Try Primary Groq models
  for (let i = 0; i < 2; i++) {
    const model = GROQ_CANDIDATE_MODELS[i];
    try {
      const content = await callGroq(model, options);
      if (content && content.trim().length > 0) {
        return { content, provider: 'groq', model };
      }
    } catch (err) {
      console.warn(`[AI Cascade] Groq model ${model} failed:`, err instanceof Error ? err.message : err);
    }
  }

  // 2. Try Google Gemini if configured
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0) {
    const geminiModels = ['gemini-2.5-flash', 'gemini-2.0-flash'];
    for (const gModel of geminiModels) {
      try {
        console.log(`[AI Cascade] Trying secondary provider Gemini (${gModel})...`);
        const content = await callGemini(gModel, options);
        if (content && content.trim().length > 0) {
          return { content, provider: 'gemini', model: gModel };
        }
      } catch (gErr) {
        console.warn(`[AI Cascade] Gemini (${gModel}) failed:`, gErr instanceof Error ? gErr.message : gErr);
      }
    }
  }

  // 3. Try Emergency lightweight Groq model
  const emergencyModel = GROQ_CANDIDATE_MODELS[2]; // openai/gpt-oss-20b
  try {
    console.log(`[AI Cascade] Trying emergency Groq tier: ${emergencyModel}...`);
    const content = await callGroq(emergencyModel, options);
    if (content && content.trim().length > 0) {
      return { content, provider: 'groq', model: emergencyModel };
    }
  } catch (emErr) {
    console.warn(`[AI Cascade] Emergency Groq model ${emergencyModel} failed:`, emErr instanceof Error ? emErr.message : emErr);
  }

  throw new Error('All primary and fallback AI models failed to generate a response.');
}
