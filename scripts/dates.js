// /scripts/dates.js

/**
 * Timezone string for Asia/Kolkata (IST).
 * IST is UTC+5:30 and does not observe Daylight Saving Time.
 */
export const IST_TIMEZONE = "Asia/Kolkata";

/**
 * Returns the current date and time as a Date object in the IST timezone.
 * @returns {Date}
 */
export function getISTNow() {
    const now = new Date();
    const utcString = now.toLocaleString("en-US", { timeZone: "UTC" });
    const utcDate = new Date(utcString);
    const offset = 5.5 * 60 * 60 * 1000; // IST is UTC+5:30
    return new Date(utcDate.getTime() + offset);
}

/**
 * Formats a Date object into a "dd-mm-yyyy" string, based on its IST representation.
 * @param {Date} date The date object to format.
 * @returns {string} The formatted date string.
 */
export function formatToDdMmYyyy(date) {
    const options = {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        timeZone: IST_TIMEZONE
    };
    // Use a locale that formats as dd/mm/yyyy, then replace slashes.
    const parts = new Intl.DateTimeFormat('en-GB', options).formatToParts(date);
    const day = parts.find(p => p.type === 'day').value;
    const month = parts.find(p => p.type === 'month').value;
    const year = parts.find(p => p.type === 'year').value;
    return `${day}-${month}-${year}`;
}

/**
 * Parses a "dd-mm-yyyy" string into a Date object, representing the start of that day in IST.
 * @param {string} dateString The string to parse.
 * @returns {Date|null} The parsed Date object or null if invalid.
 */
export function parseDdMmYyyy(dateString) {
    if (!/^\d{2}-\d{2}-\d{4}$/.test(dateString)) return null;
    const [day, month, year] = dateString.split('-').map(Number);
    // Create date in UTC to avoid local timezone interference, then treat as IST
    // Note: Month is 0-indexed in JS Date constructor
    const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
    // The date created represents midnight UTC. To get midnight IST, we subtract the offset.
    const offset = 5.5 * 60 * 60 * 1000;
    return new Date(date.getTime() - offset);
}

/**
 * Checks if two Date objects fall on the same calendar day in the IST timezone.
 * @param {Date} date1 
 * @param {Date} date2 
 * @returns {boolean}
 */
export function isSameISTDay(date1, date2) {
    return formatToDdMmYyyy(date1) === formatToDdMmYyyy(date2);
}

/**
 * Calculates the timestamp for the next midnight in IST, from the perspective of now.
 * This is used to schedule the chrome.alarms API, which works with UTC timestamps.
 * @returns {number} The UTC timestamp (milliseconds since epoch) for the next IST midnight.
 */
export function getNextISTMidnight() {
    const nowIST = getISTNow();
    
    // Create a new date object for tomorrow in IST
    const tomorrowIST = new Date(nowIST);
    tomorrowIST.setDate(tomorrowIST.getDate() + 1);
    
    // Set the time to midnight (00:00:00.000)
    tomorrowIST.setHours(0, 0, 0, 0);
    
    return tomorrowIST.getTime();
}