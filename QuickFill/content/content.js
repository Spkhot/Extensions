/**
 * QuickFill Content Script
 * Injects a modern floating panel inside a Shadow DOM, manages data persistence,
 * handles autofill trigger events, searches, drag interactions, and toast alerts.
 */

(function () {
  // Prevent double injection
  if (window.quickfillLoaded) {
    return;
  }
  window.quickfillLoaded = true;

  // Global references
  let lastFocusedElement = null;
  let cachedRecords = [];
  let currentCategory = "All";
  let searchQuery = "";
  let selectedCardIndex = -1;
  const unmaskedStates = {}; // tracks { recordId: boolean }

  const categories = ["All", "Personal", "Education", "Work", "Banking", "Documents", "Other"];

  // Default seed data matching prompt requirements
  const defaultRecords = [
    {
      id: 1,
      title: "College Name",
      value: "QSpiders Pune",
      category: "Education",
      isSensitive: false,
      createdAt: 1710000000
    },
    {
      id: 2,
      title: "Personal Email",
      value: "john.doe@example.com",
      category: "Personal",
      isSensitive: false,
      createdAt: 1710000001
    },
    {
      id: 3,
      title: "Aadhaar Number",
      value: "542389129012",
      category: "Documents",
      isSensitive: true,
      createdAt: 1710000002
    },
    {
      id: 4,
      title: "Salary Account PIN",
      value: "9045",
      category: "Banking",
      isSensitive: true,
      createdAt: 1710000003
    }
  ];

  // 1. Page-Level Focus Tracking
  document.addEventListener("focusin", (e) => {
    // Determine if focus shifted inside our Shadow DOM
    const path = e.composedPath();
    const isInsideExtension = path.some(el => el.id === "quickfill-extension-root");
    
    if (!isInsideExtension) {
      const activeEl = e.target;
      if (
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          activeEl.isContentEditable ||
          activeEl.getAttribute("contenteditable") === "true")
      ) {
        lastFocusedElement = activeEl;
      }
    }
  });

  // Fallback focus check when user clicks elements
  document.addEventListener("mousedown", (e) => {
    const path = e.composedPath();
    const isInsideExtension = path.some(el => el.id === "quickfill-extension-root");
    
    if (!isInsideExtension) {
      const clickedEl = e.target;
      if (
        clickedEl &&
        (clickedEl.tagName === "INPUT" ||
          clickedEl.tagName === "TEXTAREA" ||
          clickedEl.isContentEditable ||
          clickedEl.getAttribute("contenteditable") === "true")
      ) {
        lastFocusedElement = clickedEl;
      }
    }
  });

  // 2. Setup the Shadow DOM elements
  const shadowHost = document.createElement("div");
  shadowHost.id = "quickfill-extension-root";
  shadowHost.style.position = "fixed";
  shadowHost.style.top = "0";
  shadowHost.style.left = "0";
  shadowHost.style.width = "0";
  shadowHost.style.height = "0";
  shadowHost.style.zIndex = "2147483647"; // Ensure overlay sits on top of all websites
  document.body.appendChild(shadowHost);

  const shadowRoot = shadowHost.attachShadow({ mode: "open" });

  // Add the CSS link to Shadow DOM
  const cssLink = document.createElement("link");
  cssLink.rel = "stylesheet";
  cssLink.href = chrome.runtime.getURL("content/content.css");
  shadowRoot.appendChild(cssLink);

  // Floating markup
  const panel = document.createElement("div");
  panel.className = "quickfill-container";
  panel.innerHTML = `
    <div class="quickfill-header" id="header">
      <div class="quickfill-header-title">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
        </svg>
        QuickFill
      </div>
      <div class="quickfill-header-actions">
        <button id="add-btn" class="quickfill-header-btn" title="Add New Record (N)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="12" y1="5" x2="12" y2="19"></line>
            <line x1="5" y1="12" x2="19" y2="12"></line>
          </svg>
        </button>
        <button id="close-btn" class="quickfill-header-btn" title="Close Panel (ESC)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </div>
    </div>
    
    <div class="quickfill-search-wrapper">
      <span class="quickfill-search-icon">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="11" cy="11" r="8"></circle>
          <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
        </svg>
      </span>
      <input type="text" id="search-input" class="quickfill-search-input" placeholder="Search... (Alt+S)" autocomplete="off">
    </div>
    
    <div class="quickfill-categories" id="categories-bar"></div>
    
    <div class="quickfill-records-list" id="records-list"></div>

    <!-- Add/Edit Modal -->
    <div class="quickfill-overlay" id="form-overlay">
      <div class="quickfill-modal">
        <div class="quickfill-modal-title" id="modal-title">Add New Record</div>
        <input type="hidden" id="form-id">
        <div class="quickfill-form-group">
          <label class="quickfill-form-label" for="form-title">Title</label>
          <input type="text" id="form-title" class="quickfill-form-input" placeholder="e.g. College Name" required>
        </div>
        <div class="quickfill-form-group">
          <label class="quickfill-form-label" for="form-value">Value</label>
          <input type="text" id="form-value" class="quickfill-form-input" placeholder="e.g. QSpiders Pune" required>
        </div>
        <div class="quickfill-form-group">
          <label class="quickfill-form-label" for="form-category">Category</label>
          <select id="form-category" class="quickfill-form-input">
            <option value="Personal">Personal</option>
            <option value="Education">Education</option>
            <option value="Work">Work</option>
            <option value="Banking">Banking</option>
            <option value="Documents">Documents</option>
            <option value="Other">Other</option>
          </select>
        </div>
        <div class="quickfill-checkbox-group" id="checkbox-wrapper">
          <input type="checkbox" id="form-sensitive" class="quickfill-checkbox">
          <label class="quickfill-checkbox-label" for="form-sensitive">Sensitive Data (Hide by default)</label>
        </div>
        <div class="quickfill-modal-buttons">
          <button type="button" class="quickfill-modal-btn secondary" id="form-cancel">Cancel</button>
          <button type="button" class="quickfill-modal-btn primary" id="form-save">Save Record</button>
        </div>
      </div>
    </div>

    <!-- Confirm Delete Modal -->
    <div class="quickfill-overlay" id="delete-overlay">
      <div class="quickfill-modal" style="max-width: 320px;">
        <div class="quickfill-modal-title" style="margin-bottom: 8px; color: #dc2626;">Delete Record?</div>
        <p style="font-size: 13px; color: var(--text-muted); margin-bottom: 20px; line-height: 1.5; font-family: var(--font-family);">
          Are you sure you want to permanently delete this record? This action cannot be undone.
        </p>
        <input type="hidden" id="delete-id">
        <div class="quickfill-modal-buttons">
          <button type="button" class="quickfill-modal-btn secondary" id="delete-cancel">Cancel</button>
          <button type="button" class="quickfill-modal-btn danger" id="delete-confirm">Delete</button>
        </div>
      </div>
    </div>

    <!-- Toast Banner -->
    <div class="quickfill-toast-container" id="toast-container">
      <div class="quickfill-toast" id="toast">
        <span class="quickfill-toast-icon" id="toast-icon">✓</span>
        <span id="toast-msg">Success!</span>
      </div>
    </div>
  `;
  shadowRoot.appendChild(panel);

  // Cached selectors inside Shadow DOM
  const searchInput = shadowRoot.getElementById("search-input");
  const categoriesBar = shadowRoot.getElementById("categories-bar");
  const recordsList = shadowRoot.getElementById("records-list");
  const formOverlay = shadowRoot.getElementById("form-overlay");
  const modalTitle = shadowRoot.getElementById("modal-title");
  const formId = shadowRoot.getElementById("form-id");
  const formTitle = shadowRoot.getElementById("form-title");
  const formValue = shadowRoot.getElementById("form-value");
  const formCategory = shadowRoot.getElementById("form-category");
  const formSensitive = shadowRoot.getElementById("form-sensitive");
  const formCancel = shadowRoot.getElementById("form-cancel");
  const formSave = shadowRoot.getElementById("form-save");
  const deleteOverlay = shadowRoot.getElementById("delete-overlay");
  const deleteId = shadowRoot.getElementById("delete-id");
  const deleteCancel = shadowRoot.getElementById("delete-cancel");
  const deleteConfirm = shadowRoot.getElementById("delete-confirm");
  const addBtn = shadowRoot.getElementById("add-btn");
  const closeBtn = shadowRoot.getElementById("close-btn");
  const toastContainer = shadowRoot.getElementById("toast-container");
  const toast = shadowRoot.getElementById("toast");
  const toastIcon = shadowRoot.getElementById("toast-icon");
  const toastMsg = shadowRoot.getElementById("toast-msg");
  const header = shadowRoot.getElementById("header");

  // Initialize storage setup
  chrome.storage.local.get("quickfill_records", (res) => {
    if (!res.quickfill_records) {
      chrome.storage.local.set({ quickfill_records: defaultRecords }, () => {
        cachedRecords = [...defaultRecords];
        renderCategories();
        renderRecords();
      });
    } else {
      cachedRecords = res.quickfill_records;
      renderCategories();
      renderRecords();
    }
  });

  // 3. Draggable Support
  let isDragging = false;
  let startX = 0, startY = 0;
  let initialLeft = 0, initialTop = 0;

  header.addEventListener("mousedown", (e) => {
    if (e.target.closest(".quickfill-header-btn")) {
      return;
    }
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;

    const rect = panel.getBoundingClientRect();
    initialLeft = rect.left;
    initialTop = rect.top;

    header.style.cursor = "grabbing";
    e.preventDefault();
  });

  document.addEventListener("mousemove", (e) => {
    if (!isDragging) return;

    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    let targetLeft = initialLeft + dx;
    let targetTop = initialTop + dy;

    // Viewport bound enforcement
    const rect = panel.getBoundingClientRect();
    const wWidth = window.innerWidth;
    const wHeight = window.innerHeight;

    if (targetLeft < 0) targetLeft = 0;
    if (targetLeft + rect.width > wWidth) targetLeft = wWidth - rect.width;
    if (targetTop < 0) targetTop = 0;
    if (targetTop + rect.height > wHeight) targetTop = wHeight - rect.height;

    panel.style.left = `${targetLeft}px`;
    panel.style.top = `${targetTop}px`;
    panel.style.right = "auto";
  });

  document.addEventListener("mouseup", () => {
    if (isDragging) {
      isDragging = false;
      header.style.cursor = "grab";
    }
  });

  // 4. Keyboard Navigation Controls
  document.addEventListener("keydown", (e) => {
    // Global toggle hotkey Alt + S fallback handler
    if (e.altKey && (e.key === "s" || e.key === "S")) {
      e.preventDefault();
      togglePopup();
      return;
    }

    if (!panel.classList.contains("visible")) {
      return;
    }

    // ESC closes active view layers
    if (e.key === "Escape") {
      e.preventDefault();
      if (formOverlay.classList.contains("visible")) {
        closeFormModal();
      } else if (deleteOverlay.classList.contains("visible")) {
        closeDeleteModal();
      } else {
        closePopup();
      }
      return;
    }

    // Capture standard enter clicks on form elements
    const activeEl = shadowRoot.activeElement;
    if (activeEl && activeEl.classList.contains("quickfill-form-input")) {
      if (e.key === "Enter" && activeEl.tagName !== "TEXTAREA") {
        e.preventDefault();
        saveRecord();
      }
      return;
    }

    // Record list keyboard navigation (ArrowUp, ArrowDown, Enter)
    const cards = recordsList.querySelectorAll(".quickfill-card");
    if (cards.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      selectedCardIndex = (selectedCardIndex + 1) % cards.length;
      updateSelectedCard(cards);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      selectedCardIndex = (selectedCardIndex - 1 + cards.length) % cards.length;
      updateSelectedCard(cards);
    } else if (e.key === "Enter") {
      e.preventDefault();
      // Select first if no card highlighted
      const idx = selectedCardIndex >= 0 ? selectedCardIndex : 0;
      const targetCard = cards[idx];
      if (targetCard) {
        const id = parseInt(targetCard.dataset.id, 10);
        const record = cachedRecords.find((r) => r.id === id);
        if (record) {
          if (lastFocusedElement) {
            autofillValue(record.value);
          } else {
            copyValue(record.value);
          }
        }
      }
    }
  });

  function updateSelectedCard(cards) {
    cards.forEach((card, idx) => {
      if (idx === selectedCardIndex) {
        card.classList.add("selected");
        card.scrollIntoView({ block: "nearest", behavior: "smooth" });
      } else {
        card.classList.remove("selected");
      }
    });
  }

  // 5. Popup Toggle Control
  function togglePopup() {
    if (panel.classList.contains("visible")) {
      closePopup();
    } else {
      openPopup();
    }
  }

  function openPopup() {
    panel.classList.add("visible");
    
    // If we don't have a tracked input, see if page currently has one focused
    if (!lastFocusedElement) {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          activeEl.isContentEditable ||
          activeEl.getAttribute("contenteditable") === "true")
      ) {
        lastFocusedElement = activeEl;
      }
    }

    // Reset list state
    selectedCardIndex = -1;
    searchInput.value = "";
    searchQuery = "";
    currentCategory = "All";
    
    renderCategories();
    renderRecords();
    
    // Focus search input on open
    setTimeout(() => searchInput.focus(), 50);
  }

  function closePopup() {
    panel.classList.remove("visible");
    closeFormModal();
    closeDeleteModal();
  }

  // Bind direct toolbar listeners
  closeBtn.addEventListener("click", closePopup);
  addBtn.addEventListener("click", () => openFormModal());

  // Listen to background service worker messages
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "toggle-quickfill") {
      togglePopup();
      sendResponse({ success: true });
    }
  });

  // 6. Toast Notification Display helper
  function showToast(message, isError = false) {
    toastMsg.textContent = message;
    if (isError) {
      toast.classList.add("error");
      toastIcon.textContent = "✕";
    } else {
      toast.classList.remove("error");
      toastIcon.textContent = "✓";
    }
    toastContainer.classList.add("visible");

    // Hide after 3 seconds
    if (window.toastTimeout) {
      clearTimeout(window.toastTimeout);
    }
    window.toastTimeout = setTimeout(() => {
      toastContainer.classList.remove("visible");
    }, 3000);
  }

  // 7. Render Categories pills
  function renderCategories() {
    categoriesBar.innerHTML = "";
    categories.forEach((cat) => {
      const pill = document.createElement("div");
      pill.className = `quickfill-category-pill ${currentCategory === cat ? "active" : ""}`;
      pill.textContent = cat;
      pill.addEventListener("click", () => {
        currentCategory = cat;
        selectedCardIndex = -1;
        renderCategories();
        renderRecords();
      });
      categoriesBar.appendChild(pill);
    });
  }

  // 8. Masking helper
  function getMaskedValue(value) {
    if (!value) return "";
    if (value.length <= 4) {
      return "••••";
    }
    // Mask all but the last 4 characters matching Aadhaar visual example
    const lastFour = value.slice(-4);
    const maskLen = Math.min(value.length - 4, 8); // caps dot mask size
    return "•".repeat(maskLen) + lastFour;
  }

  // 9. Render Records cards list
  function renderRecords() {
    recordsList.innerHTML = "";

    // Search and category filtration
    const filtered = cachedRecords.filter((record) => {
      // Category filter match
      if (currentCategory !== "All" && record.category !== currentCategory) {
        return false;
      }

      // Search match query (title, value, category)
      if (searchQuery.trim()) {
        const queryTokens = searchQuery.toLowerCase().split(/\s+/).filter(t => t.length > 0);
        const title = (record.title || "").toLowerCase();
        const val = (record.value || "").toLowerCase();
        const cat = (record.category || "").toLowerCase();

        return queryTokens.every(
          (token) => title.includes(token) || val.includes(token) || cat.includes(token)
        );
      }

      return true;
    });

    if (filtered.length === 0) {
      // Empty State
      recordsList.innerHTML = `
        <div class="quickfill-empty-state">
          <div class="quickfill-empty-icon">📂</div>
          <div class="quickfill-empty-title">No records found</div>
          <div class="quickfill-empty-desc">
            ${searchQuery ? "Try refining your search terms." : "Click '+' in the header to add your first record."}
          </div>
        </div>
      `;
      return;
    }

    filtered.forEach((record, index) => {
      const card = document.createElement("div");
      card.className = `quickfill-card ${selectedCardIndex === index ? "selected" : ""}`;
      card.dataset.id = record.id;

      const isMasked = record.isSensitive && !unmaskedStates[record.id];
      const displayVal = isMasked ? getMaskedValue(record.value) : record.value;
      const revealLabel = isMasked ? "Show" : "Hide";

      card.innerHTML = `
        <div class="quickfill-card-header">
          <div class="quickfill-card-title" title="${escapeHtml(record.title)}">${escapeHtml(record.title)}</div>
          <div class="quickfill-card-badge">${escapeHtml(record.category || "Other")}</div>
        </div>
        <div class="quickfill-card-value-container">
          <div class="quickfill-card-value" title="${isMasked ? "Sensitive data hidden" : escapeHtml(record.value)}">
            ${escapeHtml(displayVal)}
          </div>
          ${
            record.isSensitive
              ? `<button class="quickfill-card-reveal-btn" id="reveal-${record.id}">${revealLabel}</button>`
              : ""
          }
        </div>
        <div class="quickfill-card-actions">
          <button class="quickfill-action-btn primary fill-btn">Autofill</button>
          <button class="quickfill-action-btn copy-btn">Copy</button>
          <button class="quickfill-action-btn edit-btn">Edit</button>
          <button class="quickfill-action-btn danger delete-btn">Delete</button>
        </div>
      `;

      // Event: Reveal Masking
      if (record.isSensitive) {
        card.querySelector(`#reveal-${record.id}`).addEventListener("click", (e) => {
          e.stopPropagation();
          unmaskedStates[record.id] = !unmaskedStates[record.id];
          renderRecords();
        });
      }

      // Event: Autofill click
      card.querySelector(".fill-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        autofillValue(record.value);
      });

      // Event: Copy click
      card.querySelector(".copy-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        copyValue(record.value);
      });

      // Event: Edit click
      card.querySelector(".edit-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        openFormModal(record);
      });

      // Event: Delete click
      card.querySelector(".delete-btn").addEventListener("click", (e) => {
        e.stopPropagation();
        openDeleteModal(record.id);
      });

      // Card-level click sets selection highlight & keyboard nav baseline
      card.addEventListener("click", () => {
        selectedCardIndex = index;
        updateSelectedCard(recordsList.querySelectorAll(".quickfill-card"));
      });

      recordsList.appendChild(card);
    });
  }

  // 10. Search Input handler
  searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    selectedCardIndex = -1;
    renderRecords();
  });

  // 11. Modal CRUD Handlers
  function openFormModal(record = null) {
    if (record) {
      modalTitle.textContent = "Edit Record";
      formId.value = record.id;
      formTitle.value = record.title;
      formValue.value = record.value;
      formCategory.value = record.category || "Other";
      formSensitive.checked = !!record.isSensitive;
    } else {
      modalTitle.textContent = "Add New Record";
      formId.value = "";
      formTitle.value = "";
      formValue.value = "";
      formCategory.value = "Personal";
      formSensitive.checked = false;
    }
    formOverlay.classList.add("visible");
    setTimeout(() => formTitle.focus(), 50);
  }

  function closeFormModal() {
    formOverlay.classList.remove("visible");
    searchInput.focus();
  }

  formCancel.addEventListener("click", closeFormModal);
  formSave.addEventListener("click", saveRecord);

  function saveRecord() {
    const title = formTitle.value.trim();
    const value = formValue.value.trim();
    const category = formCategory.value;
    const isSensitive = formSensitive.checked;
    const id = formId.value ? parseInt(formId.value, 10) : null;

    if (!title || !value) {
      showToast("Title and Value are required fields.", true);
      return;
    }

    if (id) {
      // Update
      const recordIdx = cachedRecords.findIndex((r) => r.id === id);
      if (recordIdx > -1) {
        cachedRecords[recordIdx] = {
          ...cachedRecords[recordIdx],
          title,
          value,
          category,
          isSensitive
        };
        showToast("Record updated successfully.");
      }
    } else {
      // Create
      const newRecord = {
        id: Date.now(),
        title,
        value,
        category,
        isSensitive,
        createdAt: Math.floor(Date.now() / 1000)
      };
      cachedRecords.unshift(newRecord);
      showToast("Record added successfully.");
    }

    // Save to storage
    chrome.storage.local.set({ quickfill_records: cachedRecords }, () => {
      closeFormModal();
      renderRecords();
    });
  }

  // 12. Delete Modal Handlers
  function openDeleteModal(id) {
    deleteId.value = id;
    deleteOverlay.classList.add("visible");
    deleteConfirm.focus();
  }

  function closeDeleteModal() {
    deleteOverlay.classList.remove("visible");
    searchInput.focus();
  }

  deleteCancel.addEventListener("click", closeDeleteModal);
  
  deleteConfirm.addEventListener("click", () => {
    const id = parseInt(deleteId.value, 10);
    cachedRecords = cachedRecords.filter((r) => r.id !== id);
    
    chrome.storage.local.set({ quickfill_records: cachedRecords }, () => {
      closeDeleteModal();
      renderRecords();
      showToast("Record deleted successfully.");
    });
  });

  // 13. Copy Value Mechanics
  function copyValue(value) {
    if (!value) return;
    
    // Modern clipboard API handles it directly
    navigator.clipboard.writeText(value)
      .then(() => {
        showToast("Copied to clipboard!");
      })
      .catch((err) => {
        console.error("Clipboard copy failed. Using fallback.", err);
        // Fallback method
        const textarea = document.createElement("textarea");
        textarea.value = value;
        textarea.style.position = "fixed"; // prevent scrolling
        document.body.appendChild(textarea);
        textarea.select();
        try {
          document.execCommand("copy");
          showToast("Copied to clipboard!");
        } catch (e) {
          showToast("Failed to copy value.", true);
        }
        document.body.removeChild(textarea);
      });
  }

  // 14. Autofill Execution Engine
  function autofillValue(value) {
    if (!lastFocusedElement) {
      showToast("Please click in a form field first.", true);
      return;
    }

    try {
      const target = lastFocusedElement;
      
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") {
        target.focus();
        target.value = value;
        
        // Dispatch key standard events for modern front-end frameworks (React, Angular, Vue)
        target.dispatchEvent(new Event("input", { bubbles: true }));
        target.dispatchEvent(new Event("change", { bubbles: true }));
        target.dispatchEvent(new Event("blur", { bubbles: true }));
        
        showToast("Autofilled field successfully!");
      } else if (target.isContentEditable || target.getAttribute("contenteditable") === "true") {
        target.focus();
        
        let inserted = false;
        try {
          inserted = document.execCommand("insertText", false, value);
        } catch (err) {
          console.warn("execCommand insertText failed, using innerHTML fallback", err);
        }
        
        if (!inserted) {
          target.innerText = value;
        }

        target.dispatchEvent(new Event("input", { bubbles: true }));
        target.dispatchEvent(new Event("change", { bubbles: true }));
        target.dispatchEvent(new Event("blur", { bubbles: true }));
        
        showToast("Autofilled contenteditable successfully!");
      } else {
        showToast("Target element is not fillable.", true);
      }
    } catch (err) {
      console.error("QuickFill Autofill error:", err);
      showToast("Failed to autofill element.", true);
    }
  }

  // Helper: Escape raw HTML strings to prevent XSS injection in extension UI
  function escapeHtml(str) {
    if (!str) return "";
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
})();
