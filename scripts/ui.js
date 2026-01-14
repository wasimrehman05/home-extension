// /scripts/ui.js

const modalOverlay = document.getElementById('modal-overlay');
const taskModal = document.getElementById('task-modal');
const toastContainer = document.getElementById('toast-container');
const taskForm = document.getElementById('task-form');

/**
 * Shows the task editing modal.
 * @param {object|null} task - The task object to edit, or null for a new task.
 * @param {Function} onSave - Callback function when the form is submitted.
 */
export function showTaskModal(task, onSave) {
    // Populate form fields
    taskForm.elements['task-id'].value = task?.id || '';
    taskForm.elements['task-title'].value = task?.title || '';
    taskForm.elements['task-description'].value = task?.description || '';
    taskForm.elements['task-due-date'].value = task?.dueDate || '';
    taskForm.elements['task-tags'].value = (task?.tags || []).join(', ');
    taskForm.elements['task-status'].value = task?.status || 'todo';
    
    // Update modal title
    document.getElementById('modal-title').textContent = task ? 'Edit Task' : 'New Task';

    // Show modal and overlay
    modalOverlay.classList.remove('hidden');
    taskModal.classList.remove('hidden');
    taskForm.elements['task-title'].focus();

    // Handle form submission
    const submitHandler = (e) => {
        e.preventDefault();
        const formData = {
            id: taskForm.elements['task-id'].value,
            title: taskForm.elements['task-title'].value,
            description: taskForm.elements['task-description'].value,
            dueDate: taskForm.elements['task-due-date'].value.trim() || null,
            tags: taskForm.elements['task-tags'].value.split(',').map(t => t.trim()).filter(Boolean),
            status: taskForm.elements['task-status'].value,
        };
        onSave(formData);
        hideTaskModal();
    };
    
    taskForm.onsubmit = submitHandler;
}

/**
 * Hides the task editing modal and cleans up listeners.
 */
export function hideTaskModal() {
    modalOverlay.classList.add('hidden');
    taskModal.classList.add('hidden');
    taskForm.onsubmit = null; // Clean up listener
}

// Close modal on overlay click or Escape key
modalOverlay.addEventListener('click', hideTaskModal);
window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !taskModal.classList.contains('hidden')) {
        hideTaskModal();
    }
});


/**
 * Displays a toast notification.
 * @param {string} message - The message to display.
 * @param {object} [options] - Optional settings.
 * @param {string} [options.actionText] - Text for an action button (e.g., "Undo").
 * @param {Function} [options.onActionClick] - Callback for the action button.
 */
export function showToast(message, options = {}) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    toast.textContent = message;

    if (options.actionText && options.onActionClick) {
        const button = document.createElement('button');
        button.className = 'undo-btn';
        button.textContent = options.actionText;
        button.onclick = () => {
            options.onActionClick();
            toast.remove();
        };
        toast.appendChild(button);
    }
    
    toastContainer.appendChild(toast);

    // Remove toast after animation finishes (5s)
    setTimeout(() => {
        toast.remove();
    }, 5000);
}