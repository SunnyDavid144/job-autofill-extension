/**
 * Background service worker for AutoApply.
 * Handles:
 * - Recording fill statistics
 * - Badge updates
 * - Message routing between popup and content scripts
 */

import { recordFill } from '../storage';

// Listen for messages from content scripts
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'RECORD_FILL') {
    recordFill(message.platform).then((stats) => {
      // Update the badge with total fills
      chrome.action.setBadgeText({ text: stats.totalFilled > 0 ? String(stats.totalFilled) : '' });
      chrome.action.setBadgeBackgroundColor({ color: '#16a34a' });
      sendResponse({ success: true, stats });
    });
    return true; // Keep message channel open for async response
  }

  if (message.type === 'GET_TAB_STATUS') {
    // Check if the current tab has an application form
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      if (!tab?.id) {
        sendResponse({ detected: false });
        return;
      }
      chrome.tabs.sendMessage(tab.id, { type: 'DETECT_FORM' }, (response) => {
        if (chrome.runtime.lastError) {
          sendResponse({ detected: false });
        } else {
          sendResponse(response);
        }
      });
    });
    return true;
  }
});

// Set initial badge
chrome.runtime.onInstalled.addListener(() => {
  chrome.action.setBadgeText({ text: '' });
});

// Handle keyboard shortcut command
chrome.commands.onCommand.addListener((command) => {
  if (command === 'fill-page') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      if (tab?.id) {
        chrome.tabs.sendMessage(tab.id, { type: 'TRIGGER_FILL' });
      }
    });
  }
});
