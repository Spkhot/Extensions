document.addEventListener('DOMContentLoaded', () => {
  const startBtn = document.getElementById('start-btn');
  const statsDiv = document.getElementById('live-stats');

  startBtn.addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js']
    });

    startBtn.classList.add('hidden');
    statsDiv.classList.remove('hidden');

    setInterval(() => {
      chrome.storage.local.get(['wpm', 'acc', 'mistakes', 'time'], (data) => {
        document.getElementById('popup-wpm').innerText = data.wpm ?? 0;
        document.getElementById('popup-acc').innerText = data.acc ?? '100%';
        document.getElementById('popup-mistakes').innerText = data.mistakes ?? 0;
        document.getElementById('popup-time').innerText = data.time ?? '0s';
      });
    }, 1000);
  });
});
