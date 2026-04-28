(() => {
  if (document.getElementById('morphic-root')) return;

  /* ─────────────────────────────────────────────────────────
     STATE
  ───────────────────────────────────────────────────────── */
  let originalBodyHTML = null;
  let isTransformed    = false;
  let isLoading        = false;
  let chatHistory      = []; // { role: 'user'|'assistant', content: string }

  /* ─────────────────────────────────────────────────────────
     ROOT + FLOATING BUTTON
  ───────────────────────────────────────────────────────── */
  const root = document.createElement('div');
  root.id = 'morphic-root';

  const fab = document.createElement('button');
  fab.id        = 'morphic-fab';
  fab.className = 'morphic-fab';
  fab.innerHTML = '✦ Morphic';

  /* ─────────────────────────────────────────────────────────
     PANEL SCAFFOLD
  ───────────────────────────────────────────────────────── */
  const panel = document.createElement('div');
  panel.id        = 'morphic-panel';
  panel.className = 'morphic-panel morphic-panel--hidden';

  panel.innerHTML = `
    <!-- Header -->
    <div class="morphic-header">
      <div class="morphic-header-left">
        <span class="morphic-header-dot"></span>
        <span class="morphic-header-title">✦ Morphic</span>
      </div>
      <div class="morphic-header-actions">
        <button class="morphic-icon-btn" id="morphic-clear" title="Clear chat">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/>
          </svg>
        </button>
        <button class="morphic-icon-btn" id="morphic-close" title="Close">✕</button>
      </div>
    </div>

    <!-- Chat messages area -->
    <div class="morphic-messages" id="morphic-messages">
      <!-- Empty state / chips shown here until first message -->
      <div class="morphic-empty" id="morphic-empty">
        <div class="morphic-empty-icon">✦</div>
        <p class="morphic-empty-text">What would you like to change?</p>
        <div class="morphic-chips" id="morphic-chips">
          <button class="morphic-chip" data-cmd="Apply a beautiful dark mode">🌙 Dark mode</button>
          <button class="morphic-chip" data-cmd="Simplify the page, keep only the main content">🧹 Simplify</button>
          <button class="morphic-chip" data-cmd="Show as kanban board">🗂 Kanban</button>
          <button class="morphic-chip" data-cmd="Remove ads and distracting elements">🚫 Remove ads</button>
          <button class="morphic-chip" data-cmd="Make it look like a beautiful magazine article">📰 Magazine</button>
          <button class="morphic-chip" data-cmd="Turn this into a minimal reading view with large text">📖 Reader view</button>
        </div>
      </div>
    </div>

    <!-- Input bar -->
    <div class="morphic-input-bar">
      <textarea
        class="morphic-textarea"
        id="morphic-textarea"
        placeholder="Tell Morphic what to change…"
        rows="1"
        autocomplete="off"
        spellcheck="false"
      ></textarea>
      <button class="morphic-send-btn" id="morphic-send" aria-label="Send">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
        </svg>
      </button>
    </div>
  `;

  root.appendChild(fab);
  root.appendChild(panel);
  document.documentElement.appendChild(root);

  /* ─────────────────────────────────────────────────────────
     WIRE FAB + CLOSE
  ───────────────────────────────────────────────────────── */
  fab.addEventListener('click', togglePanel);
  panel.querySelector('#morphic-close').addEventListener('click', closePanel);
  panel.querySelector('#morphic-clear').addEventListener('click', clearChat);

  function togglePanel() {
    if (panel.classList.contains('morphic-panel--hidden')) {
      openPanel();
    } else {
      closePanel();
    }
  }

  function openPanel() {
    panel.classList.replace('morphic-panel--hidden', 'morphic-panel--visible');
    getTextarea().focus();
  }

  function closePanel() {
    panel.classList.replace('morphic-panel--visible', 'morphic-panel--hidden');
  }

  function clearChat() {
    chatHistory = [];
    const msgs = document.getElementById('morphic-messages');
    msgs.innerHTML = '';
    msgs.appendChild(buildEmptyState());
    wireChips();
  }

  /* ─────────────────────────────────────────────────────────
     EMPTY STATE BUILDER
  ───────────────────────────────────────────────────────── */
  function buildEmptyState() {
    const empty = document.createElement('div');
    empty.className = 'morphic-empty';
    empty.id = 'morphic-empty';
    empty.innerHTML = `
      <div class="morphic-empty-icon">✦</div>
      <p class="morphic-empty-text">What would you like to change?</p>
      <div class="morphic-chips" id="morphic-chips">
        <button class="morphic-chip" data-cmd="Apply a beautiful dark mode">🌙 Dark mode</button>
        <button class="morphic-chip" data-cmd="Simplify the page, keep only the main content">🧹 Simplify</button>
        <button class="morphic-chip" data-cmd="Show as kanban board">🗂 Kanban</button>
        <button class="morphic-chip" data-cmd="Remove ads and distracting elements">🚫 Remove ads</button>
        <button class="morphic-chip" data-cmd="Make it look like a beautiful magazine article">📰 Magazine</button>
        <button class="morphic-chip" data-cmd="Turn this into a minimal reading view with large text">📖 Reader view</button>
      </div>
    `;
    return empty;
  }

  /* ─────────────────────────────────────────────────────────
     CHIP CLICKS
  ───────────────────────────────────────────────────────── */
  wireChips();

  function wireChips() {
    panel.querySelectorAll('.morphic-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        getTextarea().value = chip.dataset.cmd;
        autoResize(getTextarea());
        getTextarea().focus();
      });
    });
  }

  /* ─────────────────────────────────────────────────────────
     TEXTAREA — auto-resize + send on Enter
  ───────────────────────────────────────────────────────── */
  function getTextarea() {
    return document.getElementById('morphic-textarea');
  }

  panel.querySelector('#morphic-textarea').addEventListener('input', function () {
    autoResize(this);
  });

  panel.querySelector('#morphic-textarea').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  });

  panel.querySelector('#morphic-send').addEventListener('click', handleSend);

  function autoResize(el) {
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 120) + 'px';
  }

  /* ─────────────────────────────────────────────────────────
     SEND HANDLER
  ───────────────────────────────────────────────────────── */
  async function handleSend() {
    if (isLoading) return;
    const ta      = getTextarea();
    const command = ta.value.trim();
    if (!command) return;

    // Hide empty state once first message sent
    document.getElementById('morphic-empty')?.remove();

    appendMessage('user', command);
    ta.value = '';
    autoResize(ta);

    chatHistory.push({ role: 'user', content: command });

    const typingId = showTyping();
    isLoading = true;
    setInputLocked(true);
    fab.classList.add('morphic-fab--loading');

    const finish = (errMsg) => {
      isLoading = false;
      setInputLocked(false);
      fab.classList.remove('morphic-fab--loading');
      removeTyping(typingId);
      if (errMsg) {
        appendMessage('assistant', errMsg, true);
        chatHistory.push({ role: 'assistant', content: errMsg });
      }
    };

    let pageContent;
    try {
      pageContent = readPage();
    } catch (e) {
      finish('Could not read the page. Try refreshing and reloading the extension.');
      return;
    }

    // ── Guard: if extension was reloaded but the page wasn't refreshed,
    //    chrome.runtime.id becomes undefined (invalidated context).
    if (!chrome.runtime?.id) {
      finish('⟳ Extension was reloaded — please refresh this page (⌘R on Mac / F5 on Windows) and try again.');
      return;
    }

    const response = await sendToBackground({
      type: 'TRANSFORM',
      command,
      pageContent,
      history: chatHistory.slice(-10),
    });

    if (isLoading === false) return; // timeout already fired
    finish();

    if (response.error) {
      appendMessage('assistant', response.error, true);
      chatHistory.push({ role: 'assistant', content: response.error });
      return;
    }

    injectTransformation(response.html);
    const confirm = randomConfirmation(command);
    appendMessage('assistant', confirm);
    chatHistory.push({ role: 'assistant', content: confirm });
  }

  /* ─────────────────────────────────────────────────────────
     SEND TO BACKGROUND — with timeout + retry on wake-up delay
  ───────────────────────────────────────────────────────── */
  function sendToBackground(msg) {
    return new Promise((resolve) => {
      let settled = false;

      const done = (result) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      // 45-second hard timeout
      const timeoutId = setTimeout(() => {
        done({ error: 'The AI is taking too long to respond. Check your API key and internet connection, then try again.' });
      }, 45000);

      const attempt = (retryCount) => {
        // Re-check context validity on each attempt
        if (!chrome.runtime?.id) {
          clearTimeout(timeoutId);
          done({ error: '⟳ Extension was reloaded — please refresh this page (⌘R) and try again.' });
          return;
        }

        try {
          chrome.runtime.sendMessage(msg, (response) => {
            clearTimeout(timeoutId);

            if (chrome.runtime.lastError) {
              const errText = chrome.runtime.lastError.message || '';
              // Service worker may have just been woken — retry once after 800ms
              if (retryCount < 1 && errText.toLowerCase().includes('receiving end does not exist')) {
                setTimeout(() => attempt(retryCount + 1), 800);
                return;
              }
              // Context invalidated
              if (errText.toLowerCase().includes('extension context invalidated')) {
                done({ error: '⟳ Extension was reloaded — please refresh this page (⌘R) and try again.' });
                return;
              }
              done({ error: 'Background error: ' + errText });
              return;
            }

            done(response || { error: 'Background returned empty response. Try again.' });
          });
        } catch (e) {
          clearTimeout(timeoutId);
          // Synchronous throw = invalidated context
          done({ error: '⟳ Extension was reloaded — please refresh this page (⌘R) and try again.' });
        }
      };

      attempt(0);
    });
  }

  /* ─────────────────────────────────────────────────────────
     CONFIRMATION MESSAGES
  ───────────────────────────────────────────────────────── */
  function randomConfirmation(cmd) {
    const lc = cmd.toLowerCase();
    if (lc.includes('dark'))    return 'Done! Dark mode applied. Want to tweak anything — colors, fonts, spacing?';
    if (lc.includes('kanban'))  return 'Done! Restructured as a kanban board. Want to adjust columns or labels?';
    if (lc.includes('simplif')) return 'Done! Stripped it down to just the essentials. Anything else to clean up?';
    if (lc.includes('ad') || lc.includes('distract')) return 'Done! Removed distracting elements. Looks cleaner now — anything else?';
    if (lc.includes('magazine')) return 'Done! Styled as a magazine layout. Want to adjust the typography or colors?';
    if (lc.includes('read'))    return 'Done! Reader view applied. Want a different font size or line spacing?';
    return 'Done! Page transformed. Keep chatting to refine it further — I remember your previous changes.';
  }

  /* ─────────────────────────────────────────────────────────
     MESSAGE BUBBLES
  ───────────────────────────────────────────────────────── */
  function appendMessage(role, text, isError = false) {
    const msgs = document.getElementById('morphic-messages');

    const row = document.createElement('div');
    row.className = `morphic-msg-row morphic-msg-row--${role}`;

    if (role === 'assistant') {
      const avatar = document.createElement('div');
      avatar.className = 'morphic-avatar';
      avatar.textContent = '✦';
      row.appendChild(avatar);
    }

    const bubble = document.createElement('div');
    bubble.className = `morphic-bubble morphic-bubble--${role}${isError ? ' morphic-bubble--error' : ''}`;
    bubble.textContent = text;
    row.appendChild(bubble);

    msgs.appendChild(row);
    scrollToBottom(msgs);
  }

  /* ─────────────────────────────────────────────────────────
     TYPING INDICATOR
  ───────────────────────────────────────────────────────── */
  function showTyping() {
    const msgs = document.getElementById('morphic-messages');
    const id   = 'morphic-typing-' + Date.now();

    const row = document.createElement('div');
    row.className = 'morphic-msg-row morphic-msg-row--assistant';
    row.id = id;

    const avatar = document.createElement('div');
    avatar.className = 'morphic-avatar';
    avatar.textContent = '✦';

    const bubble = document.createElement('div');
    bubble.className = 'morphic-bubble morphic-bubble--assistant morphic-bubble--typing';
    bubble.innerHTML = `
      <span class="morphic-dot"></span>
      <span class="morphic-dot"></span>
      <span class="morphic-dot"></span>
    `;

    row.appendChild(avatar);
    row.appendChild(bubble);
    msgs.appendChild(row);
    scrollToBottom(msgs);
    return id;
  }

  function removeTyping(id) {
    document.getElementById(id)?.remove();
  }

  /* ─────────────────────────────────────────────────────────
     READ PAGE CONTENT
  ───────────────────────────────────────────────────────── */
  function readPage() {
    const headings = Array.from(document.querySelectorAll('h1,h2,h3'))
      .map(el => `${el.tagName}: ${el.innerText.trim()}`)
      .filter(Boolean)
      .slice(0, 40)
      .join('\n');

    const clone    = document.body.cloneNode(true);
    clone.querySelector('#morphic-root')?.remove();
    const rawText  = (clone.innerText || '').slice(0, 3000);

    return { title: document.title, url: window.location.href, text: rawText, headings };
  }

  /* ─────────────────────────────────────────────────────────
     INJECT TRANSFORMATION
  ───────────────────────────────────────────────────────── */
  function injectTransformation(html) {
    if (!isTransformed) {
      originalBodyHTML = document.body.innerHTML;
    }
    isTransformed = true;

    document.body.innerHTML = html;
    document.body.appendChild(root);
    addRestoreButton();
  }

  /* ─────────────────────────────────────────────────────────
     RESTORE
  ───────────────────────────────────────────────────────── */
  function addRestoreButton() {
    document.getElementById('morphic-restore')?.remove();

    const btn = document.createElement('button');
    btn.id        = 'morphic-restore';
    btn.className = 'morphic-restore-btn';
    btn.innerHTML = '↩ Restore original';
    btn.addEventListener('click', restorePage);
    document.body.appendChild(btn);
  }

  function restorePage() {
    if (!originalBodyHTML) return;
    document.body.innerHTML = originalBodyHTML;
    isTransformed    = false;
    originalBodyHTML = null;

    document.body.appendChild(root);
    closePanel();
    appendMessage('assistant', 'Page restored to original. Ready for new commands!');
    chatHistory.push({ role: 'assistant', content: 'Page restored to original.' });
  }

  /* ─────────────────────────────────────────────────────────
     HELPERS
  ───────────────────────────────────────────────────────── */
  function setInputLocked(locked) {
    const ta   = getTextarea();
    const send = document.getElementById('morphic-send');
    if (ta)   ta.disabled   = locked;
    if (send) send.disabled = locked;
  }

  function scrollToBottom(el) {
    requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; });
  }
})();
