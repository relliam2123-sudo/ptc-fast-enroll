// =====================================================================
// Small helpers that format text, dates, times and money
// =====================================================================

// PTC Fast-Enroll front end. One file, no build step.
const $ = s => document.querySelector(s);

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
}[c]));

const dt = x => new Date(x).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

const mins = t => {
    const [h, m] = t.split(':');
    return h * 60 + +m;
};

const t12 = t => {
    const [h, m] = String(t).split(':');
    const H = +h;
    return (H % 12 || 12) + ':' + m + ' ' + (H < 12 ? 'AM' : 'PM');
};

const span = m => `${DAYS[m.day]} ${t12(m.start || m.ts)}-${t12(m.end || m.te)}`;

const clash = (a, b) => a.meetings.some(x => b.meetings.some(y => x.day === y.day && mins(x.start) < mins(y.end) && mins(y.start) < mins(x.end)));

const php = n => 'PHP ' + Number(n).toLocaleString('en-PH', { minimumFractionDigits: 2 });

// ---------- Curriculum screen, document full screen, console shortcuts ----------
const enter = p => {
    if (!p) {
        return;
    }
    p.classList.remove('enter');
    void p.offsetWidth;
    p.classList.add('enter');
};

// Value for <input type="datetime-local"> in the browser's own time zone.
function localInput(value) {
    if (!value) {
        return '';
    }
    const d = new Date(value);
    const two = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

// Chip text and color for a document status. Handles "not uploaded" and "expired".
function chipFor(status) {
    return CHIP[status == null ? 'undefined' : status] || CHIP.undefined;
}
