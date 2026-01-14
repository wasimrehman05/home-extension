// service_worker.js — MV3 service worker handles onInstalled/onStartup, alarms, reconciliation and migrations.
// Important: service worker has no DOM; it uses chrome.storage and chrome.alarms.
// Version: 2.0 - Fixed tag processing for object format

importScripts(); // placeholder — no external scripts used

// Since service worker cannot import ES modules easily in MV3, we include relevant helper implementations inline.
// We replicate minimal parts of Dates & Storage logic required for maintenance here.

const IST_OFFSET = 5.5 * 60 * 60 * 1000;
const MS_DAY = 24 * 60 * 60 * 1000;
const SYNC_KEY = 'bb_state_v1';

// Helper: get current state
function getState() {
    return new Promise(resolve => {
        chrome.storage.sync.get([SYNC_KEY], (items) => {
            const s = items[SYNC_KEY] || null;
            resolve(s);
        });
    });
}
function setState(state) {
    return new Promise(resolve => {
        const payload = {};
        payload[SYNC_KEY] = state;
        chrome.storage.sync.set(payload, () => resolve());
    });
}

function toIST(date) {
    return new Date(date.getTime() + IST_OFFSET);
}

function istYmd(date) {
    const d = toIST(date);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate() };
}

function formatDdMmYyyy(date) {
    const d = (typeof date === 'string') ? new Date(date) : date;
    const { year, month, day } = istYmd(d);
    const dd = String(day).padStart(2, '0');
    const mm = String(month + 1).padStart(2, '0');
    return `${dd}-${mm}-${year}`;
}

function parseDdMmYyyy(s) {
    if (!s) return null;
    const m = s.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
    if (!m) return null;
    const day = parseInt(m[1], 10), month = parseInt(m[2], 10), year = parseInt(m[3], 10);
    const utcForIstMidnight = Date.UTC(year, month - 1, day) - IST_OFFSET;
    return new Date(utcForIstMidnight);
}

function nextISTMidnightUTC() {
    const now = new Date();
    const { year, month, day } = istYmd(now);
    const nextUtc = Date.UTC(year, month, day + 1) - IST_OFFSET;
    return nextUtc;
}

async function scheduleDailyAlarm() {
    const when = nextISTMidnightUTC();
    // create repeating alarm every 1440 minutes (24h)
    chrome.alarms.create('ist-midnight', { when, periodInMinutes: 24 * 60 });
    console.log('Scheduled ist-midnight alarm at', new Date(when).toISOString());
}

async function reconcile() {
    // Performs the daily rollover logic as described in spec.
    const state = (await getState()) || {
        schemaVersion: 1,
        settings: { lastRolloverISTDate: null, cardColors: {}, leftPaneColor: '#f7f7f9', rightPaneColor: '#ffffff' },
        tasks: []
    };
    const tasks = state.tasks || [];
    const now = new Date();
    const todayStr = formatDdMmYyyy(now); // D
    if (state.settings.lastRolloverISTDate === todayStr) {
        // already ran for today
        return false;
    }
    const yesterdayDate = new Date(now.getTime() - MS_DAY);
    const yesterdayStr = formatDdMmYyyy(yesterdayDate);

    // 1) Move tasks in Today with status "done" to Yesterday
    for (let t of tasks) {
        if (t.card === 'Today' && t.status === 'done') {
            t.card = 'Yesterday';
            t.updatedAt = new Date().toISOString();
            t.yesterdayDate = yesterdayStr; // mark which "yesterday" they belong to
        }
    }

    // 2) Delete any tasks whose card=="Yesterday" and whose yesterdayDate !== yesterdayStr
    state.tasks = tasks.filter(t => {
        if (t.card === 'Yesterday') {
            if (!t.yesterdayDate || t.yesterdayDate !== yesterdayStr) return false;
            return true;
        }
        return true;
    });

    // 3) For any task with dueDate == todayStr OR tags contains date{todayStr}, move to Today
    for (let t of state.tasks) {
        if (t.dueDate === todayStr) {
            t.card = 'Today';
            t.updatedAt = new Date().toISOString();
        } else if (Array.isArray(t.tags)) {
            console.log('t.tags', t.tags);
            for (const tag of t.tags) {
                // Handle both string tags (legacy) and object tags (new format)
                const tagName = typeof tag === 'string' ? tag : tag.name;
                if (tagName) {
                    const m = tagName.match(/^date\{(\d{2}-\d{2}-\d{4})\}$/);
                    if (m && m[1] === todayStr) {
                        t.card = 'Today';
                        t.updatedAt = new Date().toISOString();
                    }
                }
            }
        }
    }

    // Persist lastRolloverISTDate
    state.settings.lastRolloverISTDate = todayStr;
    await setState(state);

    // Notify clients (ignore error if no receiver is open)
    try {
        chrome.runtime.sendMessage({ type: 'reconciled', date: todayStr }, () => {
            // Access lastError to suppress "Receiving end does not exist" when no listeners
            if (chrome.runtime.lastError) {
                // no-op
            }
        });
    } catch (e) {
        // no-op
    }
    return true;
}

// On installed/startup, ensure alarms and run reconciliation in case missed
chrome.runtime.onInstalled.addListener(async (details) => {
    console.log('Service worker installed', details);
    await scheduleDailyAlarm();
    await reconcile();
});

chrome.runtime.onStartup.addListener(async () => {
    console.log('Service worker startup');
    await scheduleDailyAlarm();
    await reconcile();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (!alarm) return;
    if (alarm.name === 'ist-midnight') {
        console.log('ist-midnight alarm fired', new Date().toISOString());
        await reconcile();
    }
});

// handle messages from pages
chrome.runtime.onMessage.addListener((msg, sender, sendResp) => {
    if (msg && msg.action === 'ensure-alarms') {
        scheduleDailyAlarm().then(() => reconcile()).then(() => sendResp({ ok: true }));
        return true; // async
    }
    if (msg && msg.action === 'run-maintenance') {
        reconcile().then(() => sendResp({ ok: true }));
        return true;
    }
});
