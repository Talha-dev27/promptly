# Promptly — Groq-powered prompt builder

A graphite and electric blue website with a working AI backend for Vercel. Users describe their goal, add context and requirements, choose an answer style, and receive an editable prompt to paste into their preferred AI tool.

## Activate it on Vercel

1. Unzip this project and put the contents of `promptly/` in a GitHub repository.
2. Import that repository into Vercel. Set the Root Directory to the folder containing `package.json` and `vercel.json`, **not** `public/`.
3. Choose the **Other** framework preset and Node.js **24.x**. The included configuration supplies the install command, skips the build step, serves `public/`, and deploys `api/generate.js` as a server function.
4. Open the Vercel project's **Settings → Environment Variables** and add **`GROQ_API_KEY`** with your Groq key. Select Production and any Preview environments you want to test. Keep it a server-side secret; do not prefix it with `PUBLIC_` or add it to a frontend file.
5. Deploy (or redeploy after adding/changing the variable).
6. Open the website, enter an idea, continue through the three steps, and click **Build my prompt**.
7. Add your domain under **Settings → Domains**, then use the DNS records Vercel provides.

**This replaces the previous static-only package.** Use this entire folder structure. If the existing Vercel project has an Output Directory override of `.`, change it to `public` or disable the override so `vercel.json` applies.

No API key is included in this download. You do not need to send a key in chat. Create/manage your key at https://console.groq.com/keys and enter it directly in Vercel.

## How generation works

The browser posts the form to `/api/generate`. The server validates it, calls Groq through the AI SDK, and returns the finished prompt. The AI is instructed to create a task-specific prompt, not perform the user's task. The server appends the original brief so numbers, exclusions, context, and other constraints remain available in full.

The default Groq model is `openai/gpt-oss-120b`, verified in Groq's production model catalog during implementation. You can set the optional **`GROQ_MODEL`** environment variable to another text model enabled in your Groq account. Model access can depend on your account. The website's ChatGPT/Claude/Gemini selector is the intended destination for the resulting prompt, not the provider used to generate it.

The request path includes:

- Server-side key handling; the browser receives no credential.
- Validation of purpose, preferences, input types, and field lengths.
- A 96 KiB request body limit and 4,096 output-token cap.
- A 45-second provider timeout, no automatic provider retries, and a 55-second browser timeout.
- A loading indicator, cancellation, duplicate-request prevention, and actionable errors.
- Preserved form answers and previous output when generation fails.
- No automatic template fallback masquerading as AI output.
- No prompt content, credential, reasoning, or upstream response body in application error logs.
- `no-store` API responses and browser cross-site request checks.

This is a public generator without user accounts. Browser origin checks are not authentication or bot rate limiting. For a public launch, configure a Vercel Firewall rate limit for `POST /api/generate` and set the Groq project's usage/spend limits to your budget. The application does not provide a distributed per-user rate limiter.

## Data handling

Pressing Build sends the brief to your Vercel function and Groq. Promptly does not write prompts to a server database. Groq's own data terms apply. Saved prompts remain in the browser's localStorage on the same origin, with a limit of 50 saved entries; clearing browser storage removes them. Changing from a preview domain to a custom domain creates a separate browser collection.

## Local development

Install Node.js 24, then run from this project folder:

```sh
npx --yes pnpm@12.16.1 install --frozen-lockfile
cp .env.example .env.local
```

Open `.env.local` in your editor and set `GROQ_API_KEY` there. The file is ignored by Git and Vercel uploads. Do not put the real key in `.env.example`.

```sh
npm run dev
```

Visit http://127.0.0.1:4173. The local server serves only the allowlisted public assets and the generation endpoint. Opening `index.html` directly or using Python's static server cannot run this backend.

```sh
npm test
npm run check
```

## Project layout

```text
api/generate.js          Vercel function entry point
lib/brief.js             Server validation and prompt-design instructions
lib/groq.js              Groq SDK integration and model configuration
lib/handler.js           HTTP handling, input limits, and safe errors
public/index.html       Frontend interface
public/styles.css       Graphite and electric blue theme, responsive layout, and motion
public/app.js           Form flow, API calls, copy, save, and download
public/icon.svg         Site icon
scripts/dev.mjs         Local frontend and backend server
test/                   API, SDK integration, and frontend behavior tests
.env.example            Empty credential template
vercel.json             Vercel hosting and function configuration
package.json            Dependencies and commands
pnpm-lock.yaml          Locked dependency versions
```

## Verification

Automated tests cover validation, request limits, origin checks, missing keys, timeout and provider errors, preserving the original brief, and real SDK request/response handling with a simulated Groq HTTP response. Frontend code tests cover submitting the complete form, showing returned output, handling errors, preserving edits, preventing duplicate requests, and cancellation.

The real local HTTP server returned 200 for the website, 404 for a private source file, and the expected 503 `NOT_CONFIGURED` response before a key was provided. **A real Groq generation and a Vercel deployment have not been tested because credentials/deployment access were not configured for this project.** The current browser automation session could not inspect the preview, so frontend integration was tested at the code level rather than through a fresh browser session.

## References

- Groq keys: https://console.groq.com/keys
- Groq supported models: https://console.groq.com/docs/models
- Groq data handling: https://console.groq.com/docs/your-data
- AI SDK Groq provider: https://ai-sdk.dev/providers/ai-sdk-providers/groq
- Vercel Functions: https://vercel.com/docs/functions/quickstart
- Vercel environment variables: https://vercel.com/docs/environment-variables
- Domain setup: https://vercel.com/docs/domains/working-with-domains/add-a-domain
