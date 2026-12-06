/**
 * AI Chat TOC - Background Script
 * Handles global keyboard shortcuts and message passing.
 */

// The fork's Firefox MV2 build only serves the canonical ChatGPT origin.
const firefoxBuild = chrome.runtime.getManifest().manifest_version === 2;

// Listen for commands from manifest.json
chrome.commands.onCommand.addListener((command) => {
    if (command === "toggle-toc") {
        // Find the active tab and send a toggle message
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            const [tab] = tabs;
            if (!tab || (firefoxBuild && (!tab.url || new URL(tab.url).origin !== 'https://chatgpt.com'))) return;
            chrome.tabs.sendMessage(tab.id, { action: command }, () => {
                // The content script may be unavailable during a page load.
                void chrome.runtime.lastError;
            });
        });
    }
});
