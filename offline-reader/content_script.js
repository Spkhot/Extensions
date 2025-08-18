// content_script.js (Version 2.0 with Image Support)

/**
 * Fetches an image from a URL and converts it to a Base64 Data URL.
 * @param {string} url The URL of the image to fetch.
 * @returns {Promise<string>} A promise that resolves with the Data URL.
 */
function imageToDataUrl(url) {
    return new Promise((resolve, reject) => {
        try {
            // 1. Fetch the image
            fetch(url)
                .then(response => {
                    if (!response.ok) {
                        throw new Error(`HTTP error! status: ${response.status}`);
                    }
                    return response.blob(); // Get the image data as a Blob
                })
                .then(blob => {
                    // 2. Use FileReader to convert the Blob to Base64
                    const reader = new FileReader();
                    reader.onloadend = () => {
                        resolve(reader.result); // The result is the Data URL
                    };
                    reader.onerror = reject;
                    reader.readAsDataURL(blob);
                })
                .catch(error => {
                    console.error(`Could not fetch image for Data URL conversion: ${url}`, error);
                    resolve(''); // Resolve with an empty string on failure to not break the process
                });
        } catch (error) {
            console.error(`Invalid URL for image fetch: ${url}`, error);
            resolve('');
        }
    });
}


/**
 * Main function to parse, process, and save the article.
 */
async function parseAndSaveArticle() {
    try {
        // We clone the document because Readability will modify it
        const documentClone = document.cloneNode(true);
        const reader = new Readability(documentClone);
        const article = reader.parse();

        if (!article || !article.content) {
            chrome.runtime.sendMessage({ status: 'failure' });
            return;
        }

        // --- IMAGE PROCESSING STARTS HERE ---

        // 1. Create a temporary DOM element to hold the article content
        const contentDiv = document.createElement('div');
        contentDiv.innerHTML = article.content;

        // 2. Find all images within the content
        const images = contentDiv.querySelectorAll('img');
        const imagePromises = [];

        images.forEach(img => {
            // Ensure the src is an absolute URL
            const absoluteSrc = new URL(img.src, window.location.href).href;
            
            // 3. Create a promise for each image to be converted
            const promise = imageToDataUrl(absoluteSrc).then(dataUrl => {
                if (dataUrl) {
                    img.src = dataUrl; // Replace original src with the Data URL
                } else {
                    // Optional: remove the image if it fails to load
                    img.remove(); 
                }
            });
            imagePromises.push(promise);
        });

        // 4. Wait for all images to be processed in parallel
        await Promise.all(imagePromises);

        // --- IMAGE PROCESSING ENDS HERE ---

        // 5. Prepare the final article data with the MODIFIED HTML
        const articleData = {
            url: window.location.href,
            title: article.title,
            content: contentDiv.innerHTML, // Use the HTML from our processed div
            author: article.byline,
            date: new Date().toISOString()
        };

        // Get existing articles from storage, add the new one, and save back
        chrome.storage.local.get(['savedArticles'], (result) => {
            const articles = result.savedArticles || {};
            articles[articleData.url] = articleData;
            chrome.storage.local.set({ savedArticles: articles }, () => {
                // Send a success message back to the popup
                chrome.runtime.sendMessage({ status: 'success', title: article.title });
            });
        });

    } catch (error) {
        console.error("Offline Reader Error:", error);
        chrome.runtime.sendMessage({ status: 'failure' });
    }
}

// Start the process
parseAndSaveArticle();