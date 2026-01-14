// config.js — Global configuration management for the application

export const Config = (function() {
    // Default configuration
    const DEFAULT_CONFIG = {
        bookmarks: {
            selectedFolder: 'all' // 'all' means show all bookmarks
        },
        columns: [
            { name: 'Yesterday', color: '#D2B48C', enabled: true },
            { name: 'Today', color: '#FFC107', enabled: true },
            { name: 'This Week', color: '#9B59B6', enabled: true },
            { name: 'Later', color: '#009688', enabled: true }
        ],
        tags: [
            { name: 'critical', color: 'red', enabled: true },
            { name: 'weekend', color: 'green', enabled: true },
            { name: 'low', color: 'blue', enabled: true },
            { name: 'medium', color: 'orange', enabled: true }
        ]
    };

    let currentConfig = { ...DEFAULT_CONFIG };

    // Initialize config from storage
    async function init() {
        try {
            const stored = await chrome.storage.local.get(['appConfig']);
            if (stored.appConfig) {
                currentConfig = { ...DEFAULT_CONFIG, ...stored.appConfig };
                // Migrate old format to new format
                const originalConfig = JSON.stringify(currentConfig);
                currentConfig = migrateConfig(currentConfig);
                const migratedConfig = JSON.stringify(currentConfig);
                
                // If migration changed the config, save it back
                if (originalConfig !== migratedConfig) {
                    await save();
                }
            }
        } catch (error) {
            console.error('Error loading config:', error);
            currentConfig = { ...DEFAULT_CONFIG };
        }
    }

    // Migrate old config format to new array format
    function migrateConfig(config) {
        const migrated = { ...config };

        // Migrate columns from object to array
        if (migrated.columns && typeof migrated.columns === 'object' && !Array.isArray(migrated.columns)) {
            const columnsArray = Object.entries(migrated.columns).map(([name, data]) => ({
                name,
                color: data.color || '#3498db',
                enabled: data.enabled !== false
            }));
            migrated.columns = columnsArray;
        }

        // Migrate tags from object to array
        if (migrated.tags && typeof migrated.tags === 'object' && !Array.isArray(migrated.tags)) {
            const tagsArray = Object.entries(migrated.tags).map(([name, data]) => ({
                name,
                color: data.color || 'blue',
                enabled: data.enabled !== false
            }));
            migrated.tags = tagsArray;
        }

        return migrated;
    }

    // Save config to storage
    async function save() {
        try {
            await chrome.storage.local.set({ appConfig: currentConfig });
        } catch (error) {
            console.error('Error saving config:', error);
        }
    }

    // Get current config
    function get() {
        return { ...currentConfig };
    }

    // Update config
    async function update(updates) {
        currentConfig = { ...currentConfig, ...updates };
        await save();
        // Trigger config change event
        window.dispatchEvent(new CustomEvent('configChanged', { detail: currentConfig }));
    }

    // Get bookmark folder setting
    function getBookmarkFolder() {
        return currentConfig.bookmarks.selectedFolder;
    }

    // Set bookmark folder
    async function setBookmarkFolder(folderId) {
        await update({
            bookmarks: {
                ...currentConfig.bookmarks,
                selectedFolder: folderId
            }
        });
    }

    // Get columns
    function getColumns() {
        return [...currentConfig.columns];
    }

    // Add new column
    async function addColumn(name, color) {
        const newColumns = [...currentConfig.columns, { name, color, enabled: true }];
        await update({ columns: newColumns });
    }

    // Update column
    async function updateColumn(oldName, newName, color) {
        const newColumns = currentConfig.columns.map(col => 
            col.name === oldName ? { name: newName, color, enabled: true } : col
        );
        await update({ columns: newColumns });
    }

    // Delete column
    async function deleteColumn(name) {
        const newColumns = currentConfig.columns.filter(col => col.name !== name);
        await update({ columns: newColumns });
        
        // Move tasks from deleted column to first available column
        const firstColumn = newColumns[0]?.name;
        if (firstColumn) {
            try {
                const state = await chrome.storage.local.get(['tasks']);
                if (state.tasks) {
                    const updatedTasks = state.tasks.map(task => {
                        if (task.card === name) {
                            return { ...task, card: firstColumn };
                        }
                        return task;
                    });
                    await chrome.storage.local.set({ tasks: updatedTasks });
                }
            } catch (error) {
                console.error('Error moving tasks from deleted column:', error);
            }
        }
    }

    // Reorder columns
    async function reorderColumns(fromIndex, toIndex) {
        const newColumns = [...currentConfig.columns];
        const [movedColumn] = newColumns.splice(fromIndex, 1);
        newColumns.splice(toIndex, 0, movedColumn);
        await update({ columns: newColumns });
    }

    // Get tags
    function getTags() {
        return [...currentConfig.tags];
    }

    // Add new tag
    async function addTag(name, color) {
        const newTags = [...currentConfig.tags, { name, color, enabled: true }];
        await update({ tags: newTags });
    }

    // Update tag
    async function updateTag(oldName, newName, color) {
        const newTags = currentConfig.tags.map(tag => 
            tag.name === oldName ? { name: newName, color, enabled: true } : tag
        );
        await update({ tags: newTags });
    }

    // Delete tag
    async function deleteTag(name) {
        const newTags = currentConfig.tags.filter(tag => tag.name !== name);
        await update({ tags: newTags });
        
        // Remove tag from all tasks
        try {
            const state = await chrome.storage.local.get(['tasks']);
            if (state.tasks) {
                const updatedTasks = state.tasks.map(task => {
                    if (task.tags) {
                        const updatedTags = task.tags.filter(tag => {
                            const tagName = typeof tag === 'string' ? tag : tag.name;
                            return tagName !== name;
                        });
                        return { ...task, tags: updatedTags };
                    }
                    return task;
                });
                await chrome.storage.local.set({ tasks: updatedTasks });
            }
        } catch (error) {
            console.error('Error removing tag from tasks:', error);
        }
    }

    // Reset to default
    async function reset() {
        currentConfig = { ...DEFAULT_CONFIG };
        await save();
        window.dispatchEvent(new CustomEvent('configChanged', { detail: currentConfig }));
    }

    return {
        init,
        get,
        update,
        getBookmarkFolder,
        setBookmarkFolder,
        getColumns,
        addColumn,
        updateColumn,
        deleteColumn,
        reorderColumns,
        getTags,
        addTag,
        updateTag,
        deleteTag,
        reset
    };
})();
