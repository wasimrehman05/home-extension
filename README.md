# Bookmarks + Light Board (Manifest V3)

A lightweight Trello-style Chrome extension combining your bookmarks (left pane) with a task board (right pane). Built with plain HTML/CSS/JavaScript (ES modules), using Chrome Extension Manifest V3 APIs. No external libraries.

---

## Features (high level)

- Left pane: bookmark tree, folders, favicons, UI-only rename, hide per bookmark, folder collapse state persisted.
- Right pane: Task board with four cards — **Yesterday**, **Today**, **This Week**, **Later**.
- Tasks: title, description, status (todo/inprogress/done), tags, dueDate (dd-mm-yyyy), createdAt, updatedAt.
- Drag-and-drop (native HTML5) and keyboard move support.
- Date automation: tasks containing `date{dd-mm-yyyy}` tags or a `dueDate` equal to IST "today" auto-move to Today.
- Daily rollover at **midnight IST** via `chrome.alarms`: moves done tasks from Today → Yesterday, clears older Yesterday items.
- Persistence: `chrome.storage.sync` used for settings and tasks (roaming across profile).
- Settings: per-card color customization, pane colors, remember collapsed folders and hidden bookmarks.
- Accessibility: keyboard navigation, ARIA roles, focus outlines, aria-live for toasts.
- No external network calls; favicons via `chrome://favicon/size/16@1x/<url>`.

---

## File structure


```
/ (extension root)
  ├── index.html
  ├── manifest.json
  ├── README.md
  ├── icons/                  # extension icons (referenced in manifest)
  │   ├── icon16.png
  │   ├── icon48.png
  │   └── icon128.png
  ├── pages/
  │   └── options.html        # extension options page
  ├── scripts/
  │   ├── board.js            # board rendering & interactions
  │   ├── bookmarks.js        # bookmarks tree UI
  │   ├── dates.js            # IST date helpers
  │   ├── main.js             # app bootstrap
  │   ├── search.js           # search across tasks
  │   ├── storage.js          # chrome.storage wrapper
  │   ├── tasks.js            # task CRUD
  │   └── ui.js               # UI helpers (modals, toasts)
  ├── service/
  │   └── service_worker.js   # MV3 background service worker (alarms, rollover)
  └── styles/
      ├── base.css
      ├── components.css
      └── layout.css
```

## Load into Chrome

- Open `chrome://extensions` → enable Developer mode → Load unpacked → select the project folder.
- New tab will be overridden by the board. You can also open from the extension action.

## Notes

- First run initializes default state in `chrome.storage.sync`.
- Daily maintenance runs at midnight IST via `chrome.alarms` and can be triggered manually with the ⟳ button.
