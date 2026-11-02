import { generateText } from 'ai';
import { createGroq } from '@ai-sdk/groq';
import { SYSTEM_PROMPT } from './brief.js';

// Verified against Groq's production model catalog. Override on the server only.
export const DEFAULT_MODEL = 'openai/gpt-oss-120b';

export function createPromptGenerator({ env = process.env, fetch: customFetch } = {}) {
  return async function generate(brief, { signal }) {
    const modelId = env.GROQ_MODEL?.trim() || DEFAULT_MODEL;
    const provider = createGroq({ apiKey: env.GROQ_API_KEY, ...(customFetch ? { fetch: customFetch } : {}) });
    const result = await generateText({
      model: provider(modelId),
      instructions: SYSTEM_PROMPT,
      prompt: `Create the final prompt for this brief:\n${JSON.stringify(brief)}`,
      maxOutputTokens: 4096,
      maxRetries: 0,
      abortSignal: signal,
      ...(modelId.startsWith('openai/gpt-oss-') ? {
        providerOptions: { groq: { reasoningEffort: 'low', reasoningFormat: 'parsed' } },
      } : {}),
    });
    // Do not return reasoning, provider metadata, request headers, or credentials.
    return { text: result.text, finishReason: result.finishReason };
  };
}
