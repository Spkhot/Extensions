let enabled = true;
let currentEffect = "confetti";

// Get initial settings
chrome.storage.sync.get(["enabled", "effect"], (data) => {
  enabled = data.enabled ?? true;
  currentEffect = data.effect ?? "confetti";
});

// Listen for changes from popup
chrome.storage.onChanged.addListener((changes) => {
  if (changes.enabled) enabled = changes.enabled.newValue;
  if (changes.effect) currentEffect = changes.effect.newValue;
});

// Attach global click listener with capture to catch ALL clicks
document.addEventListener(
  "click",
  (e) => {
    if (!enabled) return;

    const x = e.clientX;
    const y = e.clientY;

    triggerEffect(x, y);
  },
  true // useCapture: true
);

function triggerEffect(x, y) {
  const el = document.createElement("div");
  el.className = `click-effect ${currentEffect}`;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  document.body.appendChild(el);

  setTimeout(() => {
    el.remove();
  }, 1000);
}
