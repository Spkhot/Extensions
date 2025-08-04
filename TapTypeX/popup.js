const stateSpan = document.getElementById('state');
const toggleBtn = document.getElementById('toggle');

function updateUI(enabled) {
  stateSpan.textContent = enabled ? "ON" : "OFF";
  toggleBtn.textContent = enabled ? "Turn OFF" : "Turn ON";
}

chrome.storage.sync.get(['enabled'], ({ enabled }) => {
  updateUI(enabled);
});

toggleBtn.addEventListener('click', () => {
  chrome.storage.sync.get(['enabled'], ({ enabled }) => {
    const newState = !enabled;
    chrome.storage.sync.set({ enabled: newState }, () => {
      updateUI(newState);
    });
  });
});
