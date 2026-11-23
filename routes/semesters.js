// =====================================================================
// Semesters: which one is open, add a new one
// =====================================================================
const fs = require('fs');
const path = require('path');

module.exports = async function (app, db, { auth, wrap, perm, cache, term, setTerm }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    await db.query(fs.readFileSync(path.join(__dirname, '..', 'database', 'semesters.sql'), 'utf8'));
    const ADM = perm('admin');
    const [open] = await q('SELECT code FROM terms WHERE active = 1 LIMIT 1');
    if (open) {
        setTerm(open.code);
    }
    // ---- Semesters: Program Head / Super Admin choose which semester is open for enrollment ----
    app.get('/api/terms', auth, wrap(async (_, res) => res.json(await q('SELECT code, label, active FROM terms ORDER BY code'))));
    async function copySections(from, to) {
        const secs = await q('SELECT id, course_id, code, capacity FROM sections WHERE term = ?', [from]);
        for (const s of secs) {
            await db.query('INSERT INTO sections (id, course_id, code, capacity, term) SELECT COALESCE(MAX(id), 0) + 1, ?, ?, ?, ? FROM sections', [s.course_id, s.code, s.capacity, to]);
            const [n] = await q('SELECT id FROM sections WHERE course_id = ? AND code = ? AND term = ?', [s.course_id, s.code, to]);
            await db.query('INSERT INTO meetings (section_id, day, start_time, end_time, room) SELECT ?, day, start_time, end_time, room FROM meetings WHERE section_id = ?', [n.id, s.id]);
        }
        return secs.length;
    }
    app.put('/api/staff/terms/active', auth, ADM, wrap(async (req, res) => {
        const [t] = await q('SELECT code, label FROM terms WHERE code = ?', [req.body.code]);
        if (!t) {
            return res.status(404).json({ error: 'Semester not found.' });
        }
        let copied = 0;
        if (t.code !== term() && !(await q('SELECT 1 FROM sections WHERE term = ? LIMIT 1', [t.code])).length) {
            copied = await copySections(term(), t.code);
        }
        await db.query('UPDATE terms SET active = (code = ?)', [t.code]);
        setTerm(t.code);
        cache.clear();
        await db.query('INSERT IGNORE INTO term_opened (code) VALUES (?)', [t.code]); // documents that must be renewed are checked against this
        const sm = /-S$/i.test(t.code) ? 3 : /-([12])$/.test(t.code) ? +t.code.slice(-1) : 0; // codes like 2027-1, 2027-2, 2027-S
        if (sm) {
            await db.query('UPDATE student_standing SET sem = ?', [sm]);
        }
        await log(req.user.id, 'opened semester', t.label);
        res.json({ ok: true, copied });
    }));
    app.post('/api/staff/terms', auth, ADM, wrap(async (req, res) => {
        const code = String(req.body.code || '').trim();
        const label = String(req.body.label || '').trim().slice(0, 60);
        if (!/^[0-9A-Za-z-]{3,10}$/.test(code) || label.length < 3) {
            return res.status(400).json({ error: 'Enter a code (3 to 10 letters, numbers or dashes) and a name.' });
        }
        try {
            await db.query('INSERT INTO terms (code, label) VALUES (?,?)', [code, label]);
        } catch (e) {
            if (e.code === 'ER_DUP_ENTRY') {
                return res.status(409).json({ error: 'That semester code already exists.' });
            }
            throw e;
        }
        await log(req.user.id, 'added semester', label);
        res.json({ ok: true });
    }));
};
