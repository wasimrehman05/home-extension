// search.js — unified search for tasks and bookmarks
// Simple debounced search and highlighting

import { Storage } from './storage.js';
import { Bookmarks } from './bookmarks.js';

export const Search = (function () {
    function init() {
        const boardSearch = document.getElementById('board-search');
        boardSearch.addEventListener('input', debounce(onUnifiedSearch, 300));
    }

    async function onUnifiedSearch(e) {
        const q = (e.target.value || '').trim();
        console.log('=== SEARCH TRIGGERED ===', q); // Debug
        
        // Parse search query for special operators
        const searchQuery = parseSearchQuery(q);
        
        console.log('Search query:', searchQuery); // Debug log
        
        // Debug: Show all tasks and their due dates
        if (searchQuery.hasSpecialOperators) {
            const state = await Storage.get();
            const tasks = (state.tasks || []);
            const today = new Date().toISOString().split('T')[0];
            console.log('Today is:', today);
            console.log('All tasks with due dates:', tasks.map(t => t));
        }
        
        // Search tasks with advanced operators
        await searchTasksAdvanced(searchQuery);
        
        // Search bookmarks (only if no special operators)
        if (!searchQuery.hasSpecialOperators) {
            searchBookmarks(searchQuery.original.toLowerCase());
        } else {
            // Hide all bookmarks when using special operators
            searchBookmarks('');
        }
        
        // if q matches a card name, auto-scroll that card into view
        const cardNames = ['yesterday', 'today', 'this week', 'later'];
        if (cardNames.includes(q.toLowerCase())) {
            const target = document.querySelector(`.card-col[data-card="${capitalize(q)}"]`);
            if (target) {
                target.scrollIntoView({ behavior: 'smooth', block: 'center' });
                target.animate([{ boxShadow: '0 0 0 rgba(0,0,0,0)' }, { boxShadow: '0 12px 40px rgba(37,99,235,0.16)' }], { duration: 800 });
            }
        }
    }

    function parseSearchQuery(query) {
        const result = {
            original: query,
            hasSpecialOperators: false,
            tagSearch: null,
            dueDateSearch: null,
            overdueSearch: false,
            textSearch: query.toLowerCase()
        };

        if (!query) return result;

        // Check for tag search (#tag)
        const tagMatch = query.match(/^#(\w+)$/);
        if (tagMatch) {
            result.hasSpecialOperators = true;
            result.tagSearch = tagMatch[1].toLowerCase();
            return result;
        }

        // Check for due date search (due=YYYY-MM-DD)
        const dueMatch = query.match(/^due=(\d{4}-\d{2}-\d{2})$/);
        if (dueMatch) {
            result.hasSpecialOperators = true;
            result.dueDateSearch = dueMatch[1];
            return result;
        }

        // Check for overdue search (#overdue)
        if (query.toLowerCase() === '#overdue') {
            result.hasSpecialOperators = true;
            result.overdueSearch = true;
            return result;
        }

        return result;
    }

    async function searchTasksAdvanced(searchQuery) {
        const state = await Storage.get();
        const tasks = (state.tasks || []);
        const matches = {};

        console.log('Searching tasks:', { searchQuery, totalTasks: tasks.length }); // Debug

        if (!searchQuery.original) {
            // Show all tasks
            tasks.forEach(t => matches[t.id] = true);
        } else if (searchQuery.tagSearch) {
            // Search by tag
            tasks.forEach(t => {
                const taskTags = (t.tags || []).map(tag => 
                    typeof tag === 'string' ? tag.toLowerCase() : tag.name.toLowerCase()
                );
                if (taskTags.includes(searchQuery.tagSearch)) {
                    matches[t.id] = true;
                }
            });
        } else if (searchQuery.dueDateSearch) {
            // Search by due date
            console.log('Searching by due date:', searchQuery.dueDateSearch); // Debug
            tasks.forEach(t => {
                console.log('Task due date:', t.dueDate, 'Match:', t.dueDate === searchQuery.dueDateSearch); // Debug
                if (t.dueDate === searchQuery.dueDateSearch) {
                    matches[t.id] = true;
                }
            });
        } else if (searchQuery.overdueSearch) {
            // Search for overdue tasks
            const today = new Date().toISOString().split('T')[0];
            console.log('Searching overdue tasks, today:', today); // Debug
            tasks.forEach(t => {
                console.log('Task due date:', t.dueDate, 'Is overdue:', t.dueDate && t.dueDate < today); // Debug
                if (t.dueDate && t.dueDate < today) {
                    matches[t.id] = true;
                }
            });
        } else {
            // Regular text search
            tasks.forEach(t => {
                const text = `${t.title} ${t.description} ${(t.tags || []).map(tag => 
                    typeof tag === 'string' ? tag : tag.name
                ).join(' ')}`.toLowerCase();
                if (text.includes(searchQuery.textSearch) || t.card.toLowerCase().includes(searchQuery.textSearch)) {
                    matches[t.id] = true;
                }
            });
        }

        console.log('Found matches:', Object.keys(matches).length); // Debug
        console.log('Match details:', matches); // Debug

        // Update DOM
        const taskElements = document.querySelectorAll('.task-item');
        console.log('Found task elements in DOM:', taskElements.length); // Debug
        
        taskElements.forEach(node => {
            const id = node.dataset.taskId;
            console.log('Task element ID:', id, 'Has match:', !!matches[id]); // Debug
            
            if (!searchQuery.original) {
                node.style.display = '';
                node.classList.remove('highlight');
            } else {
                if (matches[id]) {
                    node.style.display = '';
                    node.classList.add('highlight');
                    console.log('Showing task:', id); // Debug
                } else {
                    node.style.display = 'none';
                    console.log('Hiding task:', id); // Debug
                }
            }
        });
    }

    async function searchTasks(q) {
        const state = await Storage.get();
        // filter tasks by title, description, tags, or card names match
        const tasks = (state.tasks || []);
        const matches = {};
        tasks.forEach(t => {
            const text = `${t.title} ${t.description} ${(t.tags || []).join(' ')}`.toLowerCase();
            if (!q || text.includes(q) || t.card.toLowerCase().includes(q)) {
                matches[t.id] = true;
            }
        });
        // highlight or hide tasks in DOM
        document.querySelectorAll('.task-item').forEach(node => {
            const id = node.dataset.taskId;
            if (!q) {
                node.style.display = '';
                node.classList.remove('highlight');
            } else {
                if (matches[id]) {
                    node.style.display = '';
                    node.classList.add('highlight');
                } else {
                    node.style.display = 'none';
                }
            }
        });
    }

    function searchBookmarks(q) {
        // Use the Bookmarks module's search functionality
        if (Bookmarks && Bookmarks.searchBookmarks) {
            Bookmarks.searchBookmarks(q);
        }
    }

    function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

    function debounce(fn, wait = 200) {
        let t;
        return (...args) => {
            clearTimeout(t);
            t = setTimeout(() => fn(...args), wait);
        };
    }

    return { init };
})();
