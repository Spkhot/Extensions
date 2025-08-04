// This runs on every YouTube page
console.log("✅ YouTube Auto Skip Ad extension loaded.");

const trySkipAd = () => {
  // The skip ad button usually has this class
  const skipBtn = document.querySelector('.ytp-ad-skip-button');

  if (skipBtn) {
    console.log("⏭️ Skip Ad button found. Clicking it!");
    skipBtn.click();
  }
};

// Keep checking every 500 milliseconds
setInterval(trySkipAd, 500);
