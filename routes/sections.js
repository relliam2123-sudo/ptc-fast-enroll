// =====================================================================
// Sections: list, add, change seats, who is in a section
// =====================================================================
module.exports = async function (app, db, { auth, wrap, cache, term, perm }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    const SEC = perm('sections');
    // ---- Sections: seats filled by student type, add sections, change capacity ----
    app.get('/api/staff/sections', auth, SEC, wrap(async (_, res) => {
        const sections = await q('SELECT s.id, s.code, s.capacity, c.id course_id, c.units, c.code course, c.title FROM sections s JOIN courses c ON c.id = s.course_id WHERE s.term = ? ORDER BY c.code, s.code', [term()]);
        const mix = await q(`SELECT en.section_id, st.student_type type, COUNT(*) n FROM enrollments en JOIN applications a ON a.id = en.application_id
                                                                                                        JOIN students st ON st.user_id = a.student_id GROUP BY en.section_id, st.student_type`);
        const mt = await q("SELECT section_id, day, TIME_FORMAT(start_time,'%H:%i') ts, TIME_FORMAT(end_time,'%H:%i') te, room FROM meetings ORDER BY section_id, day");
        res.json({
            courses: await q('SELECT id, code, title FROM courses ORDER BY code'),
            sections: sections.map(s => {
                const m = mix.filter(x => x.section_id === s.id);
                return {
                    ...s,
                    taken: m.reduce((a, x) => a + x.n, 0),
                    mix: m.map(x => ({ type: x.type, n: x.n })),
                    meetings: mt.filter(x => x.section_id === s.id)
                };
            })
        });
    }));
    app.post('/api/staff/sections', auth, SEC, wrap(async (req, res) => {
        const { course_id, days, start, end, room } = req.body;
        const cap = +req.body.capacity;
        const ds = [...new Set((days || []).map(Number))].filter(d => d >= 1 && d <= 6);
        if (!(cap >= 1 && cap <= 200) || !ds.length || !/^\d\d:\d\d$/.test(start) || !/^\d\d:\d\d$/.test(end) || end <= start) {
            return res.status(400).json({ error: 'Check the seats, days and times (end must be after start).' });
        }
        const [c] = await q('SELECT code FROM courses WHERE id = ?', [course_id]);
        if (!c) {
            return res.status(400).json({ error: 'Pick a subject.' });
        }
        const used = new Set((await q('SELECT code FROM sections WHERE course_id = ? AND term = ?', [course_id, term()])).map(r => r.code));
        const code = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find(c => !used.has(c)); // first free letter, even if sections were renamed
        if (!code) {
            return res.status(400).json({ error: 'That subject has too many sections.' });
        }
        await db.query('INSERT INTO sections (id, course_id, code, capacity, term) SELECT COALESCE(MAX(id), 0) + 1, ?, ?, ?, ? FROM sections', [course_id, code, cap, term()]);
        const [s] = await q('SELECT id FROM sections WHERE course_id = ? AND code = ? AND term = ?', [course_id, code, term()]);
        await db.query('INSERT INTO meetings (section_id, day, start_time, end_time, room) VALUES ?', [ds.map(d => [s.id, d, start, end, (room || '').slice(0, 20)])]);
        cache.clear();
        await log(req.user.id, 'added section', `${c.code} section ${code}, ${cap} seats`);
        res.json({ code });
    }));
    app.patch('/api/staff/sections/:id', auth, SEC, wrap(async (req, res) => {
        const cap = +req.body.capacity;
        const [s] = await q('SELECT c.code course, s.code FROM sections s JOIN courses c ON c.id = s.course_id WHERE s.id = ?', [req.params.id]);
        if (!s) {
            return res.status(404).json({ error: 'Section not found.' });
        }
        if (!(cap >= 1 && cap <= 200)) {
            return res.status(400).json({ error: 'Seats must be between 1 and 200.' });
        }
        const [t] = await q('SELECT COUNT(*) n FROM enrollments WHERE section_id = ?', [req.params.id]);
        if (cap < t.n) {
            return res.status(409).json({ error: `${t.n} students are already in this section.` });
        }
        await db.query('UPDATE sections SET capacity = ? WHERE id = ?', [cap, req.params.id]);
        cache.clear();
        await log(req.user.id, 'set capacity', `${s.course} section ${s.code} to ${cap} seats`);
        res.json({ ok: true });
    }));
    app.get('/api/staff/sections/:id/students', auth, SEC, wrap(async (req, res) => res.json(await q(`SELECT u.full_name, st.student_type type, p.code program
    FROM enrollments en JOIN applications a ON a.id = en.application_id JOIN users u ON u.id = a.student_id
    JOIN students st ON st.user_id = u.id JOIN programs p ON p.id = st.program_id WHERE en.section_id = ? ORDER BY u.full_name`, [req.params.id]))));
};
