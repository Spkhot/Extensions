/**
 * QuickFill Background Service Worker
 * Listens for global commands (e.g., Alt + S) and toolbar action clicks,
 * then forwards the event to the active tab's content script to toggle the popup.
 */

// Listen for global command shortcuts defined in manifest.json
chrome.commands.onCommand.addListener((command) => {
  if (command === "toggle-quickfill") {
    sendToggleMessageToActiveTab();
  }
});

// Listen for toolbar extension icon clicks to toggle the popup
if (typeof chrome !== "undefined" && chrome.action) {
  chrome.action.onClicked.addListener(() => {
    sendToggleMessageToActiveTab();
  });
}

/**
 * Sends a message to the active tab's content script to toggle the QuickFill panel.
 */
function sendToggleMessageToActiveTab() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const activeTab = tabs[0];
    if (!activeTab || !activeTab.id) {
      return;
    }

    // Only attempt injection on http/https/file schemes (skip chrome://, about://, etc.)
    if (activeTab.url && (activeTab.url.startsWith("chrome://") || activeTab.url.startsWith("edge://") || activeTab.url.startsWith("about:"))) {
      console.warn("QuickFill: Cannot inject on system pages:", activeTab.url);
      return;
    }

    chrome.tabs.sendMessage(activeTab.id, { action: "toggle-quickfill" }, (response) => {
      // Catch error if content script hasn't loaded yet on the page
      if (chrome.runtime.lastError) {
        console.log(
          "QuickFill: Active tab content script not ready. Attempting to inject or wake up.",
          chrome.runtime.lastError.message
        );
      }
    });
  });
}
