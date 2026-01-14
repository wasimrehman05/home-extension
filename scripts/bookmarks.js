// bookmarks.js — fetch & render bookmarks tree lazily, folder expand/collapse, rename UI-only, hide per-bookmark
// Exports Bookmarks with init(rootEl), reRender(), and APIs to open bookmarks.

import { Storage } from './storage.js';
import { Config } from './config.js';

export const Bookmarks = (function () {
    let rootEl;
    let stateCache = null; // UI-level cache for collapsed/hidden/custom titles
    let draggedElement = null;
    let dragOverElement = null;

    async function init(el) {
        rootEl = el;
        await Storage.init();
        const cfg = await Storage.get();
        stateCache = cfg.settings;
        
        // load bookmarks and render
        renderTree();
        
        // listen to storage changes for sync updates
        chrome.storage.onChanged.addListener((changes, area) => {
            if (area === 'sync') {
                // re-render on any sync change
                renderTree();
            }
        });
        
        // Unified search will be handled by main search bar
    }

    function debounce(fn, wait = 200) {
        let t;
        return (...args) => {
            clearTimeout(t);
            t = setTimeout(() => fn(...args), wait);
        };
    }


    async function renderTree(filter = '') {
        rootEl.innerHTML = '';
        const tree = await new Promise(resolve => chrome.bookmarks.getTree(resolve));
        const rootNodes = tree[0].children || [];
        const container = document.createElement('div');

        // Get selected folder from config
        const selectedFolder = Config.getBookmarkFolder();
        let nodesToRender = rootNodes;

        // If a specific folder is selected, filter to that folder
        if (selectedFolder !== 'all') {
            const findFolder = (nodes, targetId) => {
                for (const node of nodes) {
                    if (node.id === targetId) {
                        return node.children || [];
                    }
                    if (node.children) {
                        const found = findFolder(node.children, targetId);
                        if (found) return found;
                    }
                }
                return null;
            };
            const folderChildren = findFolder(rootNodes, selectedFolder);
            if (folderChildren) {
                nodesToRender = folderChildren;
            }
        }

        // Count total bookmarks
        let bookmarkCount = 0;
        const countBookmarks = (nodes) => {
            for (const node of nodes) {
                if (node.children) {
                    countBookmarks(node.children);
                } else if (node.url) {
                    bookmarkCount++;
                }
            }
        };
        countBookmarks(nodesToRender);

        // Update bookmark count in header
        const countEl = document.getElementById('bookmark-count');
        if (countEl) {
            countEl.textContent = `${bookmarkCount} Bookmarks`;
        }

        // Show all bookmarks in a flat list (like the image)
        const allBookmarks = [];
        const collectBookmarks = (nodes) => {
            for (const node of nodes) {
                if (node.children) {
                    collectBookmarks(node.children);
                } else if (node.url) {
                    allBookmarks.push(node);
                }
            }
        };
        collectBookmarks(nodesToRender);

        // Render all bookmarks as a flat list
        allBookmarks.forEach(bookmark => {
            const item = renderBookmark(bookmark, filter);
            if (item) container.appendChild(item);
        });

        rootEl.appendChild(container);
        
        // Add drag and drop functionality
        setupDragAndDrop();
    }

    function renderFolder(folderNode, filter) {
        const folderId = folderNode.id;
        const collapsed = stateCache.collapsedFolders && stateCache.collapsedFolders[folderId];
        const wrapper = document.createElement('div');
        wrapper.className = 'bookmark-folder';
        wrapper.setAttribute('role', 'treeitem');
        wrapper.setAttribute('aria-expanded', String(!collapsed));

        // Filter bookmarks in this folder
        const filteredChildren = folderNode.children ? folderNode.children.filter(child => {
            if (!filter) return true;
            const title = (stateCache.customBookmarkTitles && stateCache.customBookmarkTitles[child.id]) || child.title || child.url;
            return title.toLowerCase().includes(filter.toLowerCase()) || 
                   (child.url && child.url.toLowerCase().includes(filter.toLowerCase()));
        }) : [];

        // Don't show folder if no children match filter
        if (filter && filteredChildren.length === 0) {
            return null;
        }

        const head = document.createElement('div');
        head.className = 'bookmark-folder-head';
        head.innerHTML = `
            <button class="folder-chev">${collapsed ? '▸' : '▾'}</button>
            <strong class="folder-title">${folderNode.title || 'Unnamed'}</strong>
            <span class="small" style="margin-left:8px">( ${filteredChildren.length} )</span>
        `;
        head.addEventListener('click', async () => {
            stateCache.collapsedFolders = stateCache.collapsedFolders || {};
            stateCache.collapsedFolders[folderId] = !stateCache.collapsedFolders[folderId];
            await Storage.update(s => {
                s.settings.collapsedFolders = stateCache.collapsedFolders;
                return s;
            });
            renderTree(document.getElementById('bookmark-search').value);
        });
        wrapper.appendChild(head);

        if (!collapsed) {
            const childrenContainer = document.createElement('div');
            childrenContainer.style.paddingLeft = '18px';
            if (filteredChildren.length) {
                for (const child of filteredChildren) {
                    if (child.url) {
                        const item = renderBookmark(child);
                        if (item) childrenContainer.appendChild(item);
                    } else {
                        // nested folder
                        const nestedFolder = renderFolder(child, filter);
                        if (nestedFolder) childrenContainer.appendChild(nestedFolder);
                    }
                }
            }
            wrapper.appendChild(childrenContainer);
        }
        return wrapper;
    }

    function renderBookmark(node, filter = '') {
        const id = node.id;
        const title = (stateCache.customBookmarkTitles && stateCache.customBookmarkTitles[id]) || node.title || node.url;
        const hidden = (stateCache.hiddenBookmarks && stateCache.hiddenBookmarks[id]) || false;
        
        // Apply filter
        if (filter && !title.toLowerCase().includes(filter.toLowerCase()) && 
            !(node.url && node.url.toLowerCase().includes(filter.toLowerCase()))) {
            return null;
        }
        
        const row = document.createElement('div');
        row.className = 'bookmark-item';
        row.dataset.bookmarkId = id;
        row.draggable = true;
        row.innerHTML = `
            <div class="bookmark-favicon"></div>
            <div class="bookmark-main" style="flex:1;">
                <div class="bookmark-title">${escapeHtml(title)}</div>
            </div>
            <div class="bookmark-drag-handle">⋮⋮</div>
        `;
        // click open
        row.querySelector('.bookmark-main').addEventListener('click', (e) => {
            // open in new tab (left click), allow middle click
            chrome.tabs.create({ url: node.url });
        });

        if (hidden) {
            row.style.opacity = '0.4';
        }
        return row;
    }

    function escapeHtml(s) {
        if (!s) return '';
        return s.replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
    }

    function setupDragAndDrop() {
        const bookmarkItems = document.querySelectorAll('.bookmark-item');
        
        bookmarkItems.forEach(item => {
            item.addEventListener('dragstart', handleDragStart);
            item.addEventListener('dragend', handleDragEnd);
            item.addEventListener('dragover', handleDragOver);
            item.addEventListener('dragenter', handleDragEnter);
            item.addEventListener('dragleave', handleDragLeave);
            item.addEventListener('drop', handleDrop);
        });
    }

    function handleDragStart(e) {
        draggedElement = e.target;
        e.target.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/html', e.target.outerHTML);
    }

    function handleDragEnd(e) {
        e.target.classList.remove('dragging');
        draggedElement = null;
        dragOverElement = null;
        
        // Remove all drag-over classes
        document.querySelectorAll('.bookmark-item').forEach(item => {
            item.classList.remove('drag-over');
        });
    }

    function handleDragOver(e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    }

    function handleDragEnter(e) {
        e.preventDefault();
        if (e.target.classList.contains('bookmark-item') && e.target !== draggedElement) {
            dragOverElement = e.target;
            e.target.classList.add('drag-over');
        }
    }

    function handleDragLeave(e) {
        if (e.target.classList.contains('bookmark-item')) {
            e.target.classList.remove('drag-over');
        }
    }

    function handleDrop(e) {
        e.preventDefault();
        
        if (dragOverElement && draggedElement && dragOverElement !== draggedElement) {
            // Get the parent container
            const parent = draggedElement.parentNode;
            const dragOverParent = dragOverElement.parentNode;
            
            // Insert the dragged element before the drop target
            dragOverParent.insertBefore(draggedElement, dragOverElement);
            
            // Remove drag-over class
            dragOverElement.classList.remove('drag-over');
        }
    }

    // Search bookmarks by title and URL
    function searchBookmarks(query) {
        const bookmarkItems = document.querySelectorAll('.bookmark-item');
        const queryLower = query.toLowerCase();
        
        bookmarkItems.forEach(item => {
            const title = item.querySelector('.bookmark-title')?.textContent || '';
            const url = item.querySelector('.bookmark-url')?.textContent || '';
            
            if (!query || title.toLowerCase().includes(queryLower) || url.toLowerCase().includes(queryLower)) {
                item.style.display = '';
            } else {
                item.style.display = 'none';
            }
        });
    }

    // Refresh bookmarks when config changes
    function refreshBookmarks() {
        renderTree();
    }

    return {
        init,
        renderTree,
        searchBookmarks,
        refreshBookmarks
    };
})();
