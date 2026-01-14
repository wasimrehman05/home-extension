// /scripts/board.js

import { updateTask, createTask, deleteTask } from './tasks.js';
import { showTaskModal } from './ui.js';

const boardColumnsContainer = document.getElementById('board-columns');
const CARD_DEFINITIONS = [
    { id: 'yesterday', title: 'Yesterday' },
    { id: 'today', title: 'Today' },
    { id: 'thisWeek', title: 'This Week' },
    { id: 'later', title: 'Later' }
];

let draggedTaskElement = null;

/**
 * Renders the entire task board including columns and tasks.
 * @param {object} state - The full application state.
 */
export function renderBoard(state) {
    boardColumnsContainer.innerHTML = ''; // Clear existing board
    const fragment = document.createDocumentFragment();

    for (const cardDef of CARD_DEFINITIONS) {
        const cardElement = createCardElement(cardDef, state.settings.cardColors);
        const taskList = cardElement.querySelector('.card-tasks');
        
        const tasksForCard = state.tasks.filter(task => task.card === cardDef.id);
        
        // Update header count
        cardElement.querySelector('.count').textContent = tasksForCard.length;

        tasksForCard.forEach(task => {
            const taskElement = createTaskElement(task);
            taskList.appendChild(taskElement);
        });

        fragment.appendChild(cardElement);
    }

    boardColumnsContainer.appendChild(fragment);
}

/**
 * Creates the HTML structure for a single card (column).
 * @param {object} cardDef - Card definition { id, title }.
 * @param {object} cardColors - Map of card IDs to hex colors.
 * @returns {HTMLElement}
 */
function createCardElement(cardDef, cardColors) {
    const card = document.createElement('section');
    card.className = 'card';
    card.id = `card-${cardDef.id}`;
    card.setAttribute('aria-labelledby', `card-header-${cardDef.id}`);
    card.style.backgroundColor = cardColors[cardDef.id];

    card.innerHTML = `
        <header class="card-header" id="card-header-${cardDef.id}">
            <span>${cardDef.title}</span>
            <span class="count">0</span>
        </header>
        <ul class="card-tasks" data-card-id="${cardDef.id}"></ul>
    `;

    // Add drag-and-drop event listeners
    card.addEventListener('dragover', handleDragOver);
    card.addEventListener('dragleave', handleDragLeave);
    card.addEventListener('drop', handleDrop);
    
    return card;
}

/**
 * Creates the HTML structure for a single task item.
 * @param {object} task - The task object.
 * @returns {HTMLElement}
 */
function createTaskElement(task) {
    const taskEl = document.createElement('li');
    taskEl.className = 'task';
    taskEl.dataset.taskId = task.id;
    taskEl.dataset.status = task.status;
    taskEl.draggable = true;

    // A11y
    taskEl.setAttribute('role', 'listitem');
    taskEl.setAttribute('tabindex', '0');

    const tagsHTML = task.tags.map(tag => {
        const isDateTag = tag.startsWith('date{');
        return `<span class="tag ${isDateTag ? 'date-tag' : ''}">${tag}</span>`;
    }).join('');

    taskEl.innerHTML = `
        <div class="task-title">${task.title}</div>
        ${task.description ? `<p class="task-description-preview">${task.description}</p>` : ''}
        <div class="task-tags">${tagsHTML}</div>
    `;

    // Event listeners
    taskEl.addEventListener('dragstart', handleDragStart);
    taskEl.addEventListener('dragend', handleDragEnd);
    
    taskEl.addEventListener('click', () => {
        handleTaskClick(task.id);
    });

    taskEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleTaskClick(task.id);
    });

    return taskEl;
}

/**
 * Handles clicking a task to open the edit modal.
 * @param {string} taskId
 */
async function handleTaskClick(taskId) {
    const { tasks } = await import('./storage.js').then(mod => mod.getState());
    const task = tasks.find(t => t.id === taskId);
    if (task) {
        showTaskModal(task, (updatedData) => {
            updateTask(taskId, updatedData);
        });
        
        // Handle deletion from within the modal
        const deleteBtn = document.getElementById('delete-task-btn');
        deleteBtn.onclick = () => {
            if (confirm(`Are you sure you want to delete "${task.title}"?`)) {
                deleteTask(taskId);
                import('./ui.js').then(mod => mod.hideTaskModal());
            }
        };
    }
}

// --- Drag and Drop Handlers ---

function handleDragStart(e) {
    draggedTaskElement = e.target;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', draggedTaskElement.dataset.taskId);
    setTimeout(() => {
        draggedTaskElement.classList.add('dragging');
    }, 0);
}

function handleDragEnd(e) {
    draggedTaskElement.classList.remove('dragging');
    draggedTaskElement = null;
    // Clean up drag-over classes
    document.querySelectorAll('.card.drag-over').forEach(c => c.classList.remove('drag-over'));
}

function handleDragOver(e) {
    e.preventDefault();
    const card = e.target.closest('.card');
    if (card) {
        card.classList.add('drag-over');
    }
}

function handleDragLeave(e) {
    const card = e.target.closest('.card');
    if (card) {
        card.classList.remove('drag-over');
    }
}

function handleDrop(e) {
    e.preventDefault();
    const targetCard = e.target.closest('.card');
    if (targetCard && draggedTaskElement) {
        const taskId = e.dataTransfer.getData('text/plain');
        const newCardId = targetCard.querySelector('.card-tasks').dataset.cardId;

        // Optimistic UI update
        const taskList = targetCard.querySelector('.card-tasks');
        taskList.appendChild(draggedTaskElement);

        // Persist change
        updateTask(taskId, { card: newCardId });
    }
}

// Event delegation for adding a new task
document.getElementById('add-task-btn').addEventListener('click', () => {
    showTaskModal(null, (newData) => {
        createTask({
            title: newData.title,
            description: newData.description,
            dueDate: newData.dueDate,
            tags: newData.tags,
            status: newData.status,
            card: 'today' // Default to 'Today'
        });
    });
});