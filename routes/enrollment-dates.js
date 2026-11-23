// =====================================================================
// When enrollment opens and closes, and when each semester was opened
// =====================================================================
const fs = require('fs');
const path = require('path');
const niceDate = (d) => new Date(d).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });
const sqlDate = (v) => (v ? String(v).replace('T', ' ').slice(0, 16) + ':00' : null);

module.exports = async function (app, db, { auth, wrap, perm, term }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    await db.query(fs.readFileSync(path.join(__dirname, '..', 'database', 'enrollment-rules.sql'), 'utf8'));
    const ADMIN = perm('admin');
    // The semester that is open when this feature is first installed counts as "always open", so documents students
    // already uploaded stay valid. Semesters opened later (see routes/semesters.js) get the real opening time.
    await db.query("INSERT IGNORE INTO term_opened (code, opened_at) VALUES (?, '2000-01-01 00:00:00')", [term()]);
    // ---------- Helpers used by other parts of the server ----------
    // When the open semester (and its school year) started. Documents that must be renewed are checked against this.
    app.locals.validSince = async () => {
        const [opened] = await q('SELECT opened_at FROM term_opened WHERE code = ?', [term()]);
        const [year] = await q('SELECT MIN(opened_at) AS first FROM term_opened WHERE code LIKE ?', [term().split('-')[0] + '-%']);
        return {
            semester: opened ? new Date(opened.opened_at) : null,
            year: year && year.first ? new Date(year.first) : null,
        };
    };
    // Is enrollment open right now for the open semester?
    app.locals.windowState = async () => {
        const [w] = await q('SELECT opens_at, closes_at FROM term_windows WHERE code = ?', [term()]);
        const now = new Date();
        const opens = w && w.opens_at ? new Date(w.opens_at) : null;
        const closes = w && w.closes_at ? new Date(w.closes_at) : null;
        let message = '';
        if (opens && now < opens) {
            message = 'Enrollment opens on ' + niceDate(opens) + '.';
        } else if (closes && now > closes) {
            message = 'Enrollment closed on ' + niceDate(closes) + '.';
        }
        return {
            open: !message,
            opens,
            closes,
            message
        };
    };
    // ---------- Enrollment dates for each semester ----------
    app.get('/api/staff/windows', auth, ADMIN, wrap(async (_, res) => {
        res.json(await q(`SELECT t.code, t.label, t.active, w.opens_at, w.closes_at
      FROM terms t LEFT JOIN term_windows w ON w.code = t.code ORDER BY t.code`));
    }));
    app.put('/api/staff/windows/:code', auth, ADMIN, wrap(async (req, res) => {
        const [t] = await q('SELECT label FROM terms WHERE code = ?', [req.params.code]);
        if (!t) {
            return res.status(404).json({ error: 'Semester not found.' });
        }
        const opens = sqlDate(req.body.opens_at);
        const closes = sqlDate(req.body.closes_at);
        if (opens && closes && closes <= opens) {
            return res.status(400).json({ error: 'Closing time must be after opening time.' });
        }
        await db.query('REPLACE INTO term_windows (code, opens_at, closes_at) VALUES (?,?,?)', [req.params.code, opens, closes]);
        await log(req.user.id, 'set dates', t.label);
        res.json({ ok: true });
    }));
    // ---------- Public: is enrollment open? (shown on the front page) ----------
    app.get('/api/public/enrollment', wrap(async (_, res) => {
        const [t] = await q('SELECT label FROM terms WHERE code = ?', [term()]);
        res.json({ semester: t ? t.label : term(), ...(await app.locals.windowState()) });
    }));
};
