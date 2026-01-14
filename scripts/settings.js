// settings.js — Settings modal management

import { Config } from './config.js';
import { UI } from './ui.js';
import { Bookmarks } from './bookmarks.js';
import { Board } from './board.js';

export const Settings = (function() {
    let currentModal = null;

    // Local changes storage
    let pendingChanges = {
        bookmarks: null,
        columns: null,
        tags: null
    };

    // Initialize settings
    async function init() {
        // Listen for config changes to update UI
        window.addEventListener('configChanged', handleConfigChange);
    }

    // Open settings modal
    async function openSettingsModal() {
        const template = document.getElementById('settings-modal-template');
        if (!template) {
            console.error('Settings modal template not found');
            return;
        }

        // Reset pending changes and populate with current config
        const currentConfig = Config.get();
        pendingChanges = {
            bookmarks: { ...currentConfig.bookmarks },
            columns: [...currentConfig.columns],
            tags: [...currentConfig.tags]
        };

        const modal = template.content.cloneNode(true);
        const modalRoot = document.getElementById('modal-root');
        
        modalRoot.innerHTML = '';
        modalRoot.appendChild(modal);
        modalRoot.setAttribute('aria-hidden', 'false');
        
        currentModal = modalRoot.querySelector('.settings-modal');
        
        // Populate all sections
        await populateBookmarkFolders();
        await populateColumns();
        await populateTags();
        
        // Add event listeners
        setupEventListeners();
    }

    // Populate bookmark folders
    async function populateBookmarkFolders() {
        const select = document.getElementById('bookmark-folder-select');
        if (!select) return;
        
        try {
            const bookmarkTree = await chrome.bookmarks.getTree();
            const folders = [];
            
            function extractFolders(nodes, depth = 0) {
                nodes.forEach(node => {
                    if (node.children) {
                        folders.push({
                            id: node.id,
                            title: node.title,
                            depth: depth
                        });
                        extractFolders(node.children, depth + 1);
                    }
                });
            }
            
            extractFolders(bookmarkTree);
            
            // Clear existing options except "All Bookmarks"
            select.innerHTML = '<option value="all">All Bookmarks</option>';
            
            folders.forEach(folder => {
                const option = document.createElement('option');
                option.value = folder.id;
                option.textContent = '  '.repeat(folder.depth) + folder.title;
                select.appendChild(option);
            });
            
            // Load saved selection
            const savedFolder = pendingChanges.bookmarks.selectedFolder;
            select.value = savedFolder;
        } catch (error) {
            console.error('Error loading bookmark folders:', error);
        }
    }

    // Populate columns
    async function populateColumns() {
        const columnList = document.getElementById('column-list');
        if (!columnList) return;
        
        const columns = pendingChanges.columns;
        columnList.innerHTML = '';
        
        columns.forEach((column, index) => {
            const columnItem = document.createElement('div');
            columnItem.className = 'column-item';
            columnItem.draggable = true;
            columnItem.dataset.index = index;
            columnItem.innerHTML = `
                <div class="column-info">
                    <div class="column-drag-handle">⋮⋮</div>
                    <div class="column-color" style="background: ${column.color}"></div>
                    <span class="column-name">${column.name}</span>
                </div>
                <div class="column-actions">
                    <button class="edit-column-btn" data-column="${column.name}">Edit</button>
                    <button class="delete-column-btn danger" data-column="${column.name}">Delete</button>
                </div>
            `;
            columnList.appendChild(columnItem);
        });
    }

    // Populate tags
    async function populateTags() {
        const tagList = document.getElementById('tag-list');
        if (!tagList) return;
        
        const tags = pendingChanges.tags;
        tagList.innerHTML = '';
        
        if (tags.length === 0) {
            tagList.innerHTML = '<p class="settings-description">No tags created yet</p>';
            return;
        }
        
        tags.forEach(tag => {
            const tagItem = document.createElement('div');
            tagItem.className = 'tag-item';
            tagItem.innerHTML = `
                <div class="tag-info">
                    <div class="tag-color" style="background: var(--tag-${tag.color})"></div>
                    <span class="tag-name">${tag.name}</span>
                </div>
                <div class="tag-actions">
                    <button class="edit-tag-btn" data-tag="${tag.name}">Edit</button>
                    <button class="delete-tag-btn danger" data-tag="${tag.name}">Delete</button>
                </div>
            `;
            tagList.appendChild(tagItem);
        });
    }

    // Setup event listeners
    function setupEventListeners() {
        if (!currentModal) return;

        // Close modal
        const closeBtn = currentModal.querySelector('.modal-close');
        const overlay = currentModal.querySelector('.modal-overlay');
        
        [closeBtn, overlay].forEach(element => {
            if (element) {
                element.addEventListener('click', closeSettingsModal);
            }
        });

        // Bookmark folder selection - store value but don't apply until save
        const folderSelect = currentModal.querySelector('#bookmark-folder-select');
        if (folderSelect) {
            // Load current value
            folderSelect.value = Config.getBookmarkFolder();
        }

        // Column management
        const addColumnBtn = currentModal.querySelector('#add-column-btn');
        if (addColumnBtn) {
            addColumnBtn.addEventListener('click', showAddColumnDialog);
        }

        // Tag management
        const addTagBtn = currentModal.querySelector('#add-tag-btn');
        if (addTagBtn) {
            addTagBtn.addEventListener('click', showAddTagDialog);
        }

        // Save settings
        const saveBtn = currentModal.querySelector('#settings-save-btn');
        if (saveBtn) {
            saveBtn.addEventListener('click', async () => {
                try {
                    // Apply bookmark folder change
                    const folderSelect = currentModal.querySelector('#bookmark-folder-select');
                    if (folderSelect) {
                        pendingChanges.bookmarks.selectedFolder = folderSelect.value;
                    }
                    
                    // Apply all pending changes to config
                    await Config.update({
                        bookmarks: pendingChanges.bookmarks,
                        columns: pendingChanges.columns,
                        tags: pendingChanges.tags
                    });
                    
                    // Refresh UI components
                    Bookmarks.refreshBookmarks();
                    Board.refreshBoard();
                    
                    UI.toast('Settings saved successfully');
                    closeSettingsModal();
                } catch (error) {
                    console.error('Error saving settings:', error);
                    UI.toast('Error saving settings');
                }
            });
        }

        // Reset settings
        const resetBtn = currentModal.querySelector('#settings-reset-btn');
        if (resetBtn) {
            resetBtn.addEventListener('click', async () => {
                if (confirm('Are you sure you want to reset all settings to default?')) {
                    await Config.reset();
                    UI.toast('Settings reset to default');
                    closeSettingsModal();
                }
            });
        }

        // Column actions
        currentModal.addEventListener('click', (e) => {
            if (e.target.classList.contains('edit-column-btn')) {
                const columnName = e.target.dataset.column;
                console.log('Edit column button clicked for:', columnName);
                showEditColumnDialog(columnName);
            } else if (e.target.classList.contains('delete-column-btn')) {
                const columnName = e.target.dataset.column;
                showDeleteColumnDialog(columnName);
            } else if (e.target.classList.contains('edit-tag-btn')) {
                const tagName = e.target.dataset.tag;
                showEditTagDialog(tagName);
            } else if (e.target.classList.contains('delete-tag-btn')) {
                const tagName = e.target.dataset.tag;
                showDeleteTagDialog(tagName);
            }
        });

        // Column drag and drop for reordering
        setupColumnDragAndDrop();
    }

    // Show add column dialog
    function showAddColumnDialog() {
        showColumnEditDialog();
    }

    // Show edit column dialog
    function showEditColumnDialog(columnName) {
        console.log('showEditColumnDialog called with:', columnName);
        const columns = Config.getColumns();
        console.log('Available columns:', columns);
        const columnConfig = columns.find(col => col.name === columnName);
        console.log('Found column config:', columnConfig);
        if (columnConfig) {
            showColumnEditDialog(columnName, columnConfig.color);
        } else {
            console.error('Column not found:', columnName);
            UI.toast('Column not found');
        }
    }

    // Show column edit dialog
    function showColumnEditDialog(existingName = '', existingColor = '#3498db') {
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        overlay.style.zIndex = '10001';
        
        const modal = document.createElement('div');
        modal.className = 'edit-modal';
        modal.innerHTML = `
            <h3>${existingName ? 'Edit Column' : 'Add New Column'}</h3>
            <form class="edit-form">
                <label>
                    Column Name
                    <input type="text" id="column-name" value="${existingName}" required>
                </label>
                <label>
                    Color
                    <input type="color" id="column-color" value="${existingColor}">
                </label>
                <div class="edit-form-actions">
                    <button type="button" class="btn btn-secondary" id="cancel-column">Cancel</button>
                    <button type="submit" class="btn btn-primary">${existingName ? 'Update' : 'Create'}</button>
                </div>
            </form>
        `;
        
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        
        // Event listeners
        const form = modal.querySelector('.edit-form');
        const cancelBtn = modal.querySelector('#cancel-column');
        
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = modal.querySelector('#column-name').value.trim();
            const color = modal.querySelector('#column-color').value;
            
            if (!name) {
                UI.toast('Please enter a column name');
                return;
            }
            
            try {
                if (existingName) {
                    // Update in pending changes
                    const index = pendingChanges.columns.findIndex(col => col.name === existingName);
                    if (index !== -1) {
                        pendingChanges.columns[index] = { name, color, enabled: true };
                    }
                    UI.toast('Column updated (pending save)');
                } else {
                    // Add to pending changes
                    pendingChanges.columns.push({ name, color, enabled: true });
                    UI.toast('Column created (pending save)');
                }
                
                document.body.removeChild(overlay);
                await populateColumns();
            } catch (error) {
                console.error('Error saving column:', error);
                UI.toast('Error saving column');
            }
        });
        
        cancelBtn.addEventListener('click', () => {
            document.body.removeChild(overlay);
        });
        
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                document.body.removeChild(overlay);
            }
        });
    }

    // Show delete column dialog
    function showDeleteColumnDialog(columnName) {
        if (confirm(`Are you sure you want to delete the "${columnName}" column? This will also delete all tasks in this column.`)) {
            try {
                // Remove from pending changes
                pendingChanges.columns = pendingChanges.columns.filter(col => col.name !== columnName);
                UI.toast('Column deleted (pending save)');
                populateColumns();
            } catch (error) {
                console.error('Error deleting column:', error);
                UI.toast('Error deleting column');
            }
        }
    }

    // Show add tag dialog
    function showAddTagDialog() {
        showTagEditDialog();
    }

    // Show edit tag dialog
    function showEditTagDialog(tagName) {
        const tags = pendingChanges.tags;
        const tagConfig = tags.find(tag => tag.name === tagName);
        if (tagConfig) {
            showTagEditDialog(tagName, tagConfig.color);
        } else {
            console.error('Tag not found:', tagName);
            UI.toast('Tag not found');
        }
    }

    // Convert color name to hex value for color input
    function getColorValue(colorName) {
        const colorMap = {
            'red': '#e74c3c',
            'orange': '#f39c12',
            'yellow': '#f1c40f',
            'green': '#27ae60',
            'blue': '#3498db',
            'purple': '#9b59b6',
            'pink': '#e91e63',
            'grey': '#95a5a6',
            'teal': '#1abc9c'
        };
        return colorMap[colorName] || '#3498db'; // Default to blue if not found
    }

    // Convert hex value to color name
    function getColorName(hexValue) {
        const colorMap = {
            '#e74c3c': 'red',
            '#f39c12': 'orange',
            '#f1c40f': 'yellow',
            '#27ae60': 'green',
            '#3498db': 'blue',
            '#9b59b6': 'purple',
            '#e91e63': 'pink',
            '#95a5a6': 'grey',
            '#1abc9c': 'teal'
        };
        return colorMap[hexValue.toLowerCase()] || 'blue'; // Default to blue if not found
    }

    // Show tag edit dialog
    function showTagEditDialog(existingName = '', existingColor = 'blue') {
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay';
        overlay.style.zIndex = '10001';
        
        const modal = document.createElement('div');
        modal.className = 'edit-modal';
        modal.innerHTML = `
            <h3>${existingName ? 'Edit Tag' : 'Add New Tag'}</h3>
            <form class="edit-form">
                <label>
                    Tag Name
                    <input type="text" id="tag-name" value="${existingName}" required>
                </label>
                <label>
                    Color
                    <input type="color" id="tag-color" value="${getColorValue(existingColor)}">
                </label>
                <div class="edit-form-actions">
                    <button type="button" class="btn btn-secondary" id="cancel-tag">Cancel</button>
                    <button type="submit" class="btn btn-primary">${existingName ? 'Update' : 'Create'}</button>
                </div>
            </form>
        `;
        
        overlay.appendChild(modal);
        document.body.appendChild(overlay);
        
        // Event listeners
        const form = modal.querySelector('.edit-form');
        const cancelBtn = modal.querySelector('#cancel-tag');
        
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = modal.querySelector('#tag-name').value.trim();
            const hexColor = modal.querySelector('#tag-color').value;
            const color = getColorName(hexColor); // Convert hex to color name
            
            if (!name) {
                UI.toast('Please enter a tag name');
                return;
            }
            
            try {
                if (existingName) {
                    // Update in pending changes
                    const index = pendingChanges.tags.findIndex(tag => tag.name === existingName);
                    if (index !== -1) {
                        pendingChanges.tags[index] = { name, color, enabled: true };
                    }
                    UI.toast('Tag updated (pending save)');
                } else {
                    // Add to pending changes
                    pendingChanges.tags.push({ name, color, enabled: true });
                    UI.toast('Tag created (pending save)');
                }
                
                document.body.removeChild(overlay);
                await populateTags();
            } catch (error) {
                console.error('Error saving tag:', error);
                UI.toast('Error saving tag');
            }
        });
        
        cancelBtn.addEventListener('click', () => {
            document.body.removeChild(overlay);
        });
        
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                document.body.removeChild(overlay);
            }
        });
    }

    // Show delete tag dialog
    function showDeleteTagDialog(tagName) {
        if (confirm(`Are you sure you want to delete the "${tagName}" tag? This will remove the tag from all tasks.`)) {
            try {
                // Remove from pending changes
                pendingChanges.tags = pendingChanges.tags.filter(tag => tag.name !== tagName);
                UI.toast('Tag deleted (pending save)');
                populateTags();
            } catch (error) {
                console.error('Error deleting tag:', error);
                UI.toast('Error deleting tag');
            }
        }
    }

    // Close settings modal
    function closeSettingsModal() {
        const modalRoot = document.getElementById('modal-root');
        modalRoot.innerHTML = '';
        modalRoot.setAttribute('aria-hidden', 'true');
        currentModal = null;
    }

    // Setup column drag and drop for reordering
    function setupColumnDragAndDrop() {
        const columnList = document.getElementById('column-list');
        if (!columnList) return;

        let draggedElement = null;

        columnList.addEventListener('dragstart', (e) => {
            if (e.target.classList.contains('column-item')) {
                draggedElement = e.target;
                e.target.style.opacity = '0.5';
            }
        });

        columnList.addEventListener('dragend', (e) => {
            if (e.target.classList.contains('column-item')) {
                e.target.style.opacity = '1';
                draggedElement = null;
            }
        });

        columnList.addEventListener('dragover', (e) => {
            e.preventDefault();
            const afterElement = getDragAfterElement(columnList, e.clientY);
            if (draggedElement) {
                if (afterElement == null) {
                    columnList.appendChild(draggedElement);
                } else {
                    columnList.insertBefore(draggedElement, afterElement);
                }
            }
        });

        columnList.addEventListener('drop', async (e) => {
            e.preventDefault();
            if (draggedElement) {
                const newIndex = Array.from(columnList.children).indexOf(draggedElement);
                const oldIndex = parseInt(draggedElement.dataset.index);
                
                if (newIndex !== oldIndex) {
                    // Reorder in pending changes
                    const item = pendingChanges.columns.splice(oldIndex, 1)[0];
                    pendingChanges.columns.splice(newIndex, 0, item);
                    // Update dataset indices
                    Array.from(columnList.children).forEach((child, index) => {
                        child.dataset.index = index;
                    });
                }
            }
        });
    }

    function getDragAfterElement(container, y) {
        const draggableElements = [...container.querySelectorAll('.column-item:not(.dragging)')];
        
        return draggableElements.reduce((closest, child) => {
            const box = child.getBoundingClientRect();
            const offset = y - box.top - box.height / 2;
            
            if (offset < 0 && offset > closest.offset) {
                return { offset: offset, element: child };
            } else {
                return closest;
            }
        }, { offset: Number.NEGATIVE_INFINITY }).element;
    }

    // Handle config changes
    function handleConfigChange(event) {
        // This will be called when config changes
        // We can trigger UI updates here if needed
        console.log('Config changed:', event.detail);
    }

    return {
        init,
        openSettingsModal
    };
})();
