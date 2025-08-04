if (window.__inlineTypingRunning) {
  console.log('Typing already active.');
} else {
  window.__inlineTypingRunning = true;

  if (!document.querySelector('link[href*="style.css"]')) {
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = chrome.runtime.getURL('style.css');
    document.head.appendChild(style);
  }

  let last = null;
  document.body.style.cursor = 'crosshair';

  const move = (e) => {
    const el = e.target.closest('div, p');
    if (el && el !== last) {
      if (last) last.style.outline = '';
      el.style.outline = '2px dashed red';
      last = el;
    }
  };

  const click = (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (last) last.style.outline = '';
    document.body.style.cursor = '';

    const el = e.target.closest('div, p');
    if (el && el.innerText.trim()) {
      startInlineTyping(el);
    }

    document.removeEventListener('mousemove', move, true);
    document.removeEventListener('click', click, true);
  };

  document.addEventListener('mousemove', move, true);
  document.addEventListener('click', click, true);

  function startInlineTyping(el) {
    const originalHTML = el.innerHTML;
    const text = el.innerText.trim();
    el.innerHTML = '';

    const container = document.createElement('span');
    container.className = 'tp-container';

    [...text].forEach((char) => {
      const span = document.createElement('span');
      span.textContent = char;
      span.className = 'tp-char faint';
      container.appendChild(span);
    });

    const caret = document.createElement('span');
    caret.className = 'tp-caret';
    container.insertBefore(caret, container.firstChild);

    el.appendChild(container);

    const stats = document.createElement('div');
    stats.id = 'tp-stats';
    stats.textContent = 'WPM: 0 | Accuracy: 100% | Mistakes: 0';
    document.body.appendChild(stats);

    const ctrl = document.createElement('div');
    ctrl.id = 'tp-controls';
    ctrl.innerHTML = `<button id="tp-stop">Stop</button> <button id="tp-restore">Restore</button>`;
    document.body.appendChild(ctrl);

    let pos = 0;
    let mistakes = 0;
    let start = null;

    document.addEventListener('keydown', handleKey, true);

    function handleKey(e) {
      e.preventDefault();
      e.stopPropagation();

      if (!start) start = Date.now();

      const spans = container.querySelectorAll('.tp-char');

      if (e.key === 'Escape') {
        cleanup();
        return;
      }

      let typedChar = e.key;

      if (typedChar === 'Dead') {
        if (e.code === 'Quote') typedChar = "'";
        else if (e.code === 'Backquote') typedChar = '`';
      }

      if (typedChar === "'" && e.shiftKey && e.code === 'Quote') {
        typedChar = '"';
      }

      if (pos < spans.length && e.key === 'Backspace') {
        if (pos > 0) {
          pos--;
          spans[pos].classList.add('faint');
          spans[pos].classList.remove('solid');
        }
      } else if (pos < spans.length && typedChar.length === 1) {
        let targetChar = spans[pos].textContent;

        if (targetChar === '—' && typedChar === '-') {
          typedChar = '—';
        }

        if (typedChar === targetChar) {
          spans[pos].classList.remove('faint');
          spans[pos].classList.add('solid');
          pos++;
        } else {
          mistakes++;
        }
      }

      updateCaret();
      updateStats();
    }

    function updateCaret() {
      const spans = container.querySelectorAll('.tp-char');
      caret.remove();
      if (pos < spans.length) {
        spans[pos].before(caret);
      } else {
        spans[spans.length - 1].after(caret);
      }
    }

    function updateStats() {
      const mins = (Date.now() - start) / 60000;
      const wpm = Math.round((pos / 5) / mins) || 0;
      const acc = Math.max(0, Math.round((pos / (pos + mistakes)) * 100)) || 100;

      stats.textContent = `WPM: ${wpm} | Accuracy: ${acc}% | Mistakes: ${mistakes}`;

      chrome.storage?.local?.set({
        wpm: wpm,
        acc: acc,
        mistakes: mistakes,
        time: Math.round((Date.now() - start) / 1000) + 's'
      });
    }

    function cleanup() {
      stats.remove();
      ctrl.remove();
      caret.remove();
      document.removeEventListener('keydown', handleKey, true);
      el.innerHTML = originalHTML;
      window.__inlineTypingRunning = false;
    }

    document.getElementById('tp-stop').onclick = () => cleanup();
    document.getElementById('tp-restore').onclick = () => cleanup();

    updateCaret();
  }
}
