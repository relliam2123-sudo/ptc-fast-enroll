// =====================================================================
// Profile settings, the student "My enrollment" page, footer details
// =====================================================================
const bcrypt = require('../lib/hash');
const cfg = require('../lib/config');

module.exports = async function (app, db, { auth, wrap, term, stageFor }) {
    const { q, log, origin } = require('../lib/helpers')(app, db);

    const student = (req, res, next) => req.user.role === 'student' ? next() : res.status(403).json({ error: 'Students only.' });
    // ---- Profile settings (everyone) ----
    app.get('/api/profile', auth, wrap(async (req, res) => {
        const [u] = await q('SELECT full_name, email, role FROM users WHERE id = ?', [req.user.id]);
        const [b] = await q('SELECT backup_email, backup_mobile FROM student_contacts WHERE user_id = ?', [req.user.id]);
        res.json({ ...u, ...(b || {}) });
    }));
    app.put('/api/profile', auth, wrap(async (req, res) => {
        const name = String(req.body.full_name || '').trim().slice(0, 100);
        const email = String(req.body.email || '').trim().toLowerCase();
        if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(email)) {
            return res.status(400).json({ error: 'Enter your name and a valid email.' });
        }
        const [u] = await q('SELECT email, password_hash FROM users WHERE id = ?', [req.user.id]);
        if (email !== u.email && !(await bcrypt.compare(req.body.current || '', u.password_hash))) {
            return res.status(403).json({ error: 'Enter your current password to change your email.' });
        }
        try {
            await db.query('UPDATE users SET full_name = ?, email = ? WHERE id = ?', [name, email, req.user.id]);
        } catch (e) {
            if (e.code === 'ER_DUP_ENTRY') {
                return res.status(409).json({ error: 'That email is already used.' });
            }
            throw e;
        }
        res.json({ ok: true });
    }));
    // ---- Student enrollment dashboard ----
    app.get('/api/my-enrollment', auth, student, wrap(async (req, res) => {
        const id = req.user.id;
        const [profile] = await q('SELECT u.full_name, u.email, u.created_at, p.name program, st.student_type, COALESCE(ss.year_level, 1) year_level, COALESCE(ss.sem, 1) sem FROM users u JOIN students st ON st.user_id = u.id JOIN programs p ON p.id = st.program_id LEFT JOIN student_standing ss ON ss.user_id = u.id WHERE u.id = ?', [id]);
        const [bc] = await q('SELECT backup_email, backup_mobile FROM student_contacts WHERE user_id = ?', [id]);
        const subjects = await q(`SELECT sec.id, c.code, c.title, c.units, sec.code section FROM applications a JOIN enrollments en ON en.application_id = a.id
      JOIN sections sec ON sec.id = en.section_id JOIN courses c ON c.id = sec.course_id WHERE a.student_id = ? AND a.term = ? ORDER BY c.code`, [id, term()]);
        const mt = subjects.length ? await q("SELECT section_id, day, TIME_FORMAT(start_time,'%H:%i') ts, TIME_FORMAT(end_time,'%H:%i') te, room FROM meetings WHERE section_id IN (?) ORDER BY section_id, day", [subjects.map(s => s.id)]) : [];
        const [pay] = await q('SELECT amount, method, status, reference, created_at FROM payments WHERE student_id = ? AND term = ?', [id, term()]);
        const [sem] = await q('SELECT label FROM terms WHERE code = ?', [term()]);
        const since = await app.locals.validSince();
        res.json({
            profile: { ...profile, ...(bc || {}) },
            semester: sem ? sem.label : term(),
            stage: await stageFor(id),
            payment: pay || null,
            subjects: subjects.map(s => ({ ...s, meetings: mt.filter(m => m.section_id === s.id) })),
            documents: (await q(`SELECT dt.label, d.status, d.original_name, d.uploaded_at, COALESCE(dr.renew, 'once') renew
        FROM document_requirements r JOIN students st ON st.student_type = r.student_type AND st.user_id = ?
        JOIN document_types dt ON dt.code = r.type_code LEFT JOIN document_rules dr ON dr.type_code = dt.code
        LEFT JOIN documents d ON d.type_code = dt.code AND d.student_id = st.user_id ORDER BY r.pos`, [id]))
                .map(d => d.status && !app.locals.isFresh(d, since) ? { label: d.label, status: 'expired' } : {
                label: d.label,
                status: d.status,
                original_name: d.original_name
            })
        });
    }));
    // ---- Footer details (website, contact, social links come from config.local.json) ----
    app.get('/api/site', (_, res) => res.json(cfg.site));
};
