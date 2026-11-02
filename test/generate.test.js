import test from 'node:test';
import assert from 'node:assert/strict';
import { createGenerateHandler, MAX_BODY_BYTES } from '../lib/handler.js';
import { createPromptGenerator, DEFAULT_MODEL } from '../lib/groq.js';
import { SYSTEM_PROMPT } from '../lib/brief.js';

const brief = {
  purpose: 'writing',
  idea: 'Write a warm project update email.',
  audience: 'A long-term client',
  context: 'Delivery is Friday, November 6.',
  requirements: 'Under 180 words. No excuses. Include two options. Budget: $300. Keep “naïve” unchanged.',
  tone: 'Warm & friendly',
  format: 'Email or message',
  length: 'Short & focused',
  model: 'Claude',
};
const aiText = 'ROLE\nYou are an experienced client communications editor.\n\nTASK\nDraft the email described in the user brief. Keep it warm, concise, and accountable.';
const env = { GROQ_API_KEY: 'test-key-not-a-real-secret' };
function request(body = brief, { method = 'POST', headers = {}, raw } = {}) {
  return new Request('https://promptly.example/api/generate', {
    method,
    headers: { 'Content-Type': 'application/json', Origin: 'https://promptly.example', ...headers },
    ...(method === 'GET' ? {} : { body: raw ?? JSON.stringify(body) }),
  });
}
function handler(generate = async () => ({ text: aiText, finishReason: 'stop' }), customEnv = env) {
  return createGenerateHandler({ generate, env: customEnv, log: () => {} });
}

test('returns AI-written instructions and preserves every supplied brief field', async () => {
  let received;
  const response = await handler(async data => { received = data; return { text: aiText, finishReason: 'stop' }; })(request());
  assert.equal(response.status, 200);
  assert.deepEqual(received, brief);
  const body = await response.json();
  assert.ok(body.prompt.startsWith(aiText));
  for (const field of ['idea', 'audience', 'context', 'requirements', 'tone', 'format', 'length', 'model']) assert.ok(body.prompt.includes(brief[field]), field);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.ok(!JSON.stringify(body).includes(env.GROQ_API_KEY));
});

test('rejects missing, malformed, and oversized fields before calling the provider', async () => {
  let calls = 0;
  const run = handler(async () => { calls++; });
  for (const data of [null, [], {}, { ...brief, idea: '  ' }, { ...brief, idea: 'x'.repeat(5001) }, { ...brief, context: {} }, { ...brief, tone: 'arbitrary' }, { ...brief, purpose: '__proto__' }, { ...brief, purpose: { toString: 'bad' } }, { ...brief, providerModel: 'expensive-model' }]) {
    assert.equal((await run(request(data))).status, 400);
  }
  assert.equal((await run(request(undefined, { raw: '{not json' }))).status, 400);
  assert.equal(calls, 0);
});

test('rejects cross-site, wrong-method, and unsupported content type requests', async () => {
  const run = handler();
  const wrongMethod = await run(request(undefined, { method: 'GET' }));
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.get('allow'), 'POST');
  assert.equal((await run(request(brief, { headers: { Origin: 'https://other.example' } }))).status, 403);
  assert.equal((await run(request(brief, { headers: { 'Sec-Fetch-Site': 'cross-site' } }))).status, 403);
  assert.equal((await run(request(brief, { headers: { 'Content-Type': 'text/plain' } }))).status, 415);
});

test('enforces body limits even without Content-Length', async () => {
  assert.equal((await handler()(request(brief, { raw: ' '.repeat(MAX_BODY_BYTES + 1) }))).status, 413);
  assert.equal((await handler()(request(brief, { headers: { 'Content-Length': String(MAX_BODY_BYTES + 1) } }))).status, 413);
});

test('missing credentials returns a useful error without calling Groq', async () => {
  const response = await handler(() => assert.fail('provider must not be called'), {})(request());
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'NOT_CONFIGURED');
});

test('provider authentication and rate-limit errors are sanitized', async () => {
  for (const [providerStatus, responseStatus, code] of [[401, 503, 'PROVIDER_AUTH'], [403, 503, 'PROVIDER_AUTH'], [402, 503, 'PROVIDER_QUOTA'], [429, 429, 'PROVIDER_BUSY'], [500, 502, 'GENERATION_FAILED']]) {
    const response = await handler(async () => { throw Object.assign(new Error('private upstream details: '+env.GROQ_API_KEY), { statusCode: providerStatus }); })(request());
    assert.equal(response.status, responseStatus);
    const value = await response.json();
    assert.equal(value.error.code, code);
    assert.ok(!JSON.stringify(value).includes(env.GROQ_API_KEY));
    if (providerStatus === 429) assert.equal(response.headers.get('retry-after'), '60');
  }
});

test('empty and truncated generations do not replace the user’s prompt', async () => {
  for (const result of [{ text: '', finishReason: 'stop' }, { text: aiText, finishReason: 'length' }, { text: aiText, finishReason: 'content-filter' }, { text: aiText, finishReason: 'interrupted' }]) {
    const response = await handler(async () => result)(request());
    assert.equal(response.status, 502);
    assert.ok(!(await response.json()).prompt);
  }
});

test('cancellation is passed through and timeouts return a retryable error', async () => {
  const controller = new AbortController();
  controller.abort();
  const req = new Request(request(), { signal: controller.signal });
  let aborted;
  const response = await handler(async (_, { signal }) => { aborted = signal.aborted; throw new DOMException('timeout', 'TimeoutError'); })(req);
  assert.equal(aborted, true);
  assert.equal(response.status, 504);
});

test('real SDK/provider serializes the Groq request and returns only final text', async () => {
  let outgoing;
  const generate = createPromptGenerator({
    env,
    fetch: async (url, options) => {
      outgoing = { url: String(url), headers: new Headers(options.headers), body: JSON.parse(options.body) };
      return Response.json({
        id: 'chatcmpl-test', object: 'chat.completion', created: 1, model: DEFAULT_MODEL,
        choices: [{ index: 0, message: { role: 'assistant', content: aiText, reasoning: 'private internal reasoning' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 100, completion_tokens: 40, total_tokens: 140 },
      });
    },
  });
  const response = await handler(generate)(request());
  assert.equal(response.status, 200);
  assert.equal(outgoing.url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(outgoing.headers.get('authorization'), 'Bearer '+env.GROQ_API_KEY);
  assert.equal(outgoing.body.model, DEFAULT_MODEL);
  assert.ok(outgoing.body.messages.some(m => m.content === SYSTEM_PROMPT));
  assert.ok(outgoing.body.messages.some(m => m.content.includes(JSON.stringify(brief))));
  assert.equal(outgoing.body.reasoning_format, 'parsed');
  assert.equal(outgoing.body.reasoning_effort, 'low');
  assert.ok(outgoing.body.max_completion_tokens === 4096 || outgoing.body.max_tokens === 4096);
  const output = await response.text();
  assert.ok(!output.includes('private internal reasoning'));
  assert.ok(!output.includes(env.GROQ_API_KEY));
});

test('Groq HTTP errors through the real SDK are handled without automatic retries', async () => {
  let calls = 0;
  const generate = createPromptGenerator({ env, fetch: async () => {
    calls++;
    return Response.json({ error: { message: 'private upstream message', type: 'rate_limit_exceeded', code: 'rate_limit_exceeded' } }, { status: 429 });
  } });
  const response = await handler(generate)(request());
  assert.equal(response.status, 429);
  assert.equal(calls, 1);
  assert.equal((await response.json()).error.code, 'PROVIDER_BUSY');
});
