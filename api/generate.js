import { createGenerateHandler } from '../lib/handler.js';
import { createPromptGenerator } from '../lib/groq.js';

const handle = createGenerateHandler({ generate: createPromptGenerator() });

export default {
  fetch(request) {
    return handle(request);
  },
};
