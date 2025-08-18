const saveBtn = document.getElementById('save-btn');
const statusDiv = document.getElementById('status');

saveBtn.addEventListener('click', () => {
    statusDiv.textContent = 'Saving...';
    saveBtn.disabled = true;

    // Get the current active tab to inject the script
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs[0];
        
        // Check if the page is a real webpage and not a chrome:// or about:blank page
        if (tab.url.startsWith('http')) {
            // Execute the script on the page
            chrome.scripting.executeScript({
                target: { tabId: tab.id },
                files: ['Readability.js', 'content_script.js']
            });
        } else {
            statusDiv.textContent = 'Cannot save this page.';
            saveBtn.disabled = false;
        }
    });
});

// Listen for a message from the content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.status === 'success') {
        statusDiv.textContent = `✅ Saved: "${request.title}"`;
    } else {
        statusDiv.textContent = '❌ Failed to save article.';
    }
    saveBtn.disabled = false;
});