// /service/service_worker.js

import { getState, setStateImmediate, defaultState, migrateState } from '../scripts/storage.js';
import { getISTNow, formatToDdMmYyyy, parseDdMmYyyy, getNextISTMidnight } from '../scripts/dates.js';

const DAILY_ROLLOVER_ALARM = "dailyRolloverAlarm";

/**
 * On extension install or update, initialize state and set the daily alarm.
 */
chrome.runtime.onInstalled.addListener(async (details) => {
    if (details.reason === 'install') {
        // Set default state on first install
        await setStateImmediate(defaultState);
        console.log("TaskBoard extension installed. Default state set.");
    }
    
    // Always ensure the alarm is set after install/update
    await scheduleDailyRollover();
    
    // Perform state migration on update
    if (details.reason === 'update') {
        const currentState = await getState();
        const migratedState = migrateState(currentState);
        await setStateImmediate(migratedState);
        console.log("TaskBoard extension updated. State migrated.");
    }
});

/**
 * On browser startup, run the reconciliation logic in case alarms were missed.
 */
chrome.runtime.onStartup.addListener(() => {
    console.log("Browser started. Running TaskBoard reconciliation.");
    runReconciliation();
});

/**
 * When the alarm fires, run the daily reconciliation logic.
 */
chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === DAILY_ROLLOVER_ALARM) {
        console.log("Daily rollover alarm fired. Running reconciliation.");
        await runReconciliation();
        // Schedule the next alarm
        await scheduleDailyRollover();
    }
});

/**
 * The action button opens the main page in a new tab if it's not already open.
 */
chrome.action.onClicked.addListener(async () => {
    const boardUrl = chrome.runtime.getURL('pages/index.html');
    const tabs = await chrome.tabs.query({ url: boardUrl });

    if (tabs.length > 0) {
        // If a tab is already open, focus it
        await chrome.tabs.update(tabs[0].id, { active: true });
        await chrome.windows.update(tabs[0].windowId, { focused: true });
    } else {
        // Otherwise, open a new tab
        await chrome.tabs.create({ url: boardUrl });
    }
});

/**
 * Schedules the daily rollover alarm to fire at the next IST midnight.
 */
async function scheduleDailyRollover() {
    const nextMidnight = getNextISTMidnight();
    // Clear any existing alarm to prevent duplicates
    await chrome.alarms.clear(DAILY_ROLLOVER_ALARM);
    // Create the new alarm
    chrome.alarms.create(DAILY_ROLLOVER_ALARM, {
        when: nextMidnight,
        periodInMinutes: 24 * 60 // Fire approximately every 24 hours
    });
    console.log(`Daily rollover alarm scheduled for ${new Date(nextMidnight).toString()}`);
}

/**
 * Core logic for daily task management.
 * This function is idempotent and safe to run multiple times.
 */
async function runReconciliation() {
    const state = await getState();
    const nowIST = getISTNow();
    const todayISTString = formatToDdMmYyyy(nowIST);

    // Only run if the last rollover was for a different day
    if (state.settings.lastRolloverISTDate === todayISTString) {
        console.log("Reconciliation already run for today. Skipping.");
        return;
    }

    console.log(`Running reconciliation for IST date: ${todayISTString}`);
    let tasksModified = false;
    
    const previousYesterdayDate = state.settings.lastRolloverISTDate ? parseDdMmYyyy(state.settings.lastRolloverISTDate) : null;
    
    const newTasks = state.tasks.filter(task => {
        // Rule: Delete tasks in "Yesterday" that are older than the previous day
        if (task.card === 'yesterday' && previousYesterdayDate) {
            const taskDate = new Date(task.updatedAt);
            if (taskDate < previousYesterdayDate) {
                console.log(`Deleting old 'yesterday' task: ${task.title}`);
                tasksModified = true;
                return false; // Filter out (delete) this task
            }
        }
        return true;
    }).map(task => {
        const newTask = { ...task };

        // Rule: Move 'done' tasks from 'Today' to 'Yesterday'
        if (newTask.card === 'today' && newTask.status === 'done') {
            console.log(`Moving done task to 'Yesterday': ${newTask.title}`);
            newTask.card = 'yesterday';
            newTask.updatedAt = new Date().toISOString();
            tasksModified = true;
        }
        
        // Rule: Move tasks with a due date of today to the 'Today' card
        const dueDateMatches = newTask.dueDate === todayISTString;
        const dateTagMatches = newTask.tags.some(tag => tag.trim() === `date{${todayISTString}}`);

        if ((dueDateMatches || dateTagMatches) && newTask.card !== 'today') {
            console.log(`Moving task with due date to 'Today': ${newTask.title}`);
            newTask.card = 'today';
            newTask.updatedAt = new Date().toISOString();
            tasksModified = true;
        }

        return newTask;
    });

    state.tasks = newTasks;
    state.settings.lastRolloverISTDate = todayISTString;

    if (tasksModified) {
        await setStateImmediate(state);
        console.log("Reconciliation complete. State updated.");
        // Notify open tabs to refresh their UI
        chrome.runtime.sendMessage({ type: 'STATE_UPDATED' });
    } else {
        // Still update the rollover date to prevent re-running
        await setStateImmediate(state);
        console.log("Reconciliation complete. No tasks were modified.");
    }
}