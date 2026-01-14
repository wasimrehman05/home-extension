// main.js — bootstraps everything: init storage, modules, wire actions, handle runtime messages and initial reconciliation request.

import { Storage } from './storage.js';
import { Dates } from './dates.js';
import { Bookmarks } from './bookmarks.js';
import { Board } from './board.js';
import { Search } from './search.js';
import { UI } from './ui.js';
import { Config } from './config.js';
import { Settings } from './settings.js';

(async function boot() {
    // Initialize theme system first
    Theme.init();
    
    // Initialize storage and modules
    await Storage.init();
    await Config.init();

    // Wire UI elements
    const leftPaneEl = document.getElementById('bookmarks-tree');
    await Bookmarks.init(leftPaneEl);

    const boardEl = document.getElementById('board');
    await Board.init(boardEl);

    Search.init();
    await Settings.init();

    // Listen for config changes to update UI
    window.addEventListener('configChanged', (event) => {
        console.log('Config changed, updating UI:', event.detail);
        // The individual modules will handle their own updates
        // when their specific config sections change
    });

    // Settings button (the second tab-button, after theme toggle)
    const settingsBtn = document.querySelector('.tab-button:last-child');
    if (settingsBtn) {
        settingsBtn.addEventListener('click', () => {
            Settings.openSettingsModal();
        });
    }

    // Toggle left pane for small screens
    const toggleLeft = document.getElementById('toggle-left');
    toggleLeft.addEventListener('click', () => {
        const left = document.getElementById('left-pane');
        const collapsed = left.style.display === 'none';
        left.style.display = collapsed ? '' : 'none';
        toggleLeft.setAttribute('aria-pressed', String(collapsed));
    });

    // Listen to runtime messages (e.g., from service worker)
    chrome.runtime.onMessage.addListener((msg, sender) => {
        if (msg && msg.type === 'reconciled') {
            UI.toast('Maintenance complete');
        }
    });

    // On first run, request maintenance to reconcile date-based tasks and set up alarm
    chrome.runtime.sendMessage({ action: 'ensure-alarms' });

})();
