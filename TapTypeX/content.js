let keyPressTime = {};
const HOLD_DURATION = 300;
const activeKeys = new Set();

const shiftedMap = {
  '1': '!', '2': '@', '3': '#', '4': '$', '5': '%',
  '6': '^', '7': '&', '8': '*', '9': '(', '0': ')',
  '-': '_', '=': '+', '[': '{', ']': '}',
  '\\': '|', ';': ':', "'": '"', ',': '<',
  '.': '>', '/': '?', '`': '~'
};

// Checks if key should be handled by extension
function isPrintableKey(e) {
  const key = e.key;

  // Only handle single characters, no modifiers
  if (key.length !== 1) return false;

  // If any modifier key is pressed, skip
  if (e.ctrlKey || e.metaKey || e.altKey) return false;

  return true;
}

// Insert char at cursor for input/textarea/contenteditable
function insertAtCursor(char) {
  const active = document.activeElement;
  if (!active) return;

  if (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') {
    const start = active.selectionStart;
    const end = active.selectionEnd;
    const value = active.value;

    active.value = value.slice(0, start) + char + value.slice(end);
    active.selectionStart = active.selectionEnd = start + 1;
  } else if (active.isContentEditable) {
    const sel = window.getSelection();
    if (!sel.rangeCount) return;

    const range = sel.getRangeAt(0);
    range.deleteContents();
    range.insertNode(document.createTextNode(char));
    range.collapse(false);

    sel.removeAllRanges();
    sel.addRange(range);
  }
}

// Main listener
chrome.storage.sync.get(['enabled'], ({ enabled }) => {
  if (!enabled) return;

  document.addEventListener('keydown', (e) => {
    if (!isPrintableKey(e)) return; // Let special keys through

    if (activeKeys.has(e.key)) {
      e.preventDefault();
      return;
    }

    activeKeys.add(e.key);
    keyPressTime[e.key] = Date.now();

    // Always block normal printable key — we handle insert manually
    e.preventDefault();
  });

  document.addEventListener('keyup', (e) => {
    if (!isPrintableKey(e)) return; // Let special keys through

    const heldTime = Date.now() - (keyPressTime[e.key] || 0);
    delete keyPressTime[e.key];
    activeKeys.delete(e.key);

    e.preventDefault();

    let output = '';
    if (heldTime < HOLD_DURATION) {
      output = e.key;
    } else {
      if (e.key >= 'a' && e.key <= 'z') {
        output = e.key.toUpperCase();
      } else if (shiftedMap[e.key]) {
        output = shiftedMap[e.key];
      } else {
        output = e.key;
      }
    }

    insertAtCursor(output);
  });
});
