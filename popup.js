/* ═══════════════════════════════════════════
   MORPHIC — Popup Script
═══════════════════════════════════════════ */

const PROVIDERS = {
  perplexity: {
    label:      'Perplexity API Key',
    storageKey: 'perplexityApiKey',
    link:       'https://www.perplexity.ai/settings/api',
    linkText:   'Get your Perplexity API key →',
    info:       'Key stored locally in Chrome — never shared.',
    testUrl:    'https://api.perplexity.ai/chat/completions',
    testBody:   (model) => JSON.stringify({
      model,
      max_tokens: 5,
      messages: [{ role: 'user', content: 'Hi' }],
    }),
    testHeaders: (key) => ({
      'Authorization': `Bearer ${key}`,
      'content-type': 'application/json',
    }),
    models: [
      { value: 'sonar',           label: 'Sonar (fast)' },
      { value: 'sonar-pro',       label: 'Sonar Pro (smarter)' },
      { value: 'sonar-reasoning', label: 'Sonar Reasoning' },
    ],
  },
  claude: {
    label:      'Claude API Key',
    storageKey: 'claudeApiKey',
    link:       'https://console.anthropic.com',
    linkText:   'Get your Claude API key →',
    info:       'Key stored locally in Chrome — never shared.',
    testUrl:    'https://api.anthropic.com/v1/messages',
    testBody:   (model) => JSON.stringify({
      model,
      max_tokens: 5,
      messages: [{ role: 'user', content: 'Hi' }],
    }),
    testHeaders: (key) => ({
      'x-api-key':         key,
      'anthropic-version': '2023-06-01',
      'content-type':      'application/json',
    }),
    models: [
      { value: 'claude-haiku-4-5',  label: 'Claude Haiku 4.5 (fast)' },
      { value: 'claude-sonnet-4-5', label: 'Claude Sonnet 4.5 (smarter)' },
    ],
  },
};

/* ─────────────────────────────────────────
   DOM REFS
───────────────────────────────────────── */
const apiKeyInput      = document.getElementById('api-key');
const saveBtn          = document.getElementById('save-btn');
const testBtn          = document.getElementById('test-btn');
const successMsg       = document.getElementById('success-msg');
const errorMsg         = document.getElementById('error-msg');
const toggleVisibility = document.getElementById('toggle-visibility');
const keyLabel         = document.getElementById('key-label');
const keyStatus        = document.getElementById('key-status');
const modelSelect      = document.getElementById('model-select');
const apiLink          = document.getElementById('api-link');
const infoText         = document.getElementById('info-text');
const providerBtns     = document.querySelectorAll('.provider-btn');

let activeProvider = 'perplexity';
let successTimer   = null;

/* ─────────────────────────────────────────
   INIT — load stored settings
───────────────────────────────────────── */
chrome.storage.local.get(
  ['activeProvider', 'claudeApiKey', 'perplexityApiKey', 'claudeModel', 'perplexityModel'],
  data => {
    activeProvider = data.activeProvider || 'perplexity';
    setActiveProvider(activeProvider, data);
  }
);

/* ─────────────────────────────────────────
   PROVIDER TOGGLE
───────────────────────────────────────── */
providerBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    activeProvider = btn.dataset.provider;
    chrome.storage.local.get(
      ['claudeApiKey', 'perplexityApiKey', 'claudeModel', 'perplexityModel'],
      data => setActiveProvider(activeProvider, data)
    );
  });
});

function setActiveProvider(provider, data = {}) {
  const cfg = PROVIDERS[provider];

  providerBtns.forEach(b => b.classList.toggle('active', b.dataset.provider === provider));

  keyLabel.textContent    = cfg.label;
  apiKeyInput.placeholder = 'Paste your API key here…';
  apiLink.href            = cfg.link;
  apiLink.textContent     = cfg.linkText;
  infoText.textContent    = cfg.info;

  modelSelect.innerHTML = '';
  const savedModel = data[`${provider}Model`] || cfg.models[0].value;
  cfg.models.forEach(m => {
    const opt = document.createElement('option');
    opt.value       = m.value;
    opt.textContent = m.label;
    if (m.value === savedModel) opt.selected = true;
    modelSelect.appendChild(opt);
  });

  // Always start with a clear input — show status separately
  apiKeyInput.value = '';
  apiKeyInput.type  = 'password';

  const savedKey = data[cfg.storageKey];
  if (savedKey) {
    keyStatus.textContent = `✓ Key saved (${savedKey.slice(0, 6)}…${savedKey.slice(-4)})`;
    keyStatus.className   = 'key-status key-status--ok';
  } else {
    keyStatus.textContent = 'No key saved yet';
    keyStatus.className   = 'key-status key-status--none';
  }

  hideMessages();
}

/* ─────────────────────────────────────────
   TOGGLE VISIBILITY
───────────────────────────────────────── */
toggleVisibility.addEventListener('click', () => {
  const isPassword  = apiKeyInput.type === 'password';
  apiKeyInput.type  = isPassword ? 'text' : 'password';
  const icon        = document.getElementById('eye-icon');
  icon.innerHTML    = isPassword
    ? `<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
       <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
       <line x1="1" y1="1" x2="23" y2="23"/>`
    : `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
       <circle cx="12" cy="12" r="3"/>`;
});

/* ─────────────────────────────────────────
   SAVE
───────────────────────────────────────── */
saveBtn.addEventListener('click', saveSettings);
apiKeyInput.addEventListener('keydown', e => { if (e.key === 'Enter') saveSettings(); });

function saveSettings() {
  const value = apiKeyInput.value.trim();
  hideMessages();

  if (!value) {
    showError('Paste your API key into the field first.');
    return;
  }

  // Reject if it looks like the old masked display string
  if (value.includes('•') || value.includes('…')) {
    showError('That looks like a masked key — paste your real API key.');
    return;
  }

  if (value.length < 10) {
    showError('Key is too short — make sure you copied the full key.');
    return;
  }

  const cfg           = PROVIDERS[activeProvider];
  const selectedModel = modelSelect.value;

  chrome.storage.local.set(
    {
      activeProvider,
      [cfg.storageKey]:           value,
      [`${activeProvider}Model`]: selectedModel,
    },
    () => {
      if (chrome.runtime.lastError) {
        showError('Failed to save: ' + chrome.runtime.lastError.message);
        return;
      }

      apiKeyInput.value   = '';
      keyStatus.textContent = `✓ Key saved (${value.slice(0, 6)}…${value.slice(-4)})`;
      keyStatus.className   = 'key-status key-status--ok';
      showSuccess();
    }
  );
}

/* ─────────────────────────────────────────
   TEST KEY — makes a tiny real API call
───────────────────────────────────────── */
testBtn.addEventListener('click', async () => {
  hideMessages();
  const cfg = PROVIDERS[activeProvider];

  const stored = await new Promise(resolve =>
    chrome.storage.local.get([cfg.storageKey, `${activeProvider}Model`], resolve)
  );

  const key   = stored[cfg.storageKey];
  const model = stored[`${activeProvider}Model`] || cfg.models[0].value;

  if (!key) {
    showError('No key saved yet — paste and save your key first.');
    return;
  }

  // Detect corrupted key (contains bullet or non-ASCII from old masked-save bug)
  if (!isAsciiSafe(key)) {
    keyStatus.textContent = 'Key is corrupted — please re-enter it';
    keyStatus.className   = 'key-status key-status--err';
    showError('Your saved key contains invalid characters from an old bug. Paste your real key again and click Save Key.');
    return;
  }

  testBtn.textContent = 'Testing…';
  testBtn.disabled    = true;

  try {
    const res = await fetch(cfg.testUrl, {
      method:  'POST',
      headers: cfg.testHeaders(key),
      body:    cfg.testBody(model),
    });

    testBtn.textContent = 'Test →';
    testBtn.disabled    = false;

    if (res.ok) {
      showSuccess('✓ Key works! You\'re all set.');
    } else {
      const body = await res.json().catch(() => ({}));
      const msg  = body?.error?.message || body?.detail || `HTTP ${res.status}`;
      if (res.status === 401) {
        showError(`Invalid key (401) — double-check you copied the full key from the provider dashboard.`);
      } else if (res.status === 403) {
        showError(`Access denied (403) — your key may not have API access enabled.`);
      } else if (res.status === 429) {
        showError(`Rate limited (429) — key works but you've hit the usage limit. Wait and try again.`);
      } else {
        showError(`API responded with error: ${msg}`);
      }
    }
  } catch (err) {
    testBtn.textContent = 'Test →';
    testBtn.disabled    = false;
    showError(`Network error — check your internet connection. (${err.message})`);
  }
});

/* ─────────────────────────────────────────
   UI HELPERS
───────────────────────────────────────── */
function showSuccess(msg) {
  successMsg.textContent = msg || '✓ Saved!';
  successMsg.style.display = 'block';
  errorMsg.style.display   = 'none';
  if (successTimer) clearTimeout(successTimer);
  successTimer = setTimeout(() => { successMsg.style.display = 'none'; }, 3000);
}

function showError(msg) {
  errorMsg.textContent     = msg;
  errorMsg.style.display   = 'block';
  successMsg.style.display = 'none';
}

function hideMessages() {
  successMsg.style.display = 'none';
  errorMsg.style.display   = 'none';
}

/* Returns false if string contains characters outside ISO-8859-1 range
   (those can't go in HTTP headers and indicate a corrupted stored key). */
function isAsciiSafe(str) {
  // eslint-disable-next-line no-control-regex
  return /^[\x00-\xFF]*$/.test(str) && !str.includes('•') && !str.includes('…');
}
