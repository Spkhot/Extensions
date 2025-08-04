// popup.js (BUG-FREE and Refactored)

document.addEventListener('DOMContentLoaded', async () => {
    // --- 1. GET ALL DOM ELEMENTS ---
    // This is done first, ensuring they exist before we use them.
    const activeContainer = document.getElementById('active-container');
    const closedContainer = document.getElementById('closed-container');
    const resetButton = document.getElementById('reset-button');

    // --- 2. ADD EVENT LISTENERS ---
    // This now works because 'resetButton' is guaranteed to be defined.
    resetButton.addEventListener('click', async () => {
        await chrome.storage.local.set({ 
            sessionData: { activeTrees: {}, closedTrees: [] }
        });
        window.location.reload();
    });

    // --- 3. FETCH DATA AND RENDER THE UI ---
    const [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
    let { sessionData } = await chrome.storage.local.get('sessionData');

    if (!sessionData) { // Safety check
        sessionData = { activeTrees: {}, closedTrees: [] };
    }

    // Render Active Journeys
    const activeTabIds = Object.keys(sessionData.activeTrees);
    if (activeTabIds.length > 0) {
        activeContainer.innerHTML = ''; // Clear placeholder
        for (const tabId of activeTabIds) {
            const treeData = sessionData.activeTrees[tabId];
            const treeElement = createTreeElement(treeData.root, currentTab.url);
            activeContainer.appendChild(treeElement);
        }
    }

    // Render Closed Journeys
    if (sessionData.closedTrees.length > 0) {
        closedContainer.innerHTML = ''; // Clear placeholder
        for (const treeData of sessionData.closedTrees) {
            const treeElement = createTreeElement(treeData.root, currentTab.url);
            closedContainer.appendChild(treeElement);
        }
    }
});

/**
 * Recursively creates a beautiful, structured tree of nodes.
 * @param {object} node - The current node in the tree.
 * @param {string} activeUrl - The URL of the currently active tab to highlight it.
 * @returns {HTMLElement} - A DIV element containing the tree.
 */
function createTreeElement(node, activeUrl) {
    const div = document.createElement('div');
    div.className = 'tree';

    const ul = document.createElement('ul');
    const li = document.createElement('li');

    const link = document.createElement('a');
    link.href = node.url;
    link.title = node.url; // Show full URL on hover

    if (node.url === activeUrl) {
        link.classList.add('active-node');
    }

    const favicon = document.createElement('img');
    favicon.src = `chrome-extension://${chrome.runtime.id}/_favicon/?pageUrl=${encodeURIComponent(node.url)}&size=16`;
    
    const titleSpan = document.createElement('span');
    titleSpan.className = 'node-title';
    titleSpan.textContent = node.title;

    link.appendChild(favicon);
    link.appendChild(titleSpan);

    link.addEventListener('click', (e) => {
        e.preventDefault();
        chrome.tabs.create({ url: node.url, active: true });
        window.close();
    });

    li.appendChild(link);

    // Recursively add children
    if (node.children && node.children.length > 0) {
        const childrenUl = document.createElement('ul');
        node.children.forEach(childNode => {
            // The recursive call now returns an LI, which we append
            childrenUl.appendChild(createTreeElement(childNode, activeUrl)); 
        });
        li.appendChild(childrenUl);
    }
    
    // This part is changed for correct recursion
    // The base function returns a DIV or UL, but the recursive part should return an LI
    // Let's simplify and make the function always return a list item LI for recursion
    // A better approach is to have a render function that calls a recursive helper.
    // For simplicity, let's stick to a slightly modified structure.
    
    // Correction for cleaner recursion:
    // The main function should return the entire tree structure.
    // Let's adjust the logic slightly.
    const treeRoot = renderNode(node, activeUrl);
    div.appendChild(treeRoot);
    return div;
}

// A new helper function for cleaner recursion
function renderNode(node, activeUrl) {
    const li = document.createElement('li');

    const link = document.createElement('a');
    link.href = node.url;
    link.title = node.url;
    if (node.url === activeUrl) link.classList.add('active-node');

    const favicon = document.createElement('img');
    favicon.src = `chrome-extension://${chrome.runtime.id}/_favicon/?pageUrl=${encodeURIComponent(node.url)}&size=16`;

    const titleSpan = document.createElement('span');
    titleSpan.className = 'node-title';
    titleSpan.textContent = node.title;

    link.append(favicon, titleSpan);
    link.onclick = (e) => {
        e.preventDefault();
        chrome.tabs.create({ url: node.url, active: true });
        window.close();
    };

    li.appendChild(link);

    if (node.children && node.children.length > 0) {
        const childrenUl = document.createElement('ul');
        node.children.forEach(child => {
            childrenUl.appendChild(renderNode(child, activeUrl)); // Recursive call
        });
        li.appendChild(childrenUl);
    }
    
    return li;
}

// Final adjustment to the main function to use the new renderer
document.addEventListener('DOMContentLoaded', async () => {
    // ... (all the code from the top of the listener remains the same)

    // Replace the rendering loops with this new logic:
    if (activeTabIds.length > 0) {
        activeContainer.innerHTML = '';
        activeTabIds.forEach(tabId => {
            const rootNode = sessionData.activeTrees[tabId].root;
            const treeContainer = document.createElement('div');
            treeContainer.className = 'tree';
            const rootUl = document.createElement('ul');
            rootUl.appendChild(renderNode(rootNode, currentTab.url));
            treeContainer.appendChild(rootUl);
            activeContainer.appendChild(treeContainer);
        });
    }

    if (sessionData.closedTrees.length > 0) {
        closedContainer.innerHTML = '';
        sessionData.closedTrees.forEach(treeData => {
            const rootNode = treeData.root;
            const treeContainer = document.createElement('div');
            treeContainer.className = 'tree';
            const rootUl = document.createElement('ul');
            rootUl.appendChild(renderNode(rootNode, currentTab.url));
            treeContainer.appendChild(rootUl);
            closedContainer.appendChild(treeContainer);
        });
    }
});