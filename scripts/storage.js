// storage.js — wrapper around chrome.storage.sync with schema versioning, migrations, debounce writes.
// Exports Storage with: init(), get(), set(data), update(fn), getDefaults()
// Uses a debounce to avoid excessive writes.

import { Dates } from './dates.js';

export const Storage = (function () {
    const CURRENT_SCHEMA = 1;
    const SYNC_KEY = 'bb_state_v1'; // one key for simpler sync writes

    // Default state
    const DEFAULTS = {
        schemaVersion: CURRENT_SCHEMA,
        settings: {
            theme: 'light',
            leftPaneColor: '#f7f7f9',
            rightPaneColor: '#ffffff',
            cardColors: {
                "Yesterday": "#FFE8E8",
                "Today": "#E8FFF1",
                "This Week": "#E8F0FF",
                "Later": "#FFF8E8"
            },
            collapsedFolders: {},
            hiddenBookmarks: {},
            customBookmarkTitles: {},
            lastRolloverISTDate: null
        },
        tasks: []
    };

    let cached = null;
    let writeTimer = null;
    const WRITE_DEBOUNCE_MS = 400;

    // Utility: run migrations when schemaVersion < CURRENT_SCHEMA
    async function migrateIfNeeded(state) {
        if (!state) return DEFAULTS;
        if (!state.schemaVersion) {
            // assume older, simple migration: wrap into our schema
            return { ...DEFAULTS, tasks: state.tasks || [], settings: { ...DEFAULTS.settings } };
        }
        if (state.schemaVersion === CURRENT_SCHEMA) return state;
        // Future migrations would go here. For now, set to CURRENT_SCHEMA.
        state.schemaVersion = CURRENT_SCHEMA;
        return state;
    }

    async function init() {
        // Load or initialize state into cache.
        return new Promise((resolve) => {
            chrome.storage.sync.get([SYNC_KEY], async (items) => {
                let state = items[SYNC_KEY];
                if (!state) {
                    state = DEFAULTS;
                    // Persist initial defaults
                    const payload = {};
                    payload[SYNC_KEY] = state;
                    chrome.storage.sync.set(payload, () => {
                        cached = state;
                        resolve();
                    });
                } else {
                    state = await migrateIfNeeded(state);
                    cached = state;
                    resolve();
                }
            });
        });
    }

    async function get() {
        if (!cached) {
            await init();
        }
        // Always return a deep copy to avoid accidental mutation
        return JSON.parse(JSON.stringify(cached));
    }

    function flushWrite() {
        if (!cached) return;
        const payload = {};
        payload[SYNC_KEY] = cached;
        chrome.storage.sync.set(payload, () => {
            // successful write
        });
    }

    async function set(newState) {
        cached = JSON.parse(JSON.stringify(newState));
        // Debounce writes
        if (writeTimer) clearTimeout(writeTimer);
        writeTimer = setTimeout(() => {
            flushWrite();
            writeTimer = null;
        }, WRITE_DEBOUNCE_MS);
    }

    // Helper to update using a function
    async function update(fn) {
        const cur = await get();
        const updated = await fn(cur);
        await set(updated);
        return updated;
    }

    // CRUD helpers for tasks
    async function addTask(task) {
        return update(state => {
            state.tasks = state.tasks || [];
            state.tasks.unshift(task);
            return state;
        });
    }

    async function updateTaskById(id, patch) {
        return update(state => {
            state.tasks = (state.tasks || []).map(t => t.id === id ? { ...t, ...patch } : t);
            return state;
        });
    }

    async function removeTaskById(id) {
        return update(state => {
            state.tasks = (state.tasks || []).filter(t => t.id !== id);
            return state;
        });
    }

    // Expose defaults (useful)
    function getDefaults() { return JSON.parse(JSON.stringify(DEFAULTS)); }

    return {
        init,
        get,
        set,
        update,
        addTask,
        updateTaskById,
        removeTaskById,
        getDefaults
    };
})();
