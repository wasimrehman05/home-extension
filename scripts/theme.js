// theme.js — Theme management system

const Theme = {
    STORAGE_KEY: 'taskflow-theme',
    DEFAULT_THEME: 'light',
    
    init() {
        this.loadTheme();
        this.setupToggle();
    },
    
    loadTheme() {
        const savedTheme = localStorage.getItem(this.STORAGE_KEY) || this.DEFAULT_THEME;
        this.setTheme(savedTheme);
    },
    
    setTheme(theme) {
        // Validate theme
        if (!['light', 'dark'].includes(theme)) {
            theme = this.DEFAULT_THEME;
        }
        
        // Apply theme to document
        document.documentElement.setAttribute('data-theme', theme);
        
        // Update toggle button
        this.updateToggleButton(theme);
        
        // Save to localStorage
        localStorage.setItem(this.STORAGE_KEY, theme);
        
        // Dispatch theme change event
        window.dispatchEvent(new CustomEvent('themeChanged', { 
            detail: { theme } 
        }));
    },
    
    getCurrentTheme() {
        return document.documentElement.getAttribute('data-theme') || this.DEFAULT_THEME;
    },
    
    toggleTheme() {
        const currentTheme = this.getCurrentTheme();
        const newTheme = currentTheme === 'light' ? 'dark' : 'light';
        this.setTheme(newTheme);
    },
    
    updateToggleButton(theme) {
        const toggleButton = document.getElementById('theme-toggle');
        if (toggleButton) {
            // Update button text/icon
            toggleButton.textContent = theme === 'light' ? '🌙' : '☀️';
            toggleButton.setAttribute('data-theme', theme);
            toggleButton.title = `Switch to ${theme === 'light' ? 'dark' : 'light'} theme`;
        }
    },
    
    setupToggle() {
        const toggleButton = document.getElementById('theme-toggle');
        if (toggleButton) {
            toggleButton.addEventListener('click', () => {
                this.toggleTheme();
            });
        }
    }
};

// Export for use in other modules
window.Theme = Theme;
