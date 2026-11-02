import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');

// Exercise the frontend's own event handlers as code without a browser or real provider.
function frontend(fetchImpl) {
  const nodes = new Map();
  function element(id = '') {
    return {
      id, value: '', hidden: false, disabled: false, innerHTML: '', textContent: '',
      dataset: {}, tagName: 'INPUT', children: [], events: {}, attributes: {},
      classList: { toggle() {}, add() {}, remove() {} },
      setAttribute(name, value) { this.attributes[name] = value; },
      removeAttribute(name) { delete this.attributes[name]; },
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      addEventListener(name, callback) { this.events[name] = callback; },
      focus() {}, scrollIntoView() {},
      querySelector() { return element(); },
    };
  }
  const node = id => { if (!nodes.has(id)) nodes.set(id, element(id)); return nodes.get(id); };
  const document = {
    getElementById: node,
    querySelectorAll(selector) { return selector === 'button, input, textarea, select' ? [...nodes.values()] : []; },
    querySelector(selector) { return node(selector); },
    createElement: () => element(),
  };
  for (const id of ['preview-card','generation-state','cancel-generation','continue-button','generation-error','preview-status','prompt-output','prompt-form','empty-preview','result-preview']) node(id);
  const values = { idea:'Write a client update', audience:'Client', context:'Friday deadline', requirements:'Under 180 words', tone:'Warm & friendly', format:'Email or message', length:'Balanced', model:'Claude' };
  for (const [id, value] of Object.entries(values)) node(id).value = value;
  node('preview-status').innerHTML = '<i></i> IN THE MAKING';
  const context = vm.createContext({
    document, fetch: fetchImpl, localStorage: { getItem: () => null },
    navigator: {}, crypto: { randomUUID: () => 'test-id' },
    AbortController, Error, TypeError, console,
    matchMedia: () => ({ matches: false }),
    setTimeout: () => 1, clearTimeout() {},
  });
  vm.runInContext(source, context);
  const submit = () => node('prompt-form').events.submit({ preventDefault() {} });
  return { node, context, submit, values };
}

async function finishStep(ui) { await ui.submit(); await ui.submit(); }

test('frontend submits the complete brief and displays the API response', async () => {
  let captured;
  const output = 'AI-written prompt returned by the server, with all task constraints.';
  const ui = frontend(async (url, options) => {
    captured = { url, options };
    return { ok: true, json: async () => ({ prompt: output }) };
  });
  await finishStep(ui);
  await ui.submit();
  assert.equal(captured.url, '/api/generate');
  assert.equal(captured.options.method, 'POST');
  assert.deepEqual(JSON.parse(captured.options.body), { ...ui.values, purpose: 'writing' });
  assert.equal(ui.node('prompt-output').value, output);
  assert.equal(ui.node('preview-status').innerHTML, '<i></i> AI GENERATED');
  assert.equal(ui.node('continue-button').disabled, false);
  assert.equal(ui.node('generation-state').hidden, true);
});

test('frontend preserves the previous edited prompt when the API fails', async () => {
  const ui = frontend(async () => ({ ok: false, json: async () => ({ error: { message: 'Groq limit reached. Try again later.' } }) }));
  vm.runInContext("displayPrompt('My previous edited prompt');", ui.context);
  await finishStep(ui);
  await ui.submit();
  assert.equal(ui.node('prompt-output').value, 'My previous edited prompt');
  assert.equal(ui.node('generation-error').textContent, 'Groq limit reached. Try again later.');
  assert.equal(ui.node('generation-error').hidden, false);
  assert.equal(ui.node('idea').value, ui.values.idea);
  assert.equal(ui.node('continue-button').disabled, false);
});

test('frontend prevents duplicate requests and allows cancellation', async () => {
  let calls = 0;
  const ui = frontend((_url, options) => new Promise((_resolve, reject) => {
    calls++;
    options.signal.addEventListener('abort', () => reject(new DOMException('Cancelled', 'AbortError')));
  }));
  await finishStep(ui);
  const pending = ui.submit();
  assert.equal(ui.node('continue-button').disabled, true);
  assert.equal(ui.node('generation-state').hidden, false);
  await ui.submit();
  assert.equal(calls, 1);
  ui.node('cancel-generation').events.click();
  await pending;
  assert.equal(ui.node('continue-button').disabled, false);
  assert.equal(ui.node('generation-state').hidden, true);
  assert.equal(ui.node('generation-error').hidden, true);
  assert.equal(ui.node('idea').value, ui.values.idea);
});

test('frontend handles a non-JSON server response without losing the brief', async () => {
  const ui = frontend(async () => ({ ok: false, json: async () => { throw new Error('HTML 502'); } }));
  await finishStep(ui);
  await ui.submit();
  assert.equal(ui.node('generation-error').hidden, false);
  assert.match(ui.node('generation-error').textContent, /could not be reached/);
  assert.equal(ui.node('idea').value, ui.values.idea);
});
