document.addEventListener('DOMContentLoaded', () => {
    // --- 1. ELEMENT SELECTORS ---
    const articlesList = document.getElementById('articles-list');
    const articleView = document.getElementById('article-view');
    const articleTitleView = document.getElementById('article-title-view');
    const articleContentView = document.getElementById('article-content-view');
    const backBtn = document.getElementById('back-btn');
    const clearAllBtn = document.getElementById('clear-all-btn');

    let savedArticles = {};

    // --- 2. DISPLAY LOGIC ---

    function displayArticlesList() {
        articlesList.innerHTML = ''; // Clear current list
        articleView.style.display = 'none';
        articlesList.style.display = 'block';

        if (Object.keys(savedArticles).length === 0) {
            articlesList.innerHTML = '<li><p>Your reading list is empty. Go save some articles!</p></li>';
            clearAllBtn.style.display = 'none';
            return;
        }

        clearAllBtn.style.display = 'block';

        const sortedArticles = Object.values(savedArticles).sort((a, b) => new Date(b.date) - new Date(a.date));

        sortedArticles.forEach(article => {
            const li = document.createElement('li');
            li.className = 'article-item';
            li.dataset.url = article.url;

            // Wrapper for the clickable content
            const contentWrapper = document.createElement('div');
            contentWrapper.className = 'article-content-wrapper';
            contentWrapper.innerHTML = `
                <div class="article-title">${article.title}</div>
                <div class="article-meta">From: ${new URL(article.url).hostname}</div>
            `;
            contentWrapper.addEventListener('click', () => showArticleContent(article.url));

            // Delete button
            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'delete-btn';
            deleteBtn.innerHTML = '&times;'; // A nice 'X' icon
            deleteBtn.title = 'Delete article';
            deleteBtn.addEventListener('click', () => handleDeleteClick(deleteBtn, li, article.url));

            li.appendChild(contentWrapper);
            li.appendChild(deleteBtn);
            articlesList.appendChild(li);
        });
    }

    function showArticleContent(url) {
        const article = savedArticles[url];
        if (article) {
            articlesList.style.display = 'none';
            articleView.style.display = 'block';
            articleTitleView.textContent = article.title;
            articleContentView.innerHTML = article.content; // The clean, styled HTML
            window.scrollTo(0, 0); // Scroll to top
        }
    }

    // --- 3. DATA & ACTION LOGIC ---

    function handleDeleteClick(button, listItem, url) {
        // Confirmation step to prevent accidental deletion
        if (!button.classList.contains('confirm-delete')) {
            button.classList.add('confirm-delete');
            button.textContent = '?';
            // Reset after a few seconds if not clicked again
            setTimeout(() => {
                if(button.classList.contains('confirm-delete')) {
                    button.classList.remove('confirm-delete');
                    button.innerHTML = '&times;';
                }
            }, 3000);
        } else {
            // If already in confirm state, proceed with deletion
            deleteArticle(listItem, url);
        }
    }

    function deleteArticle(listItem, url) {
        // 1. Add class for smooth animation
        listItem.classList.add('deleting');

        // 2. Wait for animation to finish before removing from DOM and storage
        setTimeout(() => {
            // 3. Remove from our local 'savedArticles' object
            delete savedArticles[url];

            // 4. Update storage
            chrome.storage.local.set({ savedArticles: savedArticles }, () => {
                console.log(`Article ${url} deleted.`);
                // 5. Re-render the list to reflect the change
                displayArticlesList();
            });
        }, 500); // This duration should match the CSS transition duration
    }

    function clearAllArticles() {
        if(confirm('Are you sure you want to delete ALL saved articles? This cannot be undone.')) {
            savedArticles = {};
            chrome.storage.local.set({ savedArticles: savedArticles }, () => {
                console.log('All articles cleared.');
                // Add a smooth fade-out for all items
                Array.from(articlesList.children).forEach(child => child.classList.add('deleting'));
                setTimeout(displayArticlesList, 500);
            });
        }
    }


    // --- 4. EVENT LISTENERS & INITIALIZATION ---

    backBtn.addEventListener('click', displayArticlesList);
    clearAllBtn.addEventListener('click', clearAllArticles);

    // Initial load of articles from storage
    chrome.storage.local.get(['savedArticles'], (result) => {
        savedArticles = result.savedArticles || {};
        displayArticlesList();
    });

    // Listen for storage changes from other parts of the extension
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes.savedArticles) {
            savedArticles = changes.savedArticles.newValue || {};
            displayArticlesList();
        }
    });
});