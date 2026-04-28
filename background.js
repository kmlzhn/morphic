/* ═══════════════════════════════════════════
   MORPHIC — Background Service Worker
   Routes to Claude (Anthropic) or Perplexity
   based on the user's active provider setting.
═══════════════════════════════════════════ */

const MAX_TOKENS = 4096;

/* ─────────────────────────────────────────
   API CONFIGS
───────────────────────────────────────── */
const API = {
  claude: {
    url:          'https://api.anthropic.com/v1/messages',
    defaultModel: 'claude-haiku-4-5',
    storageKey:   'claudeApiKey',
    modelKey:     'claudeModel',
  },
  perplexity: {
    url:          'https://api.perplexity.ai/chat/completions',
    defaultModel: 'sonar',
    storageKey:   'perplexityApiKey',
    modelKey:     'perplexityModel',
  },
};

/* ─────────────────────────────────────────
   MESSAGE LISTENER
───────────────────────────────────────── */
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type !== 'TRANSFORM') return false;

  handleTransform(message)
    .then(sendResponse)
    .catch(err => {
      console.error('[Morphic] Unhandled background error:', err);
      sendResponse({ error: 'Internal error: ' + (err.message || 'unknown') });
    });

  return true; // keep channel open for async response
});

/* ─────────────────────────────────────────
   MAIN HANDLER
───────────────────────────────────────── */
async function handleTransform({ command, pageContent, history = [] }) {
  // Load all relevant keys + active provider in one call
  const stored = await chrome.storage.local.get([
    'activeProvider',
    'claudeApiKey',
    'perplexityApiKey',
    'claudeModel',
    'perplexityModel',
  ]);

  const provider = stored.activeProvider || 'perplexity';
  const cfg      = API[provider];
  const apiKey   = stored[cfg.storageKey];
  const model    = stored[cfg.modelKey] || cfg.defaultModel;

  if (!apiKey) {
    const name = provider === 'claude' ? 'Claude' : 'Perplexity';
    return {
      error: `No ${name} API key found. Click the Morphic icon in the toolbar to add one.`,
    };
  }

  // Detect corrupted key (bullet characters from old masked-save bug)
  if (!isHeaderSafe(apiKey)) {
    return {
      error: 'Your saved API key is corrupted (contains invalid characters). Open the Morphic settings popup, paste your real key, and click Save Key.',
    };
  }

  const prompt = buildPrompt(command, pageContent, history);

  if (provider === 'claude') {
    return callClaude(apiKey, model, prompt, history);
  } else {
    return callPerplexity(apiKey, model, prompt, history);
  }
}

/* ─────────────────────────────────────────
   CLAUDE (Anthropic) API
───────────────────────────────────────── */
async function callClaude(apiKey, model, prompt, history = []) {
  // Build multi-turn messages: prior exchanges + current prompt
  const priorMessages = buildPriorMessages(history, prompt);

  let res;
  try {
    res = await fetch(API.claude.url, {
      method: 'POST',
      headers: {
        'x-api-key':          apiKey,
        'anthropic-version':  '2023-06-01',
        'content-type':       'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: MAX_TOKENS,
        messages: priorMessages,
      }),
    });
  } catch (_) {
    return { error: 'Network error reaching Claude API. Check your connection.' };
  }

  if (!res.ok) return handleHttpError(res, 'Claude');

  const data    = await res.json();
  const rawText = data?.content?.[0]?.text ?? '';
  return finalize(rawText, 'Claude');
}

/* ─────────────────────────────────────────
   PERPLEXITY API  (OpenAI-compatible)
───────────────────────────────────────── */
async function callPerplexity(apiKey, model, prompt, history = []) {
  const priorMessages = buildPriorMessages(history, prompt);

  let res;
  try {
    res = await fetch(API.perplexity.url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'content-type':  'application/json',
      },
      body: JSON.stringify({
        model,
        max_tokens: MAX_TOKENS,
        messages: [
          {
            role:    'system',
            content: 'You are a UI transformation engine. Return only valid HTML documents, nothing else.',
          },
          ...priorMessages,
        ],
      }),
    });
  } catch (_) {
    return { error: 'Network error reaching Perplexity API. Check your connection.' };
  }

  if (!res.ok) return handleHttpError(res, 'Perplexity');

  const data    = await res.json();
  const rawText = data?.choices?.[0]?.message?.content ?? '';
  return finalize(rawText, 'Perplexity');
}

/* ─────────────────────────────────────────
   SHARED HELPERS
───────────────────────────────────────── */
async function handleHttpError(res, providerName) {
  let detail = '';
  try {
    const body = await res.json();
    detail = body?.error?.message || body?.detail || '';
  } catch (_) {}

  if (res.status === 401) {
    return { error: `Invalid ${providerName} API key. Update it in the Morphic settings popup.` };
  }
  if (res.status === 429) {
    return { error: 'Rate limit reached. Wait a moment and try again.' };
  }
  return { error: `${providerName} API error ${res.status}${detail ? ': ' + detail : ''}` };
}

function finalize(rawText, providerName) {
  const html = extractHTML(rawText);
  if (!html) {
    return { error: `${providerName} returned an unexpected response. Try rephrasing your command.` };
  }
  return { html };
}

function isHeaderSafe(str) {
  return typeof str === 'string' && /^[\x00-\xFF]*$/.test(str) && !str.includes('•') && !str.includes('…');
}

function extractHTML(text) {
  text = text.trim();

  // Strip ```html … ``` or ``` … ``` fences
  const fenceMatch = text.match(/^```(?:html)?\s*([\s\S]*?)```\s*$/i);
  if (fenceMatch) text = fenceMatch[1].trim();

  if (text.toLowerCase().includes('<!doctype html') || text.toLowerCase().startsWith('<html')) {
    return text;
  }
  return null;
}

/* ─────────────────────────────────────────
   BUILD MULTI-TURN MESSAGE ARRAY
   Converts stored chat history into the
   messages format both APIs expect, then
   appends the new user prompt at the end.
───────────────────────────────────────── */
function buildPriorMessages(history, currentPrompt) {
  // history entries are { role, content } — keep only user/assistant turns
  // and exclude the last user entry (that's currentPrompt)
  const cleaned = history
    .filter(m => m.role === 'user' || m.role === 'assistant')
    .slice(0, -1); // drop the last user msg — it's the current one

  return [
    ...cleaned.map(m => ({ role: m.role, content: m.content })),
    { role: 'user', content: currentPrompt },
  ];
}

/* ─────────────────────────────────────────
   PROMPT BUILDER  (shared by both providers)
───────────────────────────────────────── */
function buildPrompt(command, { title, url, text, headings }, history = []) {
  const headingBlock = headings ? `\nHeadings on the page:\n${headings}\n` : '';

  const historyNote = history.length > 2
    ? `\nThis is a follow-up in an ongoing conversation. The user has already made ${Math.floor(history.length / 2)} change(s) to this page. Apply the new request on top of or in the spirit of previous transformations.\n`
    : '';

  return `You are a UI transformation engine for a Chrome extension called Morphic.

The user is visiting this page:
  Title : ${title}
  URL   : ${url}
${headingBlock}${historyNote}
Page content (first 3000 chars):
"""
${text}
"""

The user's transformation request: "${command}"

Your task:
- Return ONLY a complete, self-contained HTML document.
- Display the SAME information from the page, redesigned as the user requested.
- The design must be beautiful, modern, and readable.
- Use system-ui or Inter as the font (import from Google Fonts if needed).
- Include all CSS inline inside a <style> tag in the <head>.
- Do NOT rely on any external JS libraries or frameworks.
- Do NOT include any <script> tags.
- The document must work as a standalone page (no external dependencies except Google Fonts).
- Start your response with <!DOCTYPE html> and end with </html>.
- Return ONLY the HTML. No explanations, no markdown, no code fences.`;
}
