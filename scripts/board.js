// board.js — render four cards, drag-and-drop, keyboard accessible DnD fallback, color customization, bulk actions
// Exports Board.init(rootEl)

import { Storage } from './storage.js';
import { Tasks } from './tasks.js';
import { UI } from './ui.js';
import { Dates } from './dates.js';
import { Config } from './config.js';

export const Board = (function () {
    let container;
    let state;

    // Get cards from config
    function getCards() {
        const columns = Config.getColumns();
        return columns.filter(col => col.enabled).map(col => col.name);
    }
    let draggedTask = null; // Store the currently dragged task

    function cardBodyEl(card) {
        if (!container) return null;
        let body = container.querySelector(`[data-card-body="${card}"]`);
        if (!body) {
            // Create the column if it doesn't exist
            createColumnElement(card);
            body = container.querySelector(`[data-card-body="${card}"]`);
        }
        return body;
    }

    async function createInitialColumns() {
        // Small delay to ensure Config is fully initialized
        await new Promise(resolve => setTimeout(resolve, 10));
        
        const columns = Config.getColumns();
        if (!columns || columns.length === 0) {
            console.warn('No columns found in config');
            return;
        }
        columns.forEach(column => {
            createColumnElement(column.name);
        });
    }

    function createColumnElement(cardName) {
        if (!container) {
            console.warn('Container not found');
            return;
        }
        // The container IS the board-list (it has class "board board-list")
        const boardList = container;

        // Check if column already exists to prevent duplicates
        const existingColumn = boardList.querySelector(`[data-card="${cardName}"]`);
        if (existingColumn) {
            console.log(`Column "${cardName}" already exists, skipping creation`);
            return;
        }

        const li = document.createElement('li');
        li.innerHTML = `
            <div class="card-col" data-card="${cardName}" role="region" aria-labelledby="hdr-${cardName.toLowerCase().replace(/\s+/g, '')}" tabindex="0">
                <div class="card-header" id="hdr-${cardName.toLowerCase().replace(/\s+/g, '')}">
                    <span class="card-title">${cardName} <span class="card-count" data-for="${cardName}" style="display: none;">0</span></span>
                    <button class="add-task-btn" data-card="${cardName}" title="Add new task">+</button>
                </div>
                <div class="card-body" data-card-body="${cardName}" aria-live="polite"></div>
            </div>
        `;
        boardList.appendChild(li);

        // Add task button will be wired up in the render function

        // Apply column color
        const col = li.querySelector('.card-col');
        if (col) {
            const columnColor = getColumnColor(cardName);
            col.style.background = columnColor;
            const header = col.querySelector('.card-header');
            if (header) {
                header.style.background = columnColor;
            }
        }
    }

    async function init(root) {
        container = root;
        await Storage.init();
        state = await Storage.get();
        // apply initial colors
        applyPaneColors(state.settings);
        // Create initial columns from config
        await createInitialColumns();
        render();
        // watch for storage changes
        chrome.storage.onChanged.addListener((changes, area) => {
            if (area === 'sync') {
                render(); // full re-render on any change simplifies sync
            }
        });
        // Add task buttons are wired in the render function
        // wire color pickers
        const leftInp = document.getElementById('left-pane-color');
        const rightInp = document.getElementById('right-pane-color');
        if (leftInp) {
        leftInp.value = state.settings.leftPaneColor;
        leftInp.addEventListener('input', (e) => applyLeftColor(e.target.value));
        }
        if (rightInp) {
        rightInp.value = state.settings.rightPaneColor;
        rightInp.addEventListener('input', (e) => applyRightColor(e.target.value));
        }
    }

    function applyPaneColors(settings) {
        document.documentElement.style.setProperty('--left-pane-bg', settings.leftPaneColor);
        document.documentElement.style.setProperty('--right-pane-bg', settings.rightPaneColor);
        // set per-card backgrounds using config
        getCards().forEach(c => {
            const col = container.querySelector(`.card-col[data-card="${c}"]`);
            if (col) {
                const columnColor = getColumnColor(c);
                col.style.background = columnColor;
                // Also update the header color
                const header = col.querySelector('.card-header');
                if (header) {
                    header.style.background = columnColor;
                }
            }
        });
    }

    async function applyLeftColor(hex) {
        const s = await Storage.get();
        s.settings.leftPaneColor = hex;
        await Storage.set(s);
        applyPaneColors(s.settings);
    }
    async function applyRightColor(hex) {
        const s = await Storage.get();
        s.settings.rightPaneColor = hex;
        await Storage.set(s);
        applyPaneColors(s.settings);
    }

    async function render() {
        const s = await Storage.get();
        state = s;
        applyPaneColors(s.settings);
        // Apply column colors from config
        getCards().forEach(c => {
            const col = container.querySelector(`.card-col[data-card="${c}"]`);
            if (col) {
                const columnColor = getColumnColor(c);
                col.style.background = columnColor;
                const header = col.querySelector('.card-header');
                if (header) {
                    header.style.background = columnColor;
                }
            }
        });
        // Clear bodies
        getCards().forEach(card => {
            const body = cardBodyEl(card);
            if (body) {
            body.innerHTML = '';
            }
        });
        // Render tasks grouped by card
        const tasks = s.tasks || [];
        const counts = {};
        getCards().forEach(c => counts[c] = 0);
        tasks.forEach(task => {
            const cardName = task.card || getCards()[0] || 'Later';
            const targetBody = cardBodyEl(cardName);
            if (!targetBody) return;
            const item = createTaskElement(task);
            targetBody.appendChild(item);
            counts[cardName]++;
        });
        // Update counts
        getCards().forEach(c => {
            const el = container.querySelector(`.card-count[data-for="${c}"]`);
            if (el) {
                const count = counts[c] || 0;
                if (count > 0) {
                    el.textContent = `(${count})`;
                    el.style.display = 'inline';
                } else {
                    el.style.display = 'none';
                }
            }
        });
        // Wire add task buttons (remove existing listeners first to prevent duplicates)
        container.querySelectorAll('.add-task-btn').forEach(btn => {
            // Clone the button to remove all event listeners
            const newBtn = btn.cloneNode(true);
            btn.parentNode.replaceChild(newBtn, btn);
            
            // Add fresh event listener
            newBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                const card = e.currentTarget.dataset.card;
                openNewTaskModal(card);
            });
        });
    }

    function createTaskElement(task) {
        const tpl = document.getElementById('task-template');
        const node = tpl.content.firstElementChild.cloneNode(true);
        node.dataset.taskId = task.id;
        node.setAttribute('data-status', task.status || 'todo');
        node.querySelector('.task-title').textContent = task.title;
        node.querySelector('.task-desc').textContent = task.description || '';
        
        // Populate task status
        const statusEl = node.querySelector('.task-status');
        statusEl.innerHTML = `<img src="${getStatusImage(task.status)}" alt="${task.status}">`;
        statusEl.title = `Status: ${task.status}`;
        statusEl.setAttribute('data-status', task.status);
        
        // Populate task dates in metadata section
        const dueEl = node.querySelector('.task-due');
        const startedEl = node.querySelector('.task-started');
        
        // Populate due date in metadata section
        if (task.dueDate) {
            dueEl.textContent = `📅 ${formatDueDate(task.dueDate)}`;
        } else {
            dueEl.textContent = '📅';
        }
        
        // Populate started date
        if (task.started) {
            startedEl.textContent = `${formatDate(task.started)}`;
        } else {
            startedEl.textContent = '';
        }
        
        const tagsContainer = node.querySelector('.task-tags');
        const taskTags = task.tags || [];
        
        if (taskTags.length > 0) {
            // Show tags container and populate with tags
            tagsContainer.style.display = 'block';
            taskTags.forEach(tag => {
            const chip = document.createElement('span');
            chip.className = 'tag';
                
                // Handle both string and object tag formats
                if (typeof tag === 'string') {
            chip.textContent = tag;
                    chip.setAttribute('data-color', 'blue');
                } else {
                    chip.textContent = tag.name || tag;
                    chip.setAttribute('data-color', tag.color || 'blue');
                }
                
            tagsContainer.appendChild(chip);
        });
        } else {
            // Hide tags container when no tags
            tagsContainer.style.display = 'none';
        }

        // status toggle display
        const statusBtn = node.querySelector('.task-status');
        statusBtn.addEventListener('click', async (e) => {
            e.stopPropagation(); // Prevent opening the edit popup
            
            const next = await Tasks.toggleStatus(task.id);
            statusBtn.innerHTML = `<img src="${getStatusImage(next)}" alt="${next}">`;
            statusBtn.title = `Status: ${next}`;
            statusBtn.setAttribute('data-status', next);
            node.setAttribute('data-status', next);
            
            // Update start date if task moved to in-progress
            if (next === 'in-progress' && !task.started) {
                const startedEl = node.querySelector('.task-started');
                startedEl.textContent = formatDate(new Date().toISOString());
            }
        });

        // Click to open task details modal
        node.addEventListener('click', (e) => {
            // Don't open modal if clicking on status toggle
            if (e.target.classList.contains('task-status')) return;
            openTaskDetailsModal(task);
        });

        // Drag and drop
        node.draggable = true;
        node.addEventListener('dragstart', (ev) => {
            ev.dataTransfer.setData('text/plain', JSON.stringify({ id: task.id, from: task.card }));
            ev.dataTransfer.effectAllowed = 'move';
            node.setAttribute('aria-grabbed', 'true');
            
            // Store the dragged task for preview creation
            draggedTask = task;
            
            // Create a custom drag image for better visual feedback
            const dragImage = node.cloneNode(true);
            const rect = node.getBoundingClientRect();
            
            // Position the drag image off-screen but maintain its size
            dragImage.style.position = 'absolute';
            dragImage.style.top = '-9999px';
            dragImage.style.left = '-9999px';
            dragImage.style.width = rect.width + 'px';
            dragImage.style.height = rect.height + 'px';
            dragImage.style.transform = 'rotate(3deg)';
            dragImage.style.opacity = '0.9';
            dragImage.style.boxShadow = '0 8px 25px rgba(0,0,0,0.3)';
            dragImage.style.zIndex = '9999';
            
            document.body.appendChild(dragImage);
            
            // Set drag image with proper offset to center it on cursor
            const offsetX = rect.width / 2;
            const offsetY = rect.height / 2;
            ev.dataTransfer.setDragImage(dragImage, offsetX, offsetY);
            
            // Clean up the temporary drag image after a short delay
            setTimeout(() => {
                if (document.body.contains(dragImage)) {
                    document.body.removeChild(dragImage);
                }
            }, 0);
            
            // Add smooth drag start animation
            requestAnimationFrame(() => {
                node.style.transform = 'scale(0.98) rotate(2deg)';
                node.style.transition = 'all 0.2s ease-out';
            });
        });
        
        node.addEventListener('dragend', (ev) => {
            node.setAttribute('aria-grabbed', 'false');
            node.style.transform = '';
            node.style.transition = 'all 0.3s ease-out';
            
            // Clear the dragged task
            draggedTask = null;
            
            // Remove all drop indicators
            document.querySelectorAll('.task-preview').forEach(indicator => {
                indicator.remove();
            });
            
            // Reset all card bodies
            document.querySelectorAll('.card-body').forEach(body => {
                body.classList.remove('drop-over');
            });
        });

        // Keyboard DnD: Space to pick up, arrows & Enter to drop to next/prev card
        node.addEventListener('keydown', async (e) => {
            if (e.code === 'Space') {
                e.preventDefault();
                node.classList.toggle('dragging');
                node.setAttribute('aria-grabbed', node.classList.contains('dragging') ? 'true' : 'false');
            } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                // move between cards
                const cards = getCards();
                const idx = cards.indexOf(task.card);
                let nextIdx = idx;
                if (e.key === 'ArrowRight') nextIdx = Math.min(cards.length - 1, idx + 1);
                else nextIdx = Math.max(0, idx - 1);
                if (nextIdx !== idx) {
                    if (nextIdx < cards.length) {
                        await Storage.updateTaskById(task.id, { card: cards[nextIdx], updatedAt: new Date().toISOString() });
                    }
                }
            }
        });

        // Allow dropping on card bodies
        getCards().forEach(c => {
            const body = cardBodyEl(c);
            if (!body) {
                console.warn(`Could not find or create body for card: ${c}`);
                return;
            }
            
            body.addEventListener('dragover', (ev) => {
                ev.preventDefault();
                ev.dataTransfer.dropEffect = 'move';
                
                // Add drop-over class for visual feedback
                body.classList.add('drop-over');
                
                // Add task preview if not already present
                if (!body.querySelector('.task-preview')) {
                    if (draggedTask) {
                        const preview = createTaskPreview(draggedTask);
                        preview.className = 'task-preview';
                        body.appendChild(preview);
                    } else {
                        // Fallback to generic preview
                        const preview = createGenericTaskPreview();
                        preview.className = 'task-preview';
                        body.appendChild(preview);
                    }
                }
            });
            
            body.addEventListener('dragleave', (ev) => {
                // Only remove if we're actually leaving the body (not moving to a child)
                if (!body.contains(ev.relatedTarget)) {
                    body.classList.remove('drop-over');
                    const indicator = body.querySelector('.task-preview');
                    if (indicator) {
                        indicator.remove();
                    }
                }
            });
            
            body.addEventListener('drop', async (ev) => {
                ev.preventDefault();
                body.classList.remove('drop-over');
                
                // Remove drop indicator
                const indicator = body.querySelector('.task-preview');
                if (indicator) {
                    indicator.remove();
                }
                
                try {
                    const payload = JSON.parse(ev.dataTransfer.getData('text/plain'));
                    if (payload && payload.id) {
                        // Add smooth transition effect
                        body.style.transform = 'scale(1.05)';
                        setTimeout(() => {
                            body.style.transform = '';
                        }, 200);
                        
                        await Storage.updateTaskById(payload.id, { card: c, updatedAt: new Date().toISOString() });
                        
                        // Add success animation to the target column
                        body.style.animation = 'successDrop 0.4s ease-out';
                        setTimeout(() => {
                            body.style.animation = '';
                        }, 400);
                        
                        // Rerender will happen via storage.onChanged
                    }
                } catch (err) {
                    console.error('drop parse err', err);
                }
            });
        });

        return node;
    }


    function showCardMenu(card, btn) {
        // Minimal floating menu using prompt for simplicity
        const action = prompt(`Card: ${card}\nActions:\n1 - Mark all as done\n2 - Clear done\n3 - Export JSON\nChoose 1,2,3:`);
        if (!action) return;
        if (action === '1') {
            // mark all as done in that card
            Storage.update(s => {
                s.tasks = (s.tasks || []).map(t => t.card === card ? { ...t, status: 'done', updatedAt: new Date().toISOString() } : t);
                return s;
            });
            UI.toast(`Marked all as done in ${card}`);
        } else if (action === '2') {
            Storage.update(s => {
                s.tasks = (s.tasks || []).filter(t => !(t.card === card && t.status === 'done'));
                return s;
            });
            UI.toast(`Cleared done in ${card}`);
        } else if (action === '3') {
            // Export: copy JSON to clipboard
            Storage.get().then(s => {
                const json = JSON.stringify((s.tasks || []).filter(t => t.card === card), null, 2);
                navigator.clipboard.writeText(json).then(() => UI.toast('Exported JSON to clipboard'));
            });
        }
    }

    function openNewTaskModal(preselectedCard = null) {
        // Create modal using the same template as edit modal
        const template = document.getElementById('task-details-modal-template');
        const modal = template.content.firstElementChild.cloneNode(true);
        
        // Populate column dropdown with available columns
        const columnSelectDropdown = modal.querySelector('#modal-column-select');
        columnSelectDropdown.innerHTML = '';
        getCards().forEach(cardName => {
            const option = document.createElement('option');
            option.value = cardName;
            option.textContent = cardName;
            columnSelectDropdown.appendChild(option);
        });
        
        // Set up the modal for creating a new task
        const defaultCard = preselectedCard || getCards()[0] || 'Today';
        columnSelectDropdown.value = defaultCard;
        columnSelectDropdown.style.background = getColumnColor(defaultCard);
        modal.querySelector('#modal-status-select').value = 'todo';
        modal.querySelector('#modal-status-select').style.background = getStatusColor('todo');
        modal.querySelector('#modal-task-title').value = '';
        modal.querySelector('#modal-task-desc').value = '';
        modal.querySelector('#modal-due-date').value = '';
        modal.querySelector('#modal-started-date').value = '';
        
        // Set created date to today
        const createdEl = modal.querySelector('#modal-created-date');
        if (createdEl) {
            createdEl.textContent = new Date().toISOString().split('T')[0];
        }
        
        // Clear tags
        const tagsContainer = modal.querySelector('#modal-task-tags');
        const addButton = tagsContainer.querySelector('.add-tag-btn');
        tagsContainer.innerHTML = '';
        tagsContainer.appendChild(addButton);
        
        // Store original data for change detection
        const originalData = {
            title: '',
            description: '',
            status: 'todo',
            card: preselectedCard || 'Today',
            created: new Date().toISOString().split('T')[0],
            dueDate: '',
            started: '',
            tags: []
        };
        
        // Change detection function
        const checkForChanges = () => {
            const title = modal.querySelector('#modal-task-title').value.trim();
            const description = modal.querySelector('#modal-task-desc').value.trim();
            const status = modal.querySelector('#modal-status-select').value;
            const card = modal.querySelector('#modal-column-select').value;
            const dueDate = modal.querySelector('#modal-due-date').value;
            const started = modal.querySelector('#modal-started-date').value;
            const tags = getCurrentTags(modal);
            
            let hasChanges = false;
            if (title !== originalData.title) hasChanges = true;
            if (description !== originalData.description) hasChanges = true;
            if (status !== originalData.status) hasChanges = true;
            if (card !== originalData.card) hasChanges = true;
            if (dueDate !== originalData.dueDate) hasChanges = true;
            if (started !== originalData.started) hasChanges = true;
            if (JSON.stringify(tags) !== JSON.stringify(originalData.tags)) hasChanges = true;
            
            const saveBtn = modal.querySelector('#modal-save-btn');
            if (saveBtn) {
                saveBtn.disabled = !hasChanges || !title.trim();
            }
        };
        
        // Add change listeners
        const titleInput = modal.querySelector('#modal-task-title');
        const descInput = modal.querySelector('#modal-task-desc');
        const statusSelect = modal.querySelector('#modal-status-select');
        const columnSelect = modal.querySelector('#modal-column-select');
        const dueDateInput = modal.querySelector('#modal-due-date');
        const startedInput = modal.querySelector('#modal-started-date');
        
        if (titleInput) titleInput.addEventListener('input', checkForChanges);
        if (descInput) descInput.addEventListener('input', checkForChanges);
        if (statusSelect) {
            statusSelect.addEventListener('change', (e) => {
                e.target.setAttribute('data-status', e.target.value);
                e.target.style.background = getStatusColor(e.target.value);
                checkForChanges();
            });
        }
        if (columnSelect) {
            columnSelect.addEventListener('change', (e) => {
                e.target.style.background = getColumnColor(e.target.value);
                checkForChanges();
            });
        }
        if (dueDateInput) {
            dueDateInput.addEventListener('change', checkForChanges);
            dueDateInput.addEventListener('input', validateDateFormat);
            dueDateInput.addEventListener('blur', formatDateOnBlur);
        }
        if (startedInput) {
            startedInput.addEventListener('change', checkForChanges);
            startedInput.addEventListener('input', validateDateFormat);
            startedInput.addEventListener('blur', formatDateOnBlur);
        }
        
        // Initial check to set correct button state
        checkForChanges();
        
        // Save button
        const saveBtn = modal.querySelector('#modal-save-btn');
        if (saveBtn) {
            saveBtn.textContent = 'Create Task';
            saveBtn.addEventListener('click', async () => {
                const title = modal.querySelector('#modal-task-title').value.trim();
                const description = modal.querySelector('#modal-task-desc').value.trim();
                const status = modal.querySelector('#modal-status-select').value;
                const card = modal.querySelector('#modal-column-select').value;
                const dueDate = modal.querySelector('#modal-due-date').value;
                const started = modal.querySelector('#modal-started-date').value;
                const tags = getCurrentTags(modal);
                
                if (!title) {
                    UI.toast('Please enter a task title');
                    return;
                }
                
                await Tasks.createTask({
                    title,
                    description,
                    status,
                    card,
                    dueDate: dueDate ? new Date(dueDate).toISOString() : null,
                    started: started ? new Date(started).toISOString() : null,
                    tags: tags.map(tag => ({ name: tag.name, color: tag.color }))
                });
                
                UI.toast('Task created');
                closeModal();
            });
        }
        
        // Delete button - hide it for new tasks
        const deleteBtn = modal.querySelector('#modal-delete-btn');
        if (deleteBtn) {
            deleteBtn.style.display = 'none';
        }
        
        // Add tag button
        const addTagBtn = modal.querySelector('#modal-add-tag-btn');
        if (addTagBtn) {
            addTagBtn.addEventListener('click', () => {
                showAddTagDialog(modal, checkForChanges);
            });
        }
        
        // Close button
        const closeBtn = modal.querySelector('.modal-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', closeModal);
        }
        
        // Close on overlay click
        const overlay = modal.querySelector('.modal-overlay');
        if (overlay) {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) {
                    closeModal();
            }
        });
    }

        // Close on Escape key
        const handleEsc = (e) => {
            if (e.key === 'Escape') {
                closeModal();
            }
        };
        document.addEventListener('keydown', handleEsc);
        
        // Add modal to DOM
        const modalRoot = document.getElementById('modal-root');
        modalRoot.setAttribute('aria-hidden', 'false');
        modalRoot.appendChild(modal);
        
        // Focus on title input
        if (titleInput) {
            titleInput.focus();
        }
        
        // Cleanup function
        function closeModal() {
            document.removeEventListener('keydown', handleEsc);
            if (modalRoot.contains(modal)) {
                modalRoot.removeChild(modal);
            }
            modalRoot.setAttribute('aria-hidden', 'true');
        }
    }


    function escapeHtml(s) {
        if (!s) return '';
        return s.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    }

    function createTaskPreview(task) {
        const preview = document.createElement('div');
        preview.setAttribute('data-status', task.status || 'todo');
        preview.innerHTML = `
            <div class="task-header">
                <div class="task-status" data-status="${task.status || 'todo'}">
                    <img src="${getStatusImage(task.status || 'todo')}" alt="${task.status || 'todo'}">
                </div>
                <div class="task-title">${escapeHtml(task.title)}</div>
            </div>
            <div class="task-content">
                <div class="task-desc">${escapeHtml(task.description || '')}</div>
                ${(task.tags || []).length > 0 ? `
                    <div class="task-tags">
                        ${(task.tags || []).map(tag => {
                            const tagName = typeof tag === 'string' ? tag : tag.name;
                            const tagColor = typeof tag === 'string' ? 'blue' : tag.color;
                            return `<span class="tag" data-color="${tagColor}">${escapeHtml(tagName)}</span>`;
                        }).join('')}
                    </div>
                ` : ''}
            </div>
            <div class="task-metadata">
                <div class="task-due">${task.dueDate ? `📅 ${formatDueDate(task.dueDate)}` : '📅'}</div>
                <div class="task-started">${task.started ? `${formatDate(task.started)}` : ''}</div>
            </div>
        `;
        return preview;
    }

    function createGenericTaskPreview() {
        const preview = document.createElement('div');
        preview.setAttribute('data-status', 'todo');
        preview.innerHTML = `
            <div class="task-header">
                <div class="task-status" data-status="todo">
                    <img src="${getStatusImage('todo')}" alt="todo">
                </div>
                <div class="task-title">Task Preview</div>
            </div>
            <div class="task-content">
                <div class="task-desc">Drop here to move task</div>
                <div class="task-tags">
                    <span class="tag" data-color="blue">preview</span>
                </div>
            </div>
            <div class="task-metadata">
                <div class="task-due">📅</div>
                <div class="task-started"></div>
            </div>
        `;
        return preview;
    }

    function openTaskDetailsModal(task) {
        const modalTemplate = document.getElementById('task-details-modal-template');
        const modal = modalTemplate.content.firstElementChild.cloneNode(true);
        
        // Store original values for change detection
        const originalData = {
            title: task.title || '',
            description: task.description || '',
            status: task.status || 'todo',
            card: task.card || getCards()[0] || 'Later',
            created: task.created || '',
            dueDate: task.dueDate || '',
            started: task.started || '',
            tags: [...(task.tags || [])]
        };
        
        // Populate column dropdown with available columns
        const columnSelect = modal.querySelector('#modal-column-select');
        columnSelect.innerHTML = '';
        getCards().forEach(cardName => {
            const option = document.createElement('option');
            option.value = cardName;
            option.textContent = cardName;
            columnSelect.appendChild(option);
        });
        
        // Populate modal with task data
        columnSelect.value = task.card || getCards()[0] || 'Later';
        // Set initial color based on selected value
        columnSelect.style.background = getColumnColor(task.card || getCards()[0] || 'Later');
        
        modal.querySelector('#modal-status-select').value = task.status || 'todo';
        modal.querySelector('#modal-task-title').value = task.title || '';
        modal.querySelector('#modal-task-desc').value = task.description || '';
        
        // Set date inputs
        if (task.created) {
            const createdEl = modal.querySelector('#modal-created-date');
            if (createdEl) {
                createdEl.textContent = new Date(task.created).toISOString().split('T')[0];
            }
        }
        if (task.dueDate) {
            const dueDateEl = modal.querySelector('#modal-due-date');
            if (dueDateEl) {
                dueDateEl.value = new Date(task.dueDate).toISOString().split('T')[0];
            }
        }
        if (task.started) {
            const startedEl = modal.querySelector('#modal-started-date');
            if (startedEl) {
                startedEl.value = new Date(task.started).toISOString().split('T')[0];
            }
        }
        
        // Check for overdue (yesterday or day before)
        const overdueAlert = modal.querySelector('#modal-overdue-alert');
        if (task.dueDate) {
            const dueDate = new Date(task.dueDate);
            const today = new Date();
            const yesterday = new Date(today);
            yesterday.setDate(today.getDate() - 1);
            const dayBeforeYesterday = new Date(today);
            dayBeforeYesterday.setDate(today.getDate() - 2);
            
            // Check if due date is yesterday or day before yesterday
            if (dueDate.toDateString() === yesterday.toDateString() || 
                dueDate.toDateString() === dayBeforeYesterday.toDateString()) {
                overdueAlert.style.display = 'flex';
            }
        }
        
        // Set status dropdown color
        const statusDropdown = modal.querySelector('#modal-status-select');
        statusDropdown.setAttribute('data-status', task.status || 'todo');
        statusDropdown.style.background = getStatusColor(task.status || 'todo');
        
        // Add modal to DOM
        const modalRoot = document.getElementById('modal-root');
        modalRoot.setAttribute('aria-hidden', 'false');
        modalRoot.appendChild(modal);
        
        // Wire modal events
        const closeModal = () => {
            modal.remove();
            document.getElementById('modal-root').setAttribute('aria-hidden', 'true');
        };
        
        const closeBtn = modal.querySelector('.modal-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', closeModal);
        }
        
        const overlay = modal.querySelector('.modal-overlay');
        if (overlay) {
            overlay.addEventListener('click', (e) => {
                if (e.target === e.currentTarget) closeModal();
            });
        }
        
        // Change detection
        const saveBtn = modal.querySelector('#modal-save-btn');
        const checkForChanges = () => {
            const titleEl = modal.querySelector('#modal-task-title');
            const descEl = modal.querySelector('#modal-task-desc');
            const statusEl = modal.querySelector('#modal-status-select');
            const cardEl = modal.querySelector('#modal-column-select');
            const createdEl = modal.querySelector('#modal-created-date');
            const dueDateEl = modal.querySelector('#modal-due-date');
            const startedEl = modal.querySelector('#modal-started-date');
            
            const title = titleEl ? titleEl.value.trim() : '';
            const description = descEl ? descEl.value.trim() : '';
            const status = statusEl ? statusEl.value : 'todo';
            const card = cardEl ? cardEl.value : 'Later';
            const created = createdEl ? createdEl.textContent : '';
            const dueDate = dueDateEl ? dueDateEl.value : '';
            const started = startedEl ? startedEl.value : '';
            const tags = getCurrentTags(modal);
            
            // Simple comparison without JSON.stringify
            let hasChanges = false;
            
            if (title !== (originalData.title || '')) hasChanges = true;
            if (description !== (originalData.description || '')) hasChanges = true;
            if (status !== (originalData.status || 'todo')) hasChanges = true;
            if (card !== (originalData.card || 'Later')) hasChanges = true;
            
            // Compare dates (created date is not editable, so skip it)
            const originalDueDate = originalData.dueDate ? new Date(originalData.dueDate).toISOString().split('T')[0] : '';
            const originalStarted = originalData.started ? new Date(originalData.started).toISOString().split('T')[0] : '';
            
            if (dueDate !== originalDueDate) hasChanges = true;
            if (started !== originalStarted) hasChanges = true;
            
            // Compare tags
            const originalTags = originalData.tags || [];
            if (tags.length !== originalTags.length) {
                hasChanges = true;
            } else {
                for (let i = 0; i < tags.length; i++) {
                    if (tags[i] !== originalTags[i]) {
                        hasChanges = true;
                        break;
                    }
                }
            }
            
            if (saveBtn) {
                saveBtn.disabled = !hasChanges;
            }
        };
        
        // Convert string tags to tag objects if needed
        const tagObjects = (task.tags || []).map(tag => 
            typeof tag === 'string' ? { name: tag, color: 'blue' } : tag
        );
        
        // Render tags with access to checkForChanges
        renderTags(modal, tagObjects, checkForChanges);
        
        // Add change listeners
        const titleInput = modal.querySelector('#modal-task-title');
        const descInput = modal.querySelector('#modal-task-desc');
        const statusSelect = modal.querySelector('#modal-status-select');
        const dueDateInput = modal.querySelector('#modal-due-date');
        const startedInput = modal.querySelector('#modal-started-date');
        
        if (titleInput) titleInput.addEventListener('input', checkForChanges);
        if (descInput) descInput.addEventListener('input', checkForChanges);
        if (statusSelect) {
            statusSelect.addEventListener('change', (e) => {
                e.target.setAttribute('data-status', e.target.value);
                e.target.style.background = getStatusColor(e.target.value);
                checkForChanges();
            });
        }
        if (columnSelect) {
            columnSelect.addEventListener('change', (e) => {
                e.target.style.background = getColumnColor(e.target.value);
                checkForChanges();
            });
        }
        if (dueDateInput) {
            dueDateInput.addEventListener('change', checkForChanges);
            dueDateInput.addEventListener('input', validateDateFormat);
            dueDateInput.addEventListener('blur', formatDateOnBlur);
        }
        if (startedInput) {
            startedInput.addEventListener('change', checkForChanges);
            startedInput.addEventListener('input', validateDateFormat);
            startedInput.addEventListener('blur', formatDateOnBlur);
        }
        
        // Initial check to set correct button state
        checkForChanges();
        
        // Save button
        if (saveBtn) {
            saveBtn.addEventListener('click', async () => {
            const title = modal.querySelector('#modal-task-title').value.trim();
            const description = modal.querySelector('#modal-task-desc').value.trim();
            const status = modal.querySelector('#modal-status-select').value;
            const card = modal.querySelector('#modal-column-select').value;
            const dueDate = modal.querySelector('#modal-due-date').value;
            const started = modal.querySelector('#modal-started-date').value;
            const tags = getCurrentTags(modal);
            
            // Update task (created date is not editable, so keep original)
            await Tasks.editTask(task.id, {
                title: title || 'Untitled Task',
                description: description,
                status: status,
                card: card,
                dueDate: dueDate ? new Date(dueDate).toISOString() : null,
                started: started ? new Date(started).toISOString() : task.started,
                tags: tags.map(tag => ({ name: tag.name, color: tag.color }))
            });
            
            closeModal();
            render(); // Refresh the board
            });
        }
        
        // Delete button
        const deleteBtn = modal.querySelector('#modal-delete-btn');
        if (deleteBtn) {
            deleteBtn.addEventListener('click', async () => {
            const confirmed = await UI.confirmModal('Delete', `Delete "${task.title}"?`);
            if (!confirmed) return;
            const undo = await Tasks.deleteTask(task.id);
            if (undo) {
                UI.toast('Task deleted — Undo available for 5s');
            }
            closeModal();
            });
        }
        
        // Add tag button
        const addTagBtn = modal.querySelector('#modal-add-tag-btn');
        if (addTagBtn) {
            addTagBtn.addEventListener('click', () => {
                showAddTagDialog(modal, checkForChanges);
            });
        }
        
        // Focus management
        if (closeBtn) {
            closeBtn.focus();
        }
        
        // ESC key to close
        const handleEsc = (e) => {
            if (e.key === 'Escape') {
                closeModal();
                document.removeEventListener('keydown', handleEsc);
            }
        };
        document.addEventListener('keydown', handleEsc);
    }
    
    function renderTags(modal, tags, checkForChanges) {
        const tagsContainer = modal.querySelector('#modal-task-tags');
        const addButton = tagsContainer.querySelector('.add-tag-btn');
        
        // Clear existing tags but keep the add button
        const existingTags = tagsContainer.querySelectorAll('.tag');
        existingTags.forEach(tag => tag.remove());
        
        // Add new tags
        tags.forEach(tagData => {
            const tagName = typeof tagData === 'string' ? tagData : tagData.name;
            const tagColor = typeof tagData === 'object' ? tagData.color : 'blue';
            
            const tagElement = document.createElement('div');
            tagElement.className = 'tag';
            tagElement.setAttribute('data-color', tagColor);
            tagElement.innerHTML = `
                <span>${tagName}</span>
                <button class="tag-remove" data-tag="${tagName}">×</button>
            `;
            
            // Add remove listener
            const removeBtn = tagElement.querySelector('.tag-remove');
            removeBtn.addEventListener('click', (e) => {
                const tagToRemove = e.target.getAttribute('data-tag');
                const currentTags = getCurrentTags(modal);
                const updatedTags = currentTags.filter(t => t.name !== tagToRemove);
                renderTags(modal, updatedTags, checkForChanges);
                
                // Trigger change detection
                if (checkForChanges) {
                    checkForChanges();
                }
            });
            
            tagsContainer.insertBefore(tagElement, addButton);
        });
    }
    
    function getCurrentTags(modal) {
        const tagsContainer = modal.querySelector('#modal-task-tags');
        return Array.from(tagsContainer.querySelectorAll('.tag')).map(tag => ({
            name: tag.querySelector('span').textContent,
            color: tag.getAttribute('data-color') || 'blue'
        }));
    }



    async function showAddTagDialog(modal, checkForChanges) {
        // Get all available tags from config
        const configTags = Config.getTags();
        const allTags = new Map(configTags.map(tag => [tag.name, tag.color]));

        const currentTags = getCurrentTags(modal);
        const currentTagNames = currentTags.map(t => t.name);
        const availableTags = Array.from(allTags.entries()).filter(([tagName, color]) => !currentTagNames.includes(tagName));

        // Always show the enhanced tag selector
        const result = await showEnhancedTagSelector(availableTags);
        if (result) {
            // Check if this is a new tag that needs to be added to config
            const existingConfigTag = configTags.find(tag => tag.name === result.name);
            if (!existingConfigTag) {
                // Add new tag to config
                await Config.addTag(result.name, result.color);
            }
            
            const currentTags = getCurrentTags(modal);
            currentTags.push({ name: result.name, color: result.color });
            renderTags(modal, currentTags, checkForChanges);
            checkForChanges();
        }
    }

    async function showEnhancedTagSelector(availableTags) {
        return new Promise((resolve) => {
            // Create enhanced tag selector interface
            const container = document.createElement('div');
            container.style.cssText = `
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background: var(--modal-bg);
                border: 1px solid var(--modal-border);
                border-radius: 12px;
                padding: 20px;
                z-index: 10000;
                min-width: 320px;
                max-width: 400px;
                box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
            `;

            const title = document.createElement('div');
            title.textContent = 'Add Tag';
            title.style.cssText = 'color: var(--text-primary); margin-bottom: 16px; font-weight: 600; font-size: 18px;';
            container.appendChild(title);

            // Create new tag section
            const newTagSection = document.createElement('div');
            newTagSection.style.cssText = 'margin-bottom: 20px;';
            
            const newTagLabel = document.createElement('div');
            newTagLabel.textContent = 'Create New Tag:';
            newTagLabel.style.cssText = 'color: var(--text-secondary); margin-bottom: 8px; font-size: 14px;';
            newTagSection.appendChild(newTagLabel);

            const newTagInput = document.createElement('input');
            newTagInput.type = 'text';
            newTagInput.placeholder = 'Enter tag name...';
            newTagInput.style.cssText = `
                width: 100%;
                padding: 10px 12px;
                background: var(--surface);
                border: 2px solid var(--border);
                border-radius: 6px;
                color: var(--text-primary);
                font-size: 14px;
                margin-bottom: 8px;
                box-sizing: border-box;
            `;
            newTagSection.appendChild(newTagInput);

            // Color picker for new tag
            const colorLabel = document.createElement('div');
            colorLabel.textContent = 'Color:';
            colorLabel.style.cssText = 'color: var(--text-secondary); margin-bottom: 8px; font-size: 14px;';
            newTagSection.appendChild(colorLabel);

            const colorContainer = document.createElement('div');
            colorContainer.style.cssText = 'display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 12px;';
            
            const colors = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'grey'];
            let selectedColor = 'blue';
            
            colors.forEach(color => {
                const colorBtn = document.createElement('button');
                colorBtn.style.cssText = `
                    width: 24px;
                    height: 24px;
                    border-radius: 50%;
                    border: 2px solid ${color === selectedColor ? 'white' : 'transparent'};
                    background: var(--tag-${color});
                    cursor: pointer;
                    transition: transform 0.2s;
                `;
                colorBtn.addEventListener('click', () => {
                    selectedColor = color;
                    // Update all color buttons
                    colorContainer.querySelectorAll('button').forEach(btn => {
                        btn.style.border = '2px solid transparent';
                    });
                    colorBtn.style.border = '2px solid white';
                });
                colorContainer.appendChild(colorBtn);
            });
            newTagSection.appendChild(colorContainer);

            const createBtn = document.createElement('button');
            createBtn.textContent = 'Create Tag';
            createBtn.style.cssText = `
                width: 100%;
                padding: 10px;
                background: var(--primary);
                color: var(--text-inverse);
                border: none;
                border-radius: 6px;
                cursor: pointer;
                font-size: 14px;
                font-weight: 500;
            `;
            createBtn.addEventListener('click', () => {
                const tagName = newTagInput.value.trim();
                if (tagName) {
                    document.body.removeChild(overlay);
                    document.body.removeChild(container);
                    resolve({ name: tagName, color: selectedColor });
                }
            });
            newTagSection.appendChild(createBtn);
            container.appendChild(newTagSection);

            // Existing tags section
            if (availableTags.length > 0) {
                const existingSection = document.createElement('div');
                existingSection.style.cssText = 'border-top: 1px solid var(--modal-border); padding-top: 16px;';
                
                const existingLabel = document.createElement('div');
                existingLabel.textContent = 'Or select existing tag:';
                existingLabel.style.cssText = 'color: var(--text-secondary); margin-bottom: 12px; font-size: 14px;';
                existingSection.appendChild(existingLabel);

                const tagsGrid = document.createElement('div');
                tagsGrid.style.cssText = 'display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px;';
                
                availableTags.forEach(([tagName, tagColor]) => {
                    const tagBtn = document.createElement('button');
                    tagBtn.textContent = tagName;
                    tagBtn.style.cssText = `
                        padding: 6px 12px;
                        background: var(--tag-${tagColor});
                        color: var(--text-inverse);
                        border: 1px solid var(--border);
                        border-radius: 5px;
                        cursor: pointer;
                        font-size: 12px;
                        transition: background 0.2s;
                    `;
                    tagBtn.addEventListener('mouseenter', () => {
                        tagBtn.style.opacity = '0.8';
                    });
                    tagBtn.addEventListener('mouseleave', () => {
                        tagBtn.style.opacity = '1';
                    });
                    tagBtn.addEventListener('click', () => {
                        document.body.removeChild(overlay);
                        document.body.removeChild(container);
                        resolve({ name: tagName, color: tagColor });
                    });
                    tagsGrid.appendChild(tagBtn);
                });
                existingSection.appendChild(tagsGrid);
                container.appendChild(existingSection);
            }

            const cancelBtn = document.createElement('button');
            cancelBtn.textContent = 'Cancel';
            cancelBtn.style.cssText = `
                width: 100%;
                padding: 10px;
                background: transparent;
                color: var(--modal-text-muted);
                border: 1px solid var(--modal-border);
                border-radius: 6px;
                cursor: pointer;
                font-size: 14px;
                margin-top: 12px;
            `;
            cancelBtn.addEventListener('click', () => {
                document.body.removeChild(overlay);
                document.body.removeChild(container);
                resolve(null);
            });
            container.appendChild(cancelBtn);

            document.body.appendChild(container);

            // Close on outside click
            const overlay = document.createElement('div');
            overlay.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                background: var(--modal-overlay);
                z-index: 9999;
            `;
            overlay.addEventListener('click', () => {
                document.body.removeChild(overlay);
                document.body.removeChild(container);
                resolve(null);
            });
            document.body.appendChild(overlay);

            // Focus on input
            newTagInput.focus();
        });
    }

    async function showTagSelector(tags) {
        return new Promise((resolve) => {
            // Create a simple dropdown-like interface
            const container = document.createElement('div');
            container.style.cssText = `
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background: var(--modal-bg);
                border: 1px solid var(--modal-border);
                border-radius: 8px;
                padding: 16px;
                z-index: 10000;
                min-width: 200px;
            `;

            const title = document.createElement('div');
            title.textContent = 'Select existing tag:';
            title.style.cssText = 'color: white; margin-bottom: 12px; font-weight: 600;';
            container.appendChild(title);

            tags.forEach(tag => {
                const button = document.createElement('button');
                button.textContent = tag;
                button.style.cssText = `
                    display: block;
                    width: 100%;
                    padding: 8px 12px;
                    margin: 4px 0;
                    background: var(--modal-secondary);
                    color: white;
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                    text-align: left;
                `;
                button.addEventListener('click', () => {
                    document.body.removeChild(container);
                    resolve(tag);
                });
                container.appendChild(button);
            });

            const cancelBtn = document.createElement('button');
            cancelBtn.textContent = 'Create New Tag';
            cancelBtn.style.cssText = `
                display: block;
                width: 100%;
                padding: 8px 12px;
                margin: 8px 0 0 0;
                background: var(--modal-primary);
                color: white;
                border: none;
                border-radius: 4px;
                cursor: pointer;
            `;
            cancelBtn.addEventListener('click', () => {
                document.body.removeChild(container);
                resolve(null);
            });
            container.appendChild(cancelBtn);

            document.body.appendChild(container);

            // Close on outside click
            const overlay = document.createElement('div');
            overlay.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                background: var(--modal-overlay);
                z-index: 9999;
            `;
            overlay.addEventListener('click', () => {
                document.body.removeChild(overlay);
                document.body.removeChild(container);
                resolve(null);
            });
            document.body.appendChild(overlay);
        });
    }

    function getStatusImage(status) {
        switch (status) {
            case 'todo': return 'icons/todo.png';
            case 'in-progress': return 'icons/inprogress.png';
            case 'inprogress': return 'icons/inprogress.png';
            case 'done': return 'icons/done.png';
            default: return 'icons/todo.png';
        }
    }

    function formatDueDate(dateString) {
        if (!dateString) return '';
        const date = new Date(dateString);
        return date.toISOString().split('T')[0]; // yyyy-mm-dd format
    }

    function formatDate(dateString) {
        if (!dateString) return '';
        const date = new Date(dateString);
        return date.toISOString().split('T')[0]; // yyyy-mm-dd format
    }

    function validateDateFormat(e) {
        const input = e.target;
        const value = input.value;
        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
        
        if (value) {
            if (dateRegex.test(value)) {
                // Valid format, check if it's a real date
                const [year, month, day] = value.split('-').map(Number);
                const date = new Date(year, month - 1, day);
                if (date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day) {
                    input.style.borderColor = 'var(--modal-border)';
                    input.title = '';
                } else {
                    input.style.borderColor = 'var(--modal-danger)';
                    input.title = 'Invalid date';
                }
            } else {
                // Check if it's a partial valid input (don't show error for incomplete dates while typing)
                const cleanValue = value.replace(/\D/g, '');
                if (cleanValue.length === 0 || cleanValue.length > 8) {
                    input.style.borderColor = 'var(--modal-danger)';
                    input.title = 'Please enter date in YYYY-MM-DD format';
                } else {
                    // Partial input, don't show error yet
                    input.style.borderColor = 'var(--modal-border)';
                    input.title = '';
                }
            }
        } else {
            input.style.borderColor = 'var(--modal-border)';
            input.title = '';
        }
    }

    function formatDateOnBlur(e) {
        const input = e.target;
        const value = input.value.trim();
        
        if (value) {
            // Try to parse and reformat the date
            const cleanValue = value.replace(/\D/g, '');
            
            if (cleanValue.length === 8) {
                // Format as YYYY-MM-DD
                const year = cleanValue.substring(0, 4);
                const month = cleanValue.substring(4, 6);
                const day = cleanValue.substring(6, 8);
                
                // Validate the date
                const date = new Date(year, month - 1, day);
                if (date.getFullYear() == year && date.getMonth() == month - 1 && date.getDate() == day) {
                    input.value = `${year}-${month}-${day}`;
                    validateDateFormat({ target: input });
                } else {
                    // Invalid date
                    input.style.borderColor = 'var(--modal-danger)';
                    input.title = 'Invalid date';
                }
            } else if (cleanValue.length > 0) {
                // Partial date, show error
                input.style.borderColor = 'var(--modal-danger)';
                input.title = 'Please enter complete date in YYYY-MM-DD format';
            }
        }
    }

    function getColumnColor(cardName) {
        const columns = Config.getColumns();
        const column = columns.find(col => col.name === cardName);
        return column?.color || '#3498db';
    }

    function getStatusColor(status) {
        switch (status) {
            case 'todo': return 'var(--status-todo)';
            case 'in-progress': return 'var(--status-in-progress)';
            case 'inprogress': return 'var(--status-in-progress)';
            case 'done': return 'var(--status-done)';
            default: return 'var(--status-todo)';
        }
    }

    // Remove column element
    function removeColumnElement(cardName) {
        const col = container.querySelector(`.card-col[data-card="${cardName}"]`);
        if (col) {
            col.parentElement.remove();
        }
    }

    // Refresh board when config changes
    function refreshBoard() {
        // Clear all existing columns
        if (container) {
            container.innerHTML = '';
        }
        
        // Small delay to ensure DOM is cleared
        setTimeout(() => {
            // Recreate columns from config in correct order
            createInitialColumns();
            render();
        }, 10);
    }

    return {
        init,
        refreshBoard
    };
})();
