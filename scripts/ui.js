// ui.js — modal, toast, color pickers, accessible focus management
// Exports UI with toast(msg, undo?) and modal helpers.

export const UI = (function () {
    const toastRoot = document.getElementById('toast-root');
    const modalRoot = document.getElementById('modal-root');

    function toast(message, options = {}) {
        const el = document.createElement('div');
        el.className = 'toast';
        el.textContent = message;
        toastRoot.appendChild(el);
        if (options.duration === 0) return () => el.remove();
        const timeout = options.duration || 3500;
        const timer = setTimeout(() => {
            el.remove();
        }, timeout);
        // return an undo function if requested
        return () => {
            clearTimeout(timer);
            el.remove();
        };
    }

    function confirmModal(title, message) {
        return new Promise((resolve) => {
            const container = document.createElement('div');
            container.className = 'modal';
            container.innerHTML = `
                <div class="dialog" role="dialog" aria-modal="true" aria-label="${title}">
                    <h3>${title}</h3>
                    <p>${message}</p>
                    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
                    <button id="confirm-no">Cancel</button>
                    <button id="confirm-yes">OK</button>
                    </div>
                </div>
            `;
            modalRoot.appendChild(container);
            container.querySelector('#confirm-yes').focus();
            container.querySelector('#confirm-yes').addEventListener('click', () => {
                container.remove();
                resolve(true);
            });
            container.querySelector('#confirm-no').addEventListener('click', () => {
                container.remove();
                resolve(false);
            });
        });
    }

    function modalForm({ title = '', html = '', onSubmit }) {
        const container = document.createElement('div');
        container.className = 'modal';
        container.innerHTML = `
            <div class="dialog" role="dialog" aria-modal="true" aria-label="${title}">
            <h3>${title}</h3>
            <div class="modal-body">${html}</div>
            <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
                <button id="modal-cancel">Cancel</button>
                <button id="modal-save">Save</button>
            </div>
            </div>
        `;
        modalRoot.appendChild(container);
        container.querySelector('#modal-save').addEventListener('click', async () => {
            const form = container.querySelector('.modal-body');
            const result = await onSubmit(form);
            container.remove();
            return result;
        });
        container.querySelector('#modal-cancel').addEventListener('click', () => {
            container.remove();
        });
    }

    return {
        toast,
        confirmModal,
        modalForm
    };
})();
