/**
 * Content script entry point (enhanced).
 * 
 * Handles:
 * - ATS platform detection
 * - FAB lifecycle management
 * - Fill orchestration with progress & undo
 * - SPA navigation detection for multi-step forms
 * - Message handling from popup/background
 */

import { detectForm, observeAndDetect, DetectionResult } from './detectors';
import { fillFields, attachResume, captureFieldValues, restoreFieldValues, FillResult } from './autofill/engine';
import { AutoApplyFAB } from './ui/fab';
import { UserProfile } from '../types/profile';

let fab: AutoApplyFAB | null = null;
let currentDetection: DetectionResult | null = null;
let originalValues: Map<HTMLElement, string> | null = null;
let lastUrl = window.location.href;

/**
 * Initialize the content script
 */
function init() {
  // Quick pre-check: skip obviously non-application pages
  if (shouldSkipPage()) return;

  // Initial detection with delay for page load
  setTimeout(() => {
    runDetection();
  }, 1500);

  // Observe DOM mutations for dynamically loaded forms
  observeAndDetect((result) => {
    handleDetection(result);
  });

  // Observe URL changes for SPA navigation (multi-step forms)
  observeUrlChanges();
}

/**
 * Quick heuristic to skip pages that are obviously not job applications.
 * Saves CPU by not running detection on Google, YouTube, etc.
 */
function shouldSkipPage(): boolean {
  const url = window.location.href;
  const skipDomains = [
    'google.com/search',
    'youtube.com',
    'twitter.com',
    'x.com',
    'facebook.com',
    'instagram.com',
    'reddit.com',
    'linkedin.com/feed',
    'linkedin.com/messaging',
    'github.com',
    'stackoverflow.com',
    'mail.google.com',
    'docs.google.com',
    'amazon.com',
    'netflix.com',
    'spotify.com',
  ];
  return skipDomains.some((d) => url.includes(d));
}

/**
 * Run detection on the current page
 */
function runDetection() {
  const result = detectForm();
  if (result) {
    handleDetection(result);
  }
}

/**
 * Handle a successful form detection
 */
function handleDetection(result: DetectionResult) {
  currentDetection = result;
  originalValues = null; // Reset undo state for new detection

  if (!fab) {
    fab = new AutoApplyFAB();
  }

  fab.setDetection(result);
  fab.onFill(handleFillRequest);
  fab.onUndo(handleUndo);
}

/**
 * Handle the user clicking "Fill All Fields"
 */
async function handleFillRequest() {
  if (!currentDetection || !fab) return;

  const profile = await getProfileFromStorage();
  if (!profile || !profile.onboardingComplete) {
    fab.showNoProfileError();
    return;
  }

  // Capture original values for undo
  originalValues = captureFieldValues(currentDetection.fields);

  // Run the fill engine with progress updates
  const results: FillResult[] = await fillFields(
    currentDetection.fields,
    profile,
    {
      delayBetweenFields: 180,
      maxRetries: 2,
      highlightFilled: true,
      onProgress: (filled, total, current) => {
        fab?.updateProgress(filled, total, current.label || current.fieldType);
      },
    }
  );

  // Handle resume upload separately
  const resumeField = currentDetection.fields.find((f) => f.fieldType === 'resume');
  if (resumeField) {
    // Use default resume from documents array, fall back to legacy field
    const defaultResume = profile.documents?.find((d) => d.type === 'resume' && d.isDefault);
    const resumeDataUrl = defaultResume?.dataUrl || profile.resumeDataUrl;
    const resumeFileName = defaultResume?.fileName || profile.resumeFileName;

    if (resumeDataUrl && resumeFileName) {
      const resumeSuccess = await attachResume(resumeField.element, resumeDataUrl, resumeFileName);
      results.push({
        field: resumeField,
        success: resumeSuccess,
        value: resumeFileName,
        method: 'file-attach',
      });
    }
  }

  // Handle cover letter upload separately
  const coverLetterField = currentDetection.fields.find((f) => f.fieldType === 'coverLetter');
  if (coverLetterField) {
    const defaultCL = profile.documents?.find((d) => d.type === 'cover_letter' && d.isDefault);
    if (defaultCL) {
      const clSuccess = await attachResume(coverLetterField.element, defaultCL.dataUrl, defaultCL.fileName);
      results.push({
        field: coverLetterField,
        success: clSuccess,
        value: defaultCL.fileName,
        method: 'file-attach',
      });
    }
  }

  // Show results
  fab.showResults(results);

  // Show toast notification
  const successCount = results.filter((r) => r.success).length;
  const totalCount = results.length;
  if (successCount === totalCount) {
    showToast(`All ${successCount} fields filled successfully`);
  } else if (successCount > 0) {
    showToast(`${successCount}/${totalCount} fields filled`, 'info');
  } else {
    showToast('Could not fill fields — check your profile', 'error');
  }

  // Record stats
  if (successCount > 0) {
    chrome.runtime.sendMessage({
      type: 'RECORD_FILL',
      platform: currentDetection.platform,
    });
  }
}

/**
 * Undo the last fill operation
 */
function handleUndo() {
  if (originalValues) {
    restoreFieldValues(originalValues);
    originalValues = null;
  }
}

/**
 * Observe URL changes for SPA navigation (Workday, etc. use client-side routing)
 */
function observeUrlChanges() {
  // Check URL every 1s for SPA navigation
  setInterval(() => {
    const currentUrl = window.location.href;
    if (currentUrl !== lastUrl) {
      lastUrl = currentUrl;
      handlePageChange();
    }
  }, 1000);

  // Also listen for popstate (back/forward navigation)
  window.addEventListener('popstate', () => {
    setTimeout(handlePageChange, 500);
  });

  // Intercept pushState/replaceState for frameworks that use them
  const originalPushState = history.pushState.bind(history);
  const originalReplaceState = history.replaceState.bind(history);

  history.pushState = function (...args) {
    originalPushState(...args);
    setTimeout(handlePageChange, 500);
  };

  history.replaceState = function (...args) {
    originalReplaceState(...args);
    setTimeout(handlePageChange, 500);
  };
}

/**
 * Handle a page/step change in a multi-step form
 */
function handlePageChange() {
  // Give the new page content time to render
  setTimeout(() => {
    const result = detectForm();
    if (result) {
      // New page has a form — update the FAB
      handleDetection(result);
    } else if (fab) {
      // No form on this page — hide or destroy FAB
      // Keep it around in case user navigates back
    }
  }, 1000);
}

/**
 * Get profile from Chrome storage
 */
async function getProfileFromStorage(): Promise<UserProfile | null> {
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get('autoapply_profile', (result) => {
        if (chrome.runtime.lastError) {
          console.warn('[AutoApply] Storage error:', chrome.runtime.lastError.message);
          resolve(null);
          return;
        }
        resolve(result.autoapply_profile || null);
      });
    } catch {
      // Extension context invalidated (page was open when extension reloaded)
      resolve(null);
    }
  });
}

// Listen for messages from popup/background
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  try {
    if (message.type === 'DETECT_FORM') {
      const result = detectForm();
      sendResponse({
        detected: !!result,
        fields: result?.fields.length || 0,
        platform: result?.platform,
      });
    }
    if (message.type === 'TRIGGER_FILL') {
      handleFillRequest();
      sendResponse({ ok: true });
    }
    if (message.type === 'RE_DETECT') {
      runDetection();
      sendResponse({ ok: true });
    }
  } catch (err) {
    console.warn('[AutoApply] Message handler error:', err);
    sendResponse({ error: true });
  }
  return true;
});

// Keyboard shortcut: Ctrl+Shift+F (or Cmd+Shift+F on Mac) to trigger fill
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'F') {
    e.preventDefault();
    if (currentDetection && fab) {
      handleFillRequest();
    } else {
      // Try detecting first
      runDetection();
      setTimeout(() => {
        if (currentDetection) handleFillRequest();
      }, 1000);
    }
  }
});

// Initialize
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

/**
 * Show a toast notification on the page after fill
 */
function showToast(message: string, type: 'success' | 'error' | 'info' = 'success') {
  const existing = document.getElementById('autoapply-toast');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.id = 'autoapply-toast';
  const bgColor = type === 'success' ? '#16a34a' : type === 'error' ? '#dc2626' : '#007ac7';
  toast.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    z-index: 2147483646;
    background: ${bgColor};
    color: white;
    padding: 12px 20px;
    border-radius: 12px;
    font-family: Inter, system-ui, sans-serif;
    font-size: 13px;
    font-weight: 500;
    box-shadow: 0 8px 24px -4px rgba(0,0,0,0.2);
    display: flex;
    align-items: center;
    gap: 8px;
    animation: autoapply-toast-in 0.3s cubic-bezier(0.16, 1, 0.3, 1);
    pointer-events: none;
  `;

  const icon = type === 'success'
    ? '✓'
    : type === 'error' ? '✕' : 'ℹ';

  toast.innerHTML = `<span style="font-size: 16px;">${icon}</span> ${message}`;
  document.body.appendChild(toast);

  // Add animation keyframe
  if (!document.getElementById('autoapply-toast-styles')) {
    const style = document.createElement('style');
    style.id = 'autoapply-toast-styles';
    style.textContent = `
      @keyframes autoapply-toast-in {
        from { opacity: 0; transform: translateY(-10px) scale(0.95); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
    `;
    document.head.appendChild(style);
  }

  // Auto-dismiss
  setTimeout(() => {
    toast.style.transition = 'opacity 0.3s, transform 0.3s';
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-10px)';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}
