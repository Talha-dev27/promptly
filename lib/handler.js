import { randomUUID } from 'node:crypto';
import { appendSourceBrief, RequestError, validateBrief } from './brief.js';

export const MAX_BODY_BYTES = 96 * 1024;

function json(body, status = 200, headers = {}) {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
}

async function readBrief(request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) {
    throw new RequestError('Your brief is too large. Please shorten the context.', 413, 'INPUT_TOO_LARGE');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError('Please send your prompt brief.');
  const parts = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new RequestError('Your brief is too large. Please shorten the context.', 413, 'INPUT_TOO_LARGE');
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    return validateBrief(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(parts))));
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError('The request could not be read. Please try again.');
  }
}

function providerError(error) {
  if (error.name === 'TimeoutError' || error.name === 'AbortError') {
    return { status: 504, code: 'GENERATION_TIMEOUT', message: 'That took too long. Please try again with a shorter brief.' };
  }
  // SDK errors can wrap a provider error; never return their body, headers, or message.
  const status = Number(error.statusCode ?? error.cause?.statusCode);
  if (status === 429) return { status: 429, code: 'PROVIDER_BUSY', message: 'The AI service has reached its current limit. Please wait a minute and try again.' };
  if ([401, 403].includes(status)) return { status: 503, code: 'PROVIDER_AUTH', message: 'AI generation is not available right now. The site owner needs to check the Groq configuration.' };
  if (status === 402) return { status: 503, code: 'PROVIDER_QUOTA', message: 'AI generation is temporarily unavailable. Please try again later.' };
  return { status: 502, code: 'GENERATION_FAILED', message: 'We couldn’t build your prompt this time. Your answers are still here—please try again.' };
}

export function createGenerateHandler({ generate, env = process.env, log = console.warn }) {
  return async function handle(request) {
    const requestId = randomUUID();
    if (request.method !== 'POST') {
      return json({ error: { code: 'METHOD_NOT_ALLOWED', message: 'Use POST to generate a prompt.' }, requestId }, 405, { Allow: 'POST' });
    }
    const origin = request.headers.get('origin');
    if (request.headers.get('sec-fetch-site') === 'cross-site' || (origin && origin !== new URL(request.url).origin)) {
      return json({ error: { code: 'ORIGIN_NOT_ALLOWED', message: 'Open Promptly directly to build your prompt.' }, requestId }, 403);
    }
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return json({ error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Send the brief as JSON.' }, requestId }, 415);
    }
    try {
      const brief = await readBrief(request);
      if (!env.GROQ_API_KEY?.trim()) {
        throw new RequestError('AI generation isn’t configured yet. The site owner needs to add the Groq API key.', 503, 'NOT_CONFIGURED');
      }
      const timeout = AbortSignal.timeout(45_000);
      const signal = AbortSignal.any([request.signal, timeout]);
      const result = await generate(brief, { signal });
      if (result.finishReason === 'length') {
        throw new RequestError('The AI response was cut short. Please shorten the brief and try again.', 502, 'INCOMPLETE_OUTPUT');
      }
      if (typeof result.text !== 'string' || result.text.trim().length < 40 || result.text.length > 30_000 || ['error', 'content-filter', 'tool-calls', 'interrupted'].includes(result.finishReason)) {
        throw new RequestError('The AI service didn’t return a usable prompt. Please revise the brief and try again.', 502, 'EMPTY_OUTPUT');
      }
      return json({ prompt: appendSourceBrief(result.text, brief), requestId });
    } catch (error) {
      const failure = error instanceof RequestError
        ? { status: error.status, code: error.code, message: error.message }
        : providerError(error);
      // Log diagnostic codes only: no prompt content, credentials, or provider payloads.
      if (failure.status >= 500) log(JSON.stringify({ event: 'prompt_generation_failed', requestId, code: failure.code }));
      return json({ error: { code: failure.code, message: failure.message }, requestId }, failure.status, failure.status === 429 ? { 'Retry-After': '60' } : {});
    }
  };
}
