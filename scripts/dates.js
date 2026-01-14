// dates.js — IST utilities and date helpers
// Exports: parseDdMmYyyy, toIST, isSameISTDay, nextISTMidnightUTC, formatDdMmYyyy, istYmd, addDaysIST

export const Dates = (function () {
    // IST offset: +5.5 hours in milliseconds
    const IST_OFFSET = 5.5 * 60 * 60 * 1000;
    const MS_DAY = 24 * 60 * 60 * 1000;

    function toIST(date) {
        // Return a Date object representing the same absolute instant but shifted to IST local time.
        // This is convenient for reading Y/M/D in IST: new Date(date.getTime() + IST_OFFSET)
        return new Date(date.getTime() + IST_OFFSET);
    }

    function istYmd(date) {
        // Return {year, month (0-based), day} for the provided Date by converting to IST
        const d = toIST(date);
        return {
            year: d.getUTCFullYear(),
            month: d.getUTCMonth(),
            day: d.getUTCDate()
        };
    }

    function formatDdMmYyyy(dateOrIso) {
        // Accepts Date or ISO string; returns "dd-mm-yyyy" for the date in IST.
        const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
        const { year, month, day } = istYmd(d);
        const dd = String(day).padStart(2, '0');
        const mm = String(month + 1).padStart(2, '0');
        return `${dd}-${mm}-${year}`;
    }

    function parseDdMmYyyy(s) {
        // Parse "dd-mm-yyyy" into a Date instance representing midnight at that date in IST (instant).
        // Compute UTC timestamp of that IST midnight: Date.UTC(y,m-1,d) - IST_OFFSET.
        if (!s) return null;
        const m = s.trim().match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
        if (!m) return null;
        const day = parseInt(m[1], 10),
            month = parseInt(m[2], 10),
            year = parseInt(m[3], 10);
        const utcForIstMidnight = Date.UTC(year, month - 1, day) - IST_OFFSET;
        return new Date(utcForIstMidnight);
    }

    function isSameISTDay(a, b) {
        // Compare two Date objects or ISO strings by IST calendar day.
        if (!a || !b) return false;
        const da = istYmd(typeof a === 'string' ? new Date(a) : a);
        const db = istYmd(typeof b === 'string' ? new Date(b) : b);
        return da.year === db.year && da.month === db.month && da.day === db.day;
    }

    function todayISTString() {
        return formatDdMmYyyy(new Date());
    }

    function nextISTMidnightUTC() {
        // Compute UTC timestamp (ms) for the next IST midnight (i.e., tomorrow's 00:00 IST).
        const now = new Date();
        const { year, month, day } = istYmd(now);
        // For next day, use day + 1 in Date.UTC and subtract IST_OFFSET to get the UTC instant representing IST midnight.
        const nextUtc = Date.UTC(year, month, day + 1) - IST_OFFSET;
        return nextUtc;
    }

    function addDaysIST(date, delta) {
        // Add delta days to a Date (interpreted in IST), return Date instant for new IST midnight relative to provided date.
        const { year, month, day } = istYmd(date);
        const utc = Date.UTC(year, month, day + delta) - IST_OFFSET;
        return new Date(utc);
    }

    return {
        IST_OFFSET,
        MS_DAY,
        toIST,
        istYmd,
        parseDdMmYyyy,
        formatDdMmYyyy,
        isSameISTDay,
        nextISTMidnightUTC,
        todayISTString,
        addDaysIST
    };
})();
