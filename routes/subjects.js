// =====================================================================
// Subjects: change units or title, add, delete
// =====================================================================
module.exports = async function (app, db, { auth, wrap, perm, cache }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    const ADM = perm('admin');
    // ---- Subjects: change units, add a new subject (Program Head / Super Admin) ----
    app.put('/api/staff/courses/:id', auth, ADM, wrap(async (req, res) => {
        const units = +req.body.units;
        if (!(units >= 1 && units <= 9)) {
            return res.status(400).json({ error: 'Units must be from 1 to 9.' });
        }
        const [c] = await q('SELECT code FROM courses WHERE id = ?', [req.params.id]);
        if (!c) {
            return res.status(404).json({ error: 'Subject not found.' });
        }
        const title = String(req.body.title || '').trim().slice(0, 100);
        if (title && title.length < 2) {
            return res.status(400).json({ error: 'The title is too short.' });
        }
        await db.query("UPDATE courses SET units = ?, title = IF(? = '', title, ?) WHERE id = ?", [units, title, title, req.params.id]);
        cache.clear();
        await log(req.user.id, 'changed units', `${c.code} is now ${units} units`);
        res.json({ ok: true });
    }));
    app.post('/api/staff/courses', auth, ADM, wrap(async (req, res) => {
        const code = String(req.body.code || '').trim().toUpperCase();
        const title = String(req.body.title || '').trim().slice(0, 100);
        const units = +req.body.units;
        if (!/^[A-Z0-9]{2,12}$/.test(code) || title.length < 2 || !(units >= 1 && units <= 9)) {
            return res.status(400).json({ error: 'Enter a code (letters and numbers), a title and units from 1 to 9.' });
        }
        try {
            await db.query('INSERT INTO courses (id, code, title, units) SELECT COALESCE(MAX(id), 0) + 1, ?, ?, ? FROM courses', [code, title, units]);
        } catch (e) {
            if (e.code === 'ER_DUP_ENTRY') {
                return res.status(409).json({ error: 'That subject code already exists.' });
            }
            throw e;
        }
        await log(req.user.id, 'added subject', `${code} ${title}`);
        const [n] = await q('SELECT id FROM courses WHERE code = ?', [code]);
        res.json({ ok: true, id: n.id });
    }));
    // Remove a subject (and its empty sections). Blocked while any student is enrolled in it.
    app.delete('/api/staff/courses/:id', auth, ADM, wrap(async (req, res) => {
        const [c] = await q('SELECT id, code FROM courses WHERE id = ?', [req.params.id]);
        if (!c) {
            return res.status(404).json({ error: 'Subject not found.' });
        }
        const [t] = await q('SELECT COUNT(*) n FROM enrollments e JOIN sections s ON s.id = e.section_id WHERE s.course_id = ?', [c.id]);
        if (t.n) {
            return res.status(409).json({ error: `${t.n} enrollment(s) use ${c.code}. Reset those students' enrollment first.` });
        }
        const conn = await db.getConnection();
        try {
            await conn.beginTransaction();
            await conn.query('DELETE m FROM meetings m JOIN sections s ON s.id = m.section_id WHERE s.course_id = ?', [c.id]);
            await conn.query('DELETE FROM sections WHERE course_id = ?', [c.id]);
            await conn.query('DELETE FROM course_prereqs WHERE course_id = ? OR prereq_id = ?', [c.id, c.id]);
            await conn.query('DELETE FROM completed_courses WHERE course_id = ?', [c.id]);
            await conn.query('DELETE FROM curriculum WHERE course_id = ?', [c.id]);
            await conn.query('DELETE FROM student_results WHERE course_id = ?', [c.id]);
            await conn.query('DELETE FROM courses WHERE id = ?', [c.id]);
            await conn.commit();
        } catch (e) {
            await conn.rollback();
            throw e;
        } finally {
            conn.release();
        }
        cache.clear();
        await log(req.user.id, 'removed subject', c.code);
        res.json({ ok: true });
    }));
};
