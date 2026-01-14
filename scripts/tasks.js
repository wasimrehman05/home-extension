// tasks.js — CRUD for tasks, tag parsing, date tags detection, undo queue.
// Exports Tasks with createTask, editTask, deleteTask (with undo), toggleStatus, parseTags, findById.

import { Storage } from './storage.js';
import { Dates } from './dates.js';
import { UI } from './ui.js';

// UUID helper
function uuidv4() {
    // Simple UUID v4 generator (not crypto-strong but sufficient here)
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        const r = Math.random() * 16 | 0; const v = c === 'x' ? r : (r & 0x3 | 0x8); return v.toString(16);
    });
}

export const Tasks = (function () {
    let undoTimers = new Map(); // id -> timeout handler

    async function createTask({ title, description = '', tags = [], dueDate = null, card = 'Today' }) {
        const now = new Date().toISOString();
        const task = {
            id: uuidv4(),
            title: String(title).trim() || 'Untitled',
            description: String(description || ''),
            status: 'todo',
            tags: Array.isArray(tags) ? tags : [],
            created: now,
            createdAt: now,
            updatedAt: now,
            dueDate: dueDate || null,
            card
        };
        await Storage.addTask(task);
        return task;
    }

    async function editTask(id, patch) {
        patch.updatedAt = new Date().toISOString();
        await Storage.updateTaskById(id, patch);
    }

    async function deleteTask(id) {
        // Remove with undo: create a deep copy, remove, and allow undo for 5s
        const state = await Storage.get();
        const task = state.tasks.find(t => t.id === id);
        if (!task) return;
        // Remove
        await Storage.removeTaskById(id);
        UI.toast('Task deleted — undo', { duration: 5000 });
        // store timer to finalize deletion (here deletion already performed; undo will re-add)
        const undo = () => {
            clearTimeout(undoTimers.get(id));
            undoTimers.delete(id);
            Storage.update(s => {
                s.tasks = s.tasks || [];
                s.tasks.unshift(task);
                return s;
            });
            UI.toast('Delete undone');
        };
        // set a timer after which undo is no longer possible
        const t = setTimeout(() => {
            undoTimers.delete(id);
        }, 5000);
        undoTimers.set(id, t);
        // expose undo via returning function
        return undo;
    }

    async function toggleStatus(id) {
        const state = await Storage.get();
        const task = state.tasks.find(t => t.id === id);
        if (!task) return;
        
        // Status progression: todo → in-progress → done (no cycling back)
        let next;
        if (task.status === 'todo') {
            next = 'in-progress';
        } else if (task.status === 'in-progress' || task.status === 'inprogress') {
            next = 'done';
        } else {
            // If already done, don't change status
            return task.status;
        }
        
        const updateData = { status: next, updatedAt: new Date().toISOString() };
        
        // Add start date when moving to in-progress
        if (next === 'in-progress' && !task.started) {
            updateData.started = new Date().toISOString();
        }
        
        await Storage.updateTaskById(id, updateData);
        return next;
    }

    function parseTagsFromText(text) {
        if (!text) return [];
        const parts = text.split(/\s+/).map(t => t.trim()).filter(Boolean);
        return parts;
    }

    function hasDateTag(task, ddmmyyyy) {
        if (!task || !ddmmyyyy) return false;
        const match = (task.tags || []).some(t => {
            const m = t.match(/^date\{(\d{2}-\d{2}-\d{4})\}$/);
            return m && m[1] === ddmmyyyy;
        });
        return match;
    }

    return {
        createTask,
        editTask,
        deleteTask,
        toggleStatus,
        parseTagsFromText,
        hasDateTag
    };
})();
