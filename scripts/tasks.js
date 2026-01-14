// /scripts/tasks.js

import { getState, setState } from './storage.js';
import { showToast } from './ui.js';

let undoQueue = new Map(); // Maps deleted taskId to the task object

/**
 * Creates a unique identifier for new tasks.
 * @returns {string} A UUID v4 string.
 */
function generateUUID() {
    return ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g, c =>
        (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)
    );
}

/**
 * Creates a new task and adds it to the state.
 * @param {object} taskData - The data for the new task { title, card, ... }
 * @returns {Promise<object>} The newly created task.
 */
export async function createTask(taskData) {
    const state = await getState();
    const now = new Date().toISOString();
    const newTask = {
        id: generateUUID(),
        title: taskData.title || "New Task",
        description: taskData.description || "",
        status: taskData.status || "todo",
        tags: taskData.tags || [],
        dueDate: taskData.dueDate || null,
        card: taskData.card || "today",
        createdAt: now,
        updatedAt: now,
    };
    state.tasks.push(newTask);
    setState(state);
    return newTask;
}

/**
 * Updates an existing task by its ID.
 * @param {string} taskId - The ID of the task to update.
 * @param {object} updates - An object with the properties to update.
 * @returns {Promise<void>}
 */
export async function updateTask(taskId, updates) {
    const state = await getState();
    const taskIndex = state.tasks.findIndex(t => t.id === taskId);
    if (taskIndex !== -1) {
        // Merge updates, preserving original properties
        state.tasks[taskIndex] = {
            ...state.tasks[taskIndex],
            ...updates,
            updatedAt: new Date().toISOString()
        };
        setState(state);
    } else {
        console.warn(`Task with ID ${taskId} not found for update.`);
    }
}

/**
 * Deletes a task by its ID, with an undo mechanism.
 * @param {string} taskId - The ID of the task to delete.
 * @returns {Promise<void>}
 */
export async function deleteTask(taskId) {
    const state = await getState();
    const taskIndex = state.tasks.findIndex(t => t.id === taskId);

    if (taskIndex !== -1) {
        const [deletedTask] = state.tasks.splice(taskIndex, 1);
        
        // Add to undo queue
        undoQueue.set(taskId, { task: deletedTask, originalIndex: taskIndex });
        
        // Show toast with undo option
        showToast(`Task "${deletedTask.title.substring(0, 20)}..." deleted.`, {
            actionText: "Undo",
            onActionClick: () => undoDelete(taskId)
        });

        // Set a timeout to clear the undo option
        setTimeout(() => {
            if (undoQueue.has(taskId)) {
                undoQueue.delete(taskId);
            }
        }, 5000); // 5 seconds to undo

        setState(state);
    }
}

/**
 * Reverts a task deletion.
 * @param {string} taskId - The ID of the task to restore.
 * @returns {Promise<void>}
 */
async function undoDelete(taskId) {
    if (undoQueue.has(taskId)) {
        const { task, originalIndex } = undoQueue.get(taskId);
        const state = await getState();

        // Restore the task at its original position if possible
        state.tasks.splice(originalIndex, 0, task);
        
        setState(state);
        undoQueue.delete(taskId);
        showToast("Task restored.");
    }
}

/**
 * Parses a comma-separated string of tags into a clean array.
 * @param {string} tagsString
 * @returns {string[]}
 */
export function parseTags(tagsString) {
    if (!tagsString) return [];
    return tagsString.split(',')
        .map(tag => tag.trim())
        .filter(tag => tag.length > 0);
}

/**
 * Formats an array of tags into a comma-separated string.
 * @param {string[]} tagsArray
 * @returns {string}
 */
export function formatTags(tagsArray) {
    return (tagsArray || []).join(', ');
}