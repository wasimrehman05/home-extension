// /scripts/storage.js

const SCHEMA_VERSION = 1;
const DEBOUNCE_WRITE_MS = 500;

/**
 * Default state for the extension on first install.
 */
export const defaultState = {
    schemaVersion: SCHEMA_VERSION,
    settings: {
        theme: "system",
        leftPaneColor: "#f7f7f9",
        rightPaneColor: "#ffffff",
        cardColors: {
            yesterday: "#f1f2f4",
            today: "#e8f0ff",
            thisWeek: "#e6f5ea",
            later: "#fff8e1",
        },
        collapsedFolders: {},
        hiddenBookmarks: {},
        customBookmarkTitles: {},
        lastRolloverISTDate: null
    },
    tasks: []
};

let writeTimeout;

/**
 * Retrieves the entire state from chrome.storage.sync.
 * Merges with default state to ensure all keys are present.
 * @returns {Promise<object>} The full application state.
 */
export async function getState() {
    try {
        const data = await chrome.storage.sync.get(null);
        // Deep merge with defaults to handle new properties in later versions
        const mergedState = {
            ...defaultState,
            ...data,
            settings: {
                ...defaultState.settings,
                ...(data.settings || {})
            }
        };
        return mergedState;
    } catch (error) {
        console.error("Error retrieving state from storage:", error);
        return defaultState; // Return default state on error
    }
}

/**
 * Persists the entire state to chrome.storage.sync.
 * This is debounced to prevent hitting API rate limits.
 * @param {object} state The full application state to save.
 */
export function setState(state) {
    clearTimeout(writeTimeout);
    writeTimeout = setTimeout(() => {
        chrome.storage.sync.set(state).catch(error => {
            console.error("Error saving state to storage:", error);
        });
    }, DEBOUNCE_WRITE_MS);
}

/**
 * A direct, non-debounced write to storage. Use for critical updates.
 * @param {object} state The full application state.
 */
export async function setStateImmediate(state) {
    try {
        await chrome.storage.sync.set(state);
    } catch (error) {
        console.error("Error saving state immediately to storage:", error);
    }
}

/**
 * Placeholder for schema migration logic.
 * This function should be called by the service worker on startup.
 * @param {object} currentState The current state from storage.
 * @returns {object} The migrated state.
 */
export function migrateState(currentState) {
    if (!currentState.schemaVersion || currentState.schemaVersion < SCHEMA_VERSION) {
        console.log(`Migrating state from version ${currentState.schemaVersion} to ${SCHEMA_VERSION}`);
        // Example migration:
        // if (currentState.schemaVersion < 2) {
        //   // Perform migration logic for v2
        // }
        currentState.schemaVersion = SCHEMA_VERSION;
    }
    return currentState;
}