const toggle = document.getElementById("toggle");
const effect = document.getElementById("effect");

chrome.storage.sync.get(["enabled", "effect"], (data) => {
  toggle.checked = data.enabled ?? true;
  effect.value = data.effect ?? "confetti";
});

toggle.addEventListener("change", () => {
  chrome.storage.sync.set({ enabled: toggle.checked });
});

effect.addEventListener("change", () => {
  chrome.storage.sync.set({ effect: effect.value });
});
