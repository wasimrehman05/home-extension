// /scripts/bookmarks.js

import { getState, setState } from './storage.js';

const bookmarksContainer = document.getElementById('bookmarks-tree');
let appState = {}; // Cache state to reduce storage reads

/**
 * Initializes the bookmarks pane by fetching and rendering the tree.
 * @param {object} state - The full application state.
 */
export async function initBookmarks(state) {
    appState = state;
    const [bookmarksTree] = await chrome.bookmarks.getTree();
    renderBookmarks(bookmarksTree.children, bookmarksContainer);
}

/**
 * Recursively renders the bookmark tree.
 * @param {chrome.bookmarks.BookmarkTreeNode[]} nodes - Array of bookmark nodes.
 * @param {HTMLElement} parentElement - The element to append children to.
 */
function renderBookmarks(nodes, parentElement) {
    if (!nodes) return;
    
    const fragment = document.createDocumentFragment();
    
    nodes.forEach(node => {
        // Skip hidden bookmarks
        if (appState.settings.hiddenBookmarks[node.id]) {
            return;
        }

        if (node.children) { // It's a folder
            fragment.appendChild(createFolderElement(node));
        } else if (node.url) { // It's a bookmark
            fragment.appendChild(createBookmarkElement(node));
        }
    });

    parentElement.appendChild(fragment);
}

/**
 * Creates an HTML element for a bookmark folder.
 * @param {chrome.bookmarks.BookmarkTreeNode} folderNode
 * @returns {HTMLElement}
 */
function createFolderElement(folderNode) {
    const li = document.createElement('li');
    li.className = 'bookmark-folder-container';

    const isCollapsed = appState.settings.collapsedFolders[folderNode.id] === true;

    li.innerHTML = `
        <div class="bookmark-folder" role="treeitem" aria-expanded="${!isCollapsed}" tabindex="0">
            <span class="folder-toggle ${isCollapsed ? 'collapsed' : ''}">&#9662;</span>
            <span class="bookmark-title">${folderNode.title || 'Folder'}</span>
        </div>
        <ul role="group" ${isCollapsed ? 'class="hidden"' : ''}></ul>
    `;
    
    const folderHeader = li.querySelector('.bookmark-folder');
    const sublist = li.querySelector('ul');

    // Toggle collapse on click
    folderHeader.addEventListener('click', () => toggleFolder(folderNode.id, folderHeader, sublist));
    folderHeader.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') toggleFolder(folderNode.id, folderHeader, sublist);
    });

    // Recursively render children if not collapsed
    if (!isCollapsed) {
        renderBookmarks(folderNode.children, sublist);
    }
    
    return li;
}

/**
 * Creates an HTML element for a single bookmark.
 * @param {chrome.bookmarks.BookmarkTreeNode} bookmarkNode
 * @returns {HTMLElement}
 */
function createBookmarkElement(bookmarkNode) {
    const li = document.createElement('li');
    li.className = 'bookmark-item';
    li.setAttribute('role', 'treeitem');
    li.dataset.url = bookmarkNode.url;

    const faviconUrl = `chrome://favicon/size/16@1x/${bookmarkNode.url}`;
    const customTitle = appState.settings.customBookmarkTitles[bookmarkNode.id];
    const title = customTitle || bookmarkNode.title || bookmarkNode.url;

    li.innerHTML = `
        <img src="${faviconUrl}" class="bookmark-favicon" alt="">
        <span class="bookmark-title">${title}</span>
    `;

    // Open in new tab on click
    li.addEventListener('click', (e) => {
        if (e.target.tagName !== 'BUTTON') {
             chrome.tabs.create({ url: bookmarkNode.url });
        }
    });
    
    return li;
}

/**
 * Toggles the collapsed state of a folder and persists it.
 * @param {string} folderId
 * @param {HTMLElement} headerEl
 * @param {HTMLElement} listEl
 */
async function toggleFolder(folderId, headerEl, listEl) {
    const isCurrentlyCollapsed = appState.settings.collapsedFolders[folderId] === true;
    const isNowCollapsed = !isCurrentlyCollapsed;

    appState.settings.collapsedFolders[folderId] = isNowCollapsed;
    setState(appState); // Persist the change

    // Update UI
    listEl.classList.toggle('hidden', isNowCollapsed);
    headerEl.setAttribute('aria-expanded', !isNowCollapsed);
    headerEl.querySelector('.folder-toggle').classList.toggle('collapsed', isNowCollapsed);

    // Lazily render children if we are expanding for the first time
    if (!isNowCollapsed && listEl.innerHTML === '') {
        const [node] = await chrome.bookmarks.getSubTree(folderId);
        renderBookmarks(node.children, listEl);
    }
}