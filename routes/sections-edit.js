// =====================================================================
// Change the schedule or name of a section, delete an empty section
// =====================================================================
module.exports = async function (app, db, { auth, wrap, perm, cache, term }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    // ---- Sections: change schedule and room, delete empty sections ----
    const SEC = perm('sections');
    const section = async (id) => (await q(`SELECT s.id, c.code course, s.code, (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = s.id) taken
    FROM sections s JOIN courses c ON c.id = s.course_id WHERE s.id = ?`, [id]))[0];
    app.put('/api/staff/sections/:id/schedule', auth, SEC, wrap(async (req, res) => {
        const { days, start, end, room } = req.body;
        const ds = [...new Set((days || []).map(Number))].filter(d => d >= 1 && d <= 6);
        if (!ds.length || !/^\d\d:\d\d$/.test(start) || !/^\d\d:\d\d$/.test(end) || end <= start) {
            return res.status(400).json({ error: 'Pick the days and a start time before the end time.' });
        }
        const s = await section(req.params.id);
        if (!s) {
            return res.status(404).json({ error: 'Section not found.' });
        }
        if (s.taken) {
            return res.status(409).json({ error: 'This section already has students. Open a new section for a different time.' });
        }
        await db.query('DELETE FROM meetings WHERE section_id = ?', [s.id]);
        await db.query('INSERT INTO meetings (section_id, day, start_time, end_time, room) VALUES ?', [ds.map(d => [s.id, d, start, end, String(room || '').slice(0, 20)])]);
        cache.clear();
        await log(req.user.id, 'edited section', `${s.course} section ${s.code}`);
        res.json({ ok: true });
    }));
    app.delete('/api/staff/sections/:id', auth, SEC, wrap(async (req, res) => {
        const s = await section(req.params.id);
        if (!s) {
            return res.status(404).json({ error: 'Section not found.' });
        }
        if (s.taken) {
            return res.status(409).json({ error: 'This section has students and cannot be deleted.' });
        }
        await db.query('DELETE FROM meetings WHERE section_id = ?', [s.id]);
        await db.query('DELETE FROM sections WHERE id = ?', [s.id]);
        cache.clear();
        await log(req.user.id, 'removed section', `${s.course} section ${s.code}`);
        res.json({ ok: true });
    }));
    // Renaming a section is limited to the Program Head and Super Admin (the 'admin' permission is never handed to anyone else).
    app.put('/api/staff/sections/:id/name', auth, perm('admin'), wrap(async (req, res) => {
        const code = String(req.body.code || '').trim();
        if (!/^[A-Za-z0-9._-]{1,8}$/.test(code)) {
            return res.status(400).json({ error: 'Use 1 to 8 letters, numbers, dots, dashes or underscores.' });
        }
        const [s] = await q('SELECT s.id, s.course_id, s.code, c.code course FROM sections s JOIN courses c ON c.id = s.course_id WHERE s.id = ?', [req.params.id]);
        if (!s) {
            return res.status(404).json({ error: 'Section not found.' });
        }
        const [dup] = await q('SELECT id FROM sections WHERE course_id = ? AND term = ? AND code = ? AND id <> ?', [s.course_id, term(), code, s.id]);
        if (dup) {
            return res.status(409).json({ error: 'Another section of this subject already uses that name.' });
        }
        await db.query('UPDATE sections SET code = ? WHERE id = ?', [code, s.id]);
        cache.clear();
        await log(req.user.id, 'renamed section', `${s.course} section ${s.code} is now ${code}`);
        res.json({ ok: true });
    }));
};
